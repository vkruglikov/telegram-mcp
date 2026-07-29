import { mkdirSync } from 'node:fs'
import { stat } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import type { McpServer, StandardSchemaWithJSON } from '@modelcontextprotocol/server'
import { FileLocation, InputMedia } from '@mtcute/node'
import * as z from 'zod'
import { getClient } from './client.js'
import { explain } from './errors.js'
import { DOWNLOAD_DIR } from './config.js'
import { dialogInfo, messageInfo, peerInfo, userInfo } from './format.js'
import { nameMatcher } from './translit.js'
import { PROFILE_PATH, deleteProfile, readProfile, writeProfile } from './profile.js'

/** Tool results are JSON — the model reads structure, not prose. */
function json(value: unknown) {
    return { content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }] }
}

type ToolResult = ReturnType<typeof json>

const chat = z
    .union([z.number().int(), z.string()])
    .describe(
        'Chat identifier from list_chats or search_chats: a numeric chat_id, a @username, ' +
            'or "me" for Saved Messages. Do not invent one.',
    )

const limit = z.number().int().min(1).max(200).default(20)

/**
 * Hints the client uses to decide what to confirm with the user.
 *
 * `openWorldHint` is true everywhere — every call talks to Telegram's servers.
 * `destructiveHint` marks the two tools with effects nobody can take back.
 */
interface Annotations {
    readOnlyHint?: boolean
    destructiveHint?: boolean
    idempotentHint?: boolean
    openWorldHint?: boolean
}

/** Reads from Telegram, changes nothing. */
const READS: Annotations = { readOnlyHint: true, openWorldHint: true }

/** Delivered immediately to someone else, with no way to undo it. */
const SENDS: Annotations = {
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: false,
    openWorldHint: true,
}

