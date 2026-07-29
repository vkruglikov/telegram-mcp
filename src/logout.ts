import { rmSync } from 'node:fs'
import { createClient } from './client.js'
import { SESSION_PATH } from './config.js'
import { explain } from './errors.js'

/** SQLite leaves these next to the database file. */
const SESSION_FILES = [SESSION_PATH, `${SESSION_PATH}-wal`, `${SESSION_PATH}-shm`]

function removeSessionFiles(): void {
    for (const file of SESSION_FILES) rmSync(file, { force: true })
}

/**
 * Revoke the session on Telegram's side, then delete it locally.
 *
 * Deleting the file alone would leave the session listed and usable under
 * Settings > Devices, so the server call comes first.
 */
export async function logout(): Promise<void> {
    const client = createClient()

    try {
        const self = await client.getMe().catch(() => null)

        if (!self) {
            removeSessionFiles()
            console.log('Not signed in. Local session files removed.')
            return
        }

        await client.logOut()
        console.log(`Signed out ${self.displayName} (id ${self.id}).`)
        console.log('The session is revoked on Telegram and deleted locally.')
    } catch (err) {
        const known = explain(err)
        if (!known) throw err

        console.log(known.message)
        process.exitCode = 1
    } finally {
        // logOut already tears the connection down; destroy is best-effort.
        await client.destroy().catch(() => {})
        removeSessionFiles()
    }
}
