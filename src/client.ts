import { mkdirSync } from 'node:fs'
import { format } from 'node:util'
import { dirname } from 'node:path'
import { SqliteStorage, TelegramClient } from '@mtcute/node'
import { DATA_DIR, SESSION_PATH, requireCredentials } from './config.js'

export const NOT_SIGNED_IN =
    'Not signed in. Run `npx telegram-mcp login` in a terminal once — it asks for ' +
    'your phone, the code Telegram sends you, and your 2FA password if you have one.'

const LEVEL_NAMES = ['', 'ERR', 'WRN', 'INF', 'DBG', 'VRB']

/**
 * Send mtcute's log to stderr.
 *
 * It writes to stdout by default, which is fatal here: over the stdio transport
 * stdout carries JSON-RPC and nothing else, so a single log line — a flood wait,
 * a reconnect — lands mid-protocol and breaks the client's connection.
 */
function logToStderr(client: TelegramClient): void {
    client.log.mgr.handler = (_color, level, tag, fmt, args) => {
        const name = LEVEL_NAMES[level] ?? level
        process.stderr.write(`${format(`[mtcute ${name}] [${tag}] ${fmt}`, ...args)}\n`)
    }
}

export function createClient(): TelegramClient {
    const { apiId, apiHash } = requireCredentials()
    mkdirSync(dirname(SESSION_PATH), { recursive: true, mode: 0o700 })

    const client = new TelegramClient({
        apiId,
        apiHash,
        storage: new SqliteStorage(SESSION_PATH),
    })

    logToStderr(client)
    return client
}

let shared: TelegramClient | undefined

/**
 * Connect once, reuse for every tool call.
 *
 * Throws with a readable hint instead of an MTProto error when the session
 * file exists but was never signed in.
 */
export async function getClient(): Promise<TelegramClient> {
    if (shared) return shared

    const client = createClient()
    await client.start({
        phone: () => {
            throw new Error(NOT_SIGNED_IN)
        },
        code: () => {
            throw new Error(NOT_SIGNED_IN)
        },
        password: () => {
            throw new Error(NOT_SIGNED_IN)
        },
    })

    shared = client
    return client
}

export async function closeClient(): Promise<void> {
    if (!shared) return
    const client = shared
    shared = undefined
    await client.destroy()
}

export { DATA_DIR }
