import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { SqliteStorage, TelegramClient } from '@mtcute/node'
import { DATA_DIR, SESSION_PATH, requireCredentials } from './config.js'

export const NOT_SIGNED_IN =
    'Not signed in. Run `npx telegram-mcp login` in a terminal once — it asks for ' +
    'your phone, the code Telegram sends you, and your 2FA password if you have one.'

export function createClient(): TelegramClient {
    const { apiId, apiHash } = requireCredentials()
    mkdirSync(dirname(SESSION_PATH), { recursive: true, mode: 0o700 })

    return new TelegramClient({
        apiId,
        apiHash,
        storage: new SqliteStorage(SESSION_PATH),
    })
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
