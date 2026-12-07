import { mkdirSync } from 'node:fs'
import { format } from 'node:util'
import { SqliteStorage, TelegramClient } from '@mtcute/node'
import { DEFAULT_ACCOUNT, accountDir, listAccountNames, loginCommand, parseAccountName, sessionPath } from './accounts.js'
import { DATA_DIR, requireCredentials } from './config.js'

/** Readable hint for an account whose session was never signed in. */
export function notSignedIn(account: string): string {
    const who = account === DEFAULT_ACCOUNT ? 'The main account' : `Account "${account}"`
    return (
        `${who} is not signed in. Run \`${loginCommand(account)}\` in a terminal once — it asks for ` +
        'the phone, the code Telegram sends, and the 2FA password if there is one.'
    )
}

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

export function sessionPathOf(account: string): string {
    return sessionPath(DATA_DIR, account)
}

export function accountDirOf(account: string): string {
    return accountDir(DATA_DIR, account)
}

export function createClient(account: string = DEFAULT_ACCOUNT): TelegramClient {
    const name = parseAccountName(account)
    const { apiId, apiHash } = requireCredentials()
    // Every account directory holds a session that grants full access — 0700.
    mkdirSync(accountDir(DATA_DIR, name), { recursive: true, mode: 0o700 })

    const client = new TelegramClient({
        apiId,
        apiHash,
        storage: new SqliteStorage(sessionPath(DATA_DIR, name)),
    })

    logToStderr(client)
    return client
}

/** One connection per account, opened on first use and reused after. */
const clients = new Map<string, Promise<TelegramClient>>()

/**
 * Connect once per account, reuse for every tool call.
 *
 * Throws with a readable hint naming the account and its login command instead
 * of an MTProto error when the session was never signed in.
 */
export function getClient(account?: string): Promise<TelegramClient> {
    const name = parseAccountName(account)
    const cached = clients.get(name)
    if (cached) return cached

    const pending = (async () => {
        const client = createClient(name)
        const refuse = () => {
            throw new Error(notSignedIn(name))
        }
        try {
            await client.start({ phone: refuse, code: refuse, password: refuse })
        } catch (err) {
            await client.destroy().catch(() => {})
            throw err
        }
        return client
    })()

    clients.set(name, pending)
    // A failed start must not poison the cache — the user may log in meanwhile.
    pending.catch(() => clients.delete(name))
    return pending
}

/** Accounts with a live connection in this process. */
export function isConnected(account: string): boolean {
    return clients.has(account)
}

export interface AccountStatus {
    account: string
    session_path: string
    signed_in: boolean | null
    user_id?: number
    username?: string | null
    note?: string
}

/**
 * Whether an account's session is signed in, read from its storage — no
 * network call. mtcute records the current user there only after a sign-in.
 */
async function storedStatus(account: string): Promise<AccountStatus> {
    const base = { account, session_path: sessionPathOf(account) }
    const client = createClient(account)
    try {
        // The storage manager loads lazily on start(); load just the storage here.
        const mt = (client.storage as unknown as { mt?: { load?: () => Promise<void> } }).mt
        await mt?.load?.()
        const self = await client.storage.self.fetch()
        if (!self) return { ...base, signed_in: false, note: notSignedIn(account) }
        return { ...base, signed_in: true, user_id: self.userId, username: self.usernames[0] ?? null }
    } catch {
        return { ...base, signed_in: null, note: 'Could not read the session file.' }
    } finally {
        await client.destroy().catch(() => {})
    }
}

/** Every account with a session file on disk, and whether it is signed in. */
export async function listAccounts(): Promise<AccountStatus[]> {
    const out: AccountStatus[] = []

    for (const account of listAccountNames(DATA_DIR)) {
        const live = clients.get(account)
        if (live) {
            const client = await live.catch(() => null)
            if (client) {
                const self = await client.getMe()
                out.push({
                    account,
                    session_path: sessionPathOf(account),
                    signed_in: true,
                    user_id: self.id,
                    username: self.username,
                })
                continue
            }
        }
        out.push(await storedStatus(account))
    }

    return out
}

export async function closeClient(): Promise<void> {
    const all = [...clients.values()]
    clients.clear()
    await Promise.all(
        all.map(async (pending) => {
            const client = await pending.catch(() => null)
            await client?.destroy().catch(() => {})
        }),
    )
}

export { DATA_DIR }
