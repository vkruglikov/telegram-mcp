import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Accounts are named. `main` is the one every install already has: its session
 * stays where it always was, right in the data directory, so nothing moves for
 * existing users. Every other account gets its own directory under `accounts/`.
 *
 * Pure path logic only — no Telegram, no env — so it can be tested directly.
 */
export const DEFAULT_ACCOUNT = 'main'

const ACCOUNT_NAME = /^[a-z0-9_-]{1,32}$/

export function isValidAccountName(name: string): boolean {
    return ACCOUNT_NAME.test(name)
}

/** Validate a name coming from a tool call or the CLI; absent means `main`. */
export function parseAccountName(name: string | undefined | null): string {
    if (name === undefined || name === null || name === '') return DEFAULT_ACCOUNT
    if (!isValidAccountName(name)) {
        throw new Error(
            `Invalid account name "${name}". Use 1–32 characters: lowercase letters, digits, "_" or "-".`,
        )
    }
    return name
}

export function accountDir(dataDir: string, name: string): string {
    const account = parseAccountName(name)
    return account === DEFAULT_ACCOUNT ? dataDir : join(dataDir, 'accounts', account)
}

export function sessionPath(dataDir: string, name: string): string {
    return join(accountDir(dataDir, name), 'session.db')
}

/** The command that signs this account in, as the user would type it. */
export function loginCommand(name: string): string {
    return name === DEFAULT_ACCOUNT
        ? 'npx telegram-mcp login'
        : `npx telegram-mcp login --account ${name}`
}

/** Accounts that have a session file on disk: `main` first, then the rest by name. */
export function listAccountNames(dataDir: string): string[] {
    const out: string[] = []
    if (existsSync(sessionPath(dataDir, DEFAULT_ACCOUNT))) out.push(DEFAULT_ACCOUNT)

    let entries: string[] = []
    try {
        entries = readdirSync(join(dataDir, 'accounts'))
    } catch {
        return out
    }

    for (const name of entries.sort()) {
        if (name === DEFAULT_ACCOUNT || !isValidAccountName(name)) continue
        if (existsSync(sessionPath(dataDir, name))) out.push(name)
    }

    return out
}

/**
 * Read `--account <name>` (or `--account=<name>`) from CLI arguments.
 * Returns `main` when the flag is absent.
 */
export function accountFromArgs(args: string[]): string {
    for (let i = 0; i < args.length; i++) {
        const arg = args[i]!
        if (arg === '--account') {
            const value = args[i + 1]
            if (value === undefined || value.startsWith('-')) {
                throw new Error('--account needs a name, e.g. --account work')
            }
            return parseAccountName(value)
        }
        if (arg.startsWith('--account=')) return parseAccountName(arg.slice('--account='.length))
    }
    return DEFAULT_ACCOUNT
}
