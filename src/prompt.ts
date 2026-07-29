import { createInterface, type Interface } from 'node:readline/promises'

export interface Prompt {
    ask(question: string): Promise<string>
    askHidden(question: string): Promise<string>
    close(): void
}

/** Thrown when the user hits Ctrl+C/Ctrl+D or stdin runs out. */
export class Cancelled extends Error {
    constructor() {
        super('Cancelled.')
    }
}

// readline has no built-in way to suppress echo, so we intercept the write it
// makes for each keystroke. `_writeToOutput` is the documented seam for this.
interface MutableInterface extends Interface {
    _writeToOutput?: (text: string) => void
}

export function createPrompt(): Prompt {
    const rl: MutableInterface = createInterface({
        input: process.stdin,
        output: process.stdout,
    })

    const original = rl._writeToOutput?.bind(rl)
    let muted = false

    rl._writeToOutput = (text: string) => {
        if (!muted) original?.(text)
        // Keep newlines so the cursor still moves on Enter.
        else if (text.includes('\n')) original?.('\n')
    }

    // A pending `rl.question` never settles once stdin ends — it neither
    // resolves nor rejects — so the end of input has to be raced separately.
    const exhausted = new Promise<never>((_, reject) => {
        const cancel = () => reject(new Cancelled())
        process.stdin.once('end', cancel)
        rl.once('close', cancel)
    })
    exhausted.catch(() => {})

    async function question(text: string, hidden: boolean): Promise<string> {
        muted = hidden
        try {
            return (await Promise.race([rl.question(text), exhausted])).trim()
        } catch (err) {
            throw err instanceof Cancelled ? err : new Cancelled()
        } finally {
            muted = false
        }
    }

    return {
        ask: (text) => question(text, false),
        askHidden: (text) => question(text, true),
        close: () => rl.close(),
    }
}
