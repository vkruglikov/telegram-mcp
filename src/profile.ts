import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DATA_DIR } from './config.js'

export const PROFILE_PATH = join(DATA_DIR, 'style.md')

/**
 * A description of how the user writes, produced by the `personalize` prompt and
 * reused when drafting on their behalf.
 *
 * Kept next to the session, in the same directory the user already guards, and
 * never sent anywhere — it is derived from private messages.
 */
export function readProfile(): string | null {
    try {
        const text = readFileSync(PROFILE_PATH, 'utf8').trim()
        return text || null
    } catch {
        return null
    }
}

export function writeProfile(profile: string): string {
    mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 })
    writeFileSync(PROFILE_PATH, `${profile.trim()}\n`, { mode: 0o600 })
    return PROFILE_PATH
}

export function deleteProfile(): boolean {
    if (!readProfile()) return false
    rmSync(PROFILE_PATH, { force: true })
    return true
}
