import { tl } from '@mtcute/node'

export interface Explained {
    /** What to show the user instead of a stack trace. */
    message: string
    /** Whether asking again can plausibly succeed. */
    retry: boolean
}

function plural(seconds: number): string {
    if (seconds < 60) return `${seconds} seconds`
    const minutes = Math.ceil(seconds / 60)
    if (minutes < 60) return `${minutes} minutes`
    return `${Math.ceil(minutes / 60)} hours`
}

/**
 * Turn an MTProto error into something a human can act on.
 *
 * Returns null for anything unrecognised — those keep their stack trace, since
 * hiding an unknown failure is worse than showing an ugly one.
 */
export function explain(err: unknown): Explained | null {
    if (!tl.RpcError.is(err)) return null

    const flood = /^(?:FLOOD_WAIT|FLOOD_PREMIUM_WAIT|SLOWMODE_WAIT)_(\d+)$/.exec(err.text)
    if (flood) {
        return {
            message: `Telegram is rate limiting this account. Wait ${plural(Number(flood[1]))} and try again.`,
            retry: false,
        }
    }

    switch (err.text) {
        case 'PHONE_NUMBER_INVALID':
            return {
                message:
                    'Telegram does not recognise that number. Include the country code, ' +
                    'e.g. +79001234567 rather than 9001234567.',
                retry: true,
            }
        case 'PHONE_NUMBER_BANNED':
            return {
                message: 'That number is banned from Telegram. Contact recover@telegram.org.',
                retry: false,
            }
        case 'PHONE_NUMBER_UNOCCUPIED':
            return {
                message:
                    'No Telegram account exists for that number. Sign up in the Telegram app first.',
                retry: true,
            }
        case 'PHONE_CODE_INVALID':
            return { message: 'Wrong code.', retry: true }
        case 'PHONE_CODE_EXPIRED':
            return { message: 'That code expired. Starting over.', retry: true }
        case 'PASSWORD_HASH_INVALID':
            return { message: 'Wrong 2FA password.', retry: true }
        case 'SESSION_PASSWORD_NEEDED':
            return { message: 'This account has 2FA enabled — the password is required.', retry: true }
        case 'AUTH_RESTART':
            return { message: 'Telegram asked to restart the login. Trying again.', retry: true }
        case 'API_ID_INVALID':
        case 'API_ID_PUBLISHED_FLOOD':
            return {
                message:
                    'TELEGRAM_API_ID and TELEGRAM_API_HASH are not a valid pair. ' +
                    'Get your own at https://my.telegram.org -> API development tools.',
                retry: false,
            }
        case 'AUTH_KEY_UNREGISTERED':
        case 'SESSION_REVOKED':
        case 'USER_DEACTIVATED':
            return {
                message: 'This session was revoked from Telegram > Settings > Devices. Sign in again.',
                retry: false,
            }
        default:
            return null
    }
}
