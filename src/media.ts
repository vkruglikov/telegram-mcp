import { execFile } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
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

/**
 * A JPEG preview for a video upload, made with ffmpeg when it is installed.
 * Telegram does not draw one for videos uploaded through the API, so without it
 * the message shows an empty grey box until the video loads. The frame is taken
 * a little into the video (1.5 s, or the start of a shorter one), at most 320 px
 * on the long side, as Telegram requires. Returns null when ffmpeg is missing.
 */
export async function videoThumb(file: string, duration?: number): Promise<string | null> {
    const at = duration !== undefined && duration < 2 ? 0 : 1.5
    const out = join(mkdtempSync(join(tmpdir(), 'tg-thumb-')), 'thumb.jpg')
    try {
        await promisify(execFile)('ffmpeg', [
            '-v', 'error', '-y', '-ss', String(at), '-i', file, '-frames:v', '1',
            '-vf', "scale='min(320,iw)':'min(320,ih)':force_original_aspect_ratio=decrease",
            '-q:v', '4', out,
        ])
        return out
    } catch {
        return null
    }
}
