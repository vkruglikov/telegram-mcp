import { homedir } from 'node:os'
import { join } from 'node:path'
import { config as loadEnv } from 'dotenv'

// Picked up when the server is launched from a directory that has one.
loadEnv({ quiet: true })

/** Everything this server persists lives here — one directory, easy to wipe. */
export const DATA_DIR = process.env.TELEGRAM_MCP_DIR ?? join(homedir(), '.telegram-mcp')

export const SESSION_PATH = join(DATA_DIR, 'session.db')

export const DOWNLOAD_DIR = process.env.TELEGRAM_DOWNLOAD_DIR ?? join(DATA_DIR, 'downloads')

export interface Credentials {
    apiId: number
    apiHash: string
}

const SETUP_HINT = [
    'TELEGRAM_API_ID / TELEGRAM_API_HASH are not set.',
    'Get your own pair at https://my.telegram.org -> API development tools,',
    'then pass them as env vars to the server (see README).',
].join(' ')

export function requireCredentials(): Credentials {
    const apiId = Number(process.env.TELEGRAM_API_ID)
    const apiHash = process.env.TELEGRAM_API_HASH

    if (!Number.isInteger(apiId) || apiId <= 0 || !apiHash) {
        throw new Error(SETUP_HINT)
    }

    return { apiId, apiHash }
}
