import { createClient } from './client.js'
import { DATA_DIR, SESSION_PATH } from './config.js'
import { explain } from './errors.js'
import { Cancelled, createPrompt } from './prompt.js'

/** Drop the spaces, dashes and brackets people paste along with a number. */
function normalizePhone(input: string): string {
    const digits = input.replace(/\D/g, '')
    return digits ? `+${digits}` : ''
}

/**
 * One-time interactive sign-in, run from a real terminal.
 *
 * Deliberately not an MCP tool: the login code and the 2FA password would
 * otherwise travel through the model's context and end up in chat logs.
 */
export async function login(): Promise<void> {
    const client = createClient()

    try {
        const existing = await client.getMe().catch(() => null)
        if (existing) {
            console.log(`Already signed in as ${existing.displayName} (id ${existing.id}).`)
            console.log('To switch accounts, sign out in Telegram > Settings > Devices')
            console.log(`or delete ${DATA_DIR}, then run this again.`)
            return
        }

        await signIn(client)
    } catch (err) {
        if (!(err instanceof Cancelled)) throw err
        console.log('\nCancelled. Nothing was saved.')
        process.exitCode = 1
    } finally {
        await client.destroy()
    }
}

/**
 * Opened only once there is something to ask. A readline interface starts
 * consuming stdin the moment it exists, so creating it earlier would swallow
 * piped input while the account check is still in flight.
 */
async function signIn(client: ReturnType<typeof createClient>): Promise<void> {
    const prompt = createPrompt()

    try {
        console.log('Signing in to Telegram. Ctrl+C to stop.\n')

        for (;;) {
            const phone = normalizePhone(await prompt.ask('Phone number, with country code: '))

            if (!phone) {
                console.log('Enter a phone number, e.g. +79001234567.\n')
                continue
            }

            try {
                const self = await client.start({
                    phone,
                    code: () => prompt.ask('Code Telegram just sent you: '),
                    password: () => prompt.askHidden('2FA password (not shown as you type): '),
                    codeSentCallback: () => {
                        console.log('Code sent — check the Telegram app, not your SMS.')
                    },
                    invalidCodeCallback: (type) => {
                        console.log(`That ${type} was wrong, try again.`)
                    },
                })

                console.log(`\nSigned in as ${self.displayName} (id ${self.id}).`)
                console.log(`Session saved to ${SESSION_PATH}`)
                console.log(
                    '\nThat file grants full access to the account without a password and\n' +
                        `without 2FA. Keep ${DATA_DIR} private and never copy it elsewhere.\n` +
                        'If it leaks, revoke it in Telegram > Settings > Devices.',
                )
                return
            } catch (err) {
                if (err instanceof Cancelled) throw err

                const known = explain(err)
                if (!known) throw err

                console.log(`\n${known.message}\n`)
                if (!known.retry) {
                    process.exitCode = 1
                    return
                }
            }
        }
    } finally {
        prompt.close()
    }
}
