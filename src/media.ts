import { execFile } from 'node:child_process'
import { extname } from 'node:path'
import { promisify } from 'node:util'

export type SendAs = 'auto' | 'photo' | 'video' | 'document'
export type SendKind = Exclude<SendAs, 'auto'>

const PHOTO_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp'])
const VIDEO_EXT = new Set(['.mp4', '.mov', '.m4v'])

/**
 * How send_file delivers a file: photos and videos by extension, everything else
 * as a document. An explicit `as` always wins.
 */
export function sendKind(path: string, as: SendAs = 'auto'): SendKind {
    if (as !== 'auto') return as
    const ext = extname(path).toLowerCase()
    if (PHOTO_EXT.has(ext)) return 'photo'
    if (VIDEO_EXT.has(ext)) return 'video'
    return 'document'
}

/**
 * Width, height and duration for a video upload, read with ffprobe when it is installed.
 * Telegram shows a video without them as a square of unknown length, so they matter,
 * but a missing ffprobe must not block sending: the video still goes out.
 */
export async function probeVideo(file: string): Promise<{ width?: number; height?: number; duration?: number }> {
    try {
        const { stdout } = await promisify(execFile)('ffprobe', [
            '-v', 'error', '-select_streams', 'v:0',
            '-show_entries', 'stream=width,height:format=duration',
            '-of', 'json', file,
        ])
        const info = JSON.parse(stdout) as {
            streams?: { width?: number; height?: number }[]
            format?: { duration?: string }
        }
        const stream = info.streams?.[0] ?? {}
        const duration = Number(info.format?.duration)
        return {
            width: stream.width,
            height: stream.height,
            duration: Number.isFinite(duration) ? Math.round(duration) : undefined,
        }
    } catch {
        return {}
    }
}
