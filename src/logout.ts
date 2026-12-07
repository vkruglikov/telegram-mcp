import { existsSync, rmSync } from 'node:fs'
import { DEFAULT_ACCOUNT } from './accounts.js'
import { createClient, sessionPathOf } from './client.js'
import { explain } from './errors.js'

function removeSessionFiles(account: string): void {
    const path = sessionPathOf(account)
    // SQLite leaves these next to the database file.
    for (const file of [path, `${path}-wal`, `${path}-shm`]) rmSync(file, { force: true })
}

/**
 * Revoke the session on Telegram's side, then delete it locally.
 *
 * Deleting the file alone would leave the session listed and usable under
 * Settings > Devices, so the server call comes first.
 */
export async function logout(account: string = DEFAULT_ACCOUNT): Promise<void> {
    if (account !== DEFAULT_ACCOUNT && !existsSync(sessionPathOf(account))) {
        console.log(`No account named "${account}" — nothing to sign out.`)
        process.exitCode = 1
        return
    }

    const client = createClient(account)

    try {
        const self = await client.getMe().catch(() => null)

        if (!self) {
            removeSessionFiles(account)
            console.log(`Account "${account}" is not signed in. Local session files removed.`)
            return
        }

        await client.logOut()
        console.log(`Signed out ${self.displayName} (id ${self.id}), account "${account}".`)
        console.log('The session is revoked on Telegram and deleted locally.')
    } catch (err) {
        const known = explain(err)
        if (!known) throw err

        console.log(known.message)
        process.exitCode = 1
    } finally {
        // logOut already tears the connection down; destroy is best-effort.
        await client.destroy().catch(() => {})
        removeSessionFiles(account)
    }
}