export function registerTools(server: McpServer): void {
    // Same treatment as the login flow: MTProto errors reach the model as a
    // sentence it can act on, not as a raw RpcError.
    function register<S extends z.ZodObject & StandardSchemaWithJSON>(
        name: string,
        config: { description: string; inputSchema: S; annotations?: Annotations },
        handler: (args: z.infer<S>) => Promise<ToolResult>,
    ): void {
        // registerTool is overloaded on the schema type, which TS cannot resolve
        // while S is still generic. Call sites keep full inference either way.
        const wrapped = async (args: unknown): Promise<ToolResult> => {
            try {
                return await handler(args as z.infer<S>)
            } catch (err) {
                const known = explain(err)
                throw known ? new Error(known.message) : err
            }
        }

        server.registerTool(name, config as { description: string; inputSchema: StandardSchemaWithJSON }, wrapped)
    }

    register(
        'whoami',
        {
            description: 'Show which Telegram account this server is signed in as.',
            inputSchema: z.object({}),
            annotations: READS,
        },
        async () => {
            const client = await getClient()
            return json(userInfo(await client.getMe()))
        },
    )

    register(
        'list_chats',
        {
            description:
                'List recent dialogs, newest first. Use the returned chat_id for every other tool.',
            inputSchema: z.object({
                limit,
                unread_only: z.boolean().default(false),
                archived: z.boolean().default(false).describe('List archived chats instead.'),
            }),
            annotations: READS,
        },
        async ({ limit, unread_only, archived }) => {
            const client = await getClient()
            const out = []

            for await (const dialog of client.iterDialogs({
                limit: unread_only ? undefined : limit,
                archived: archived ? 'only' : 'exclude',
            })) {
                if (unread_only && dialog.unreadCount === 0) continue
                out.push(dialogInfo(dialog))
                if (out.length >= limit) break
            }

            return json(out)
        },
    )

    register(
        'search_chats',
        {
            description:
                'Find dialogs by title or username. Matches across scripts, so "Вадим" finds ' +
                '"Vadim" and "Sasha" finds "Саша". ' +
                'Several chats often match a common first name — check the results and pick ' +
                'the right chat_id before sending anything.',
            inputSchema: z.object({
                query: z.string().min(1),
                limit: z.number().int().min(1).max(50).default(10),
            }),
            annotations: READS,
        },
        async ({ query, limit }) => {
            const client = await getClient()
            const matches = nameMatcher(query)
            const out = []

            for await (const dialog of client.iterDialogs({ archived: 'keep' })) {
                const { peer } = dialog
                if (!matches(`${peer.displayName} ${peer.username ?? ''}`)) continue

                out.push(dialogInfo(dialog))
                if (out.length >= limit) break
            }

            return json(out)
        },
    )

    register(
        'get_history',
        {
            description:
                'Read the most recent messages of a chat, newest first. ' +
                'Read-only: this does not mark anything as read.',
            inputSchema: z.object({ chat, limit }),
            annotations: READS,
        },
        async ({ chat, limit }) => {
            const client = await getClient()
            const out = []

            for await (const message of client.iterHistory(chat, { limit })) {
                out.push(messageInfo(message))
            }

            return json(out)
        },
    )

    register(
        'search_messages',
        {
            description:
                'Full-text search over messages, inside one chat or across the whole account ' +
                'when chat is omitted.',
            inputSchema: z.object({
                query: z.string().min(1),
                chat: chat.optional(),
                limit,
            }),
            annotations: READS,
        },
        async ({ query, chat, limit }) => {
            const client = await getClient()
            const out = []

            for await (const message of client.iterSearchMessages({
                query,
                chatId: chat,
                limit,
            })) {
                out.push(messageInfo(message))
            }

            return json(out)
        },
    )

    register(
        'send_message',
        {
            description:
                'Send a text message. It is delivered immediately and there is no undo — ' +
                'confirm the chat_id came from list_chats or search_chats first.',
            inputSchema: z.object({
                chat,
                text: z.string().min(1),
                reply_to: z.number().int().optional().describe('message_id to reply to'),
            }),
            annotations: SENDS,
        },
        async ({ chat, text, reply_to }) => {
            const client = await getClient()
            const message = await client.sendText(chat, text, { replyTo: reply_to })

            return json({
                ok: true,
                message_id: message.id,
                chat_id: message.chat.id,
                chat_name: message.chat.displayName,
                date: message.date.toISOString(),
            })
        },
    )

    register(
        'send_file',
        {
            description:
                'Upload a local file to a chat. Delivered immediately, no undo.',
            inputSchema: z.object({
                chat,
                path: z.string().min(1).describe('Absolute path to a local file'),
                caption: z.string().optional(),
            }),
            annotations: SENDS,
        },
        async ({ chat, path, caption }) => {
            const client = await getClient()
            const file = resolve(path)

            const info = await stat(file).catch(() => null)
            if (!info?.isFile()) throw new Error(`No such file: ${file}`)

            // A bare string in InputFileLike is read as a file ID / remote URL, not a path.
            // Local files need the `file:` prefix, otherwise mtcute tries to parse the path
            // as a file ID and throws "Unsupported file ID version".
            const message = await client.sendMedia(chat, InputMedia.auto(`file:${file}`), {
                caption,
            })

            return json({
                ok: true,
                message_id: message.id,
                chat_id: message.chat.id,
                file: basename(file),
                bytes: info.size,
            })
        },
    )

    register(
        'download_media',
        {
            description: 'Download the media attached to one message. Returns the saved path.',
            inputSchema: z.object({
                chat,
                message_id: z.number().int(),
                dest_dir: z.string().optional().describe(`Defaults to ${DOWNLOAD_DIR}`),
            }),
            annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: true },
        },
        async ({ chat, message_id, dest_dir }) => {
            const client = await getClient()
            const [message] = await client.getMessages(chat, [message_id])

            const media = message?.media
            if (!media) throw new Error(`Message ${message_id} has no media`)

            // Contacts, polls, dice and friends are "media" but hold no file.
            if (!(media instanceof FileLocation)) {
                throw new Error(`Message ${message_id} carries ${media.type}, which has no file`)
            }

            const dir = dest_dir ? resolve(dest_dir) : DOWNLOAD_DIR
            mkdirSync(dir, { recursive: true })

            const named = 'fileName' in media ? media.fileName : null
            const path = join(dir, named ?? `${message.chat.id}_${message_id}`)
            await client.downloadToFile(path, media)

            return json({ ok: true, path })
        },
    )

    register(
        'list_contacts',
        {
            description: 'List saved contacts.',
            inputSchema: z.object({}),
            annotations: READS,
        },
        async () => {
            const client = await getClient()
            return json((await client.getContacts()).map(userInfo))
        },
    )

    register(
        'mark_read',
        {
            description:
                'Mark a chat as read. The other side sees read receipts — this is visible to them.',
            inputSchema: z.object({ chat }),
            annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: true },
        },
        async ({ chat }) => {
            const client = await getClient()
            const peer = await client.resolvePeer(chat)
            await client.readHistory(peer)

            return json({ ok: true, chat: peerInfo(await client.getPeer(peer)) })
        },
    )

    register(
        'sample_my_messages',
        {
            description:
                'Collect messages the user themselves wrote, as raw material for describing ' +
                'how they write. Private chats only, text only, no recipients — this is a ' +
                'style sample, not a transcript.',
            inputSchema: z.object({
                chats: z.number().int().min(1).max(50).default(15)
                    .describe('How many recent private dialogs to draw from'),
                per_chat: z.number().int().min(1).max(100).default(30),
                min_length: z.number().int().min(1).max(100).default(3)
                    .describe('Skip anything shorter — "ok", "+", a lone emoji'),
            }),
            annotations: READS,
        },
        async ({ chats, per_chat, min_length }) => {
            const client = await getClient()
            const samples: string[] = []
            let scanned = 0

            for await (const dialog of client.iterDialogs({ limit: chats })) {
                // Groups and channels are other people's rooms; how the user writes
                // to a friend is the signal, and it keeps the sample far smaller.
                if (dialog.peer.type !== 'user') continue
                scanned++

                for await (const message of client.iterHistory(dialog.peer.id, {
                    limit: per_chat,
                })) {
                    const text = message.text.trim()
                    if (!message.isOutgoing || text.length < min_length) continue
                    samples.push(text)
                }
            }

            return json({
                chats_scanned: scanned,
                message_count: samples.length,
                messages: samples,
            })
        },
    )

    register(
        'save_style_profile',
        {
            description:
                'Store the description of how the user writes. Replaces any previous one. ' +
                'It is loaded on every start and used when drafting on their behalf.',
            inputSchema: z.object({
                profile: z.string().min(1).describe('Markdown describing the writing style'),
            }),
            annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: false },
        },
        async ({ profile }) => {
            const path = writeProfile(profile)
            return json({
                ok: true,
                path,
                note: 'Reconnect the server for it to take effect in this session.',
            })
        },
    )

    register(
        'get_style_profile',
        {
            description: 'Show the stored writing-style profile, if there is one.',
            inputSchema: z.object({}),
            annotations: { readOnlyHint: true, openWorldHint: false },
        },
        async () => {
            const profile = readProfile()
            return json(
                profile
                    ? { exists: true, path: PROFILE_PATH, profile }
                    : { exists: false, note: 'Run the personalize prompt to create one.' },
            )
        },
    )

    register(
        'forget_style_profile',
        {
            description: 'Delete the stored writing-style profile.',
            inputSchema: z.object({}),
            annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: false },
        },
        async () => json({ ok: true, deleted: deleteProfile(), path: PROFILE_PATH }),
    )
}
