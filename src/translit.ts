/**
 * Match a Cyrillic name against a Latin one and back.
 *
 * People ask for "Вадим" while the contact is saved as "Vadim", or type "Sasha"
 * for "Саша". A plain substring search misses both, so each side is folded to
 * Latin before comparing, and the letters people spell more than one way are
 * matched as alternatives rather than guessed.
 */

/** One canonical Latin spelling per letter, used to fold a name for comparison. */
const CANONICAL: Record<string, string> = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z',
    и: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
    с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh',
    щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
    // Ukrainian and Belarusian letters that turn up in names
    і: 'i', ї: 'i', є: 'e', ґ: 'g', ў: 'u',
}

/**
 * Letters with no single accepted spelling. Михаил is written Mikhail and
 * Mihail, Юлия is Yuliya, Juliya and Iuliia — all are matched.
 */
const ALTERNATIVES: Record<string, string[]> = {
    х: ['kh', 'h'],
    ж: ['zh', 'j'],
    й: ['i', 'y', 'j'],
    е: ['e', 'ye', 'je'],
    ё: ['e', 'yo', 'jo'],
    ю: ['yu', 'iu', 'ju'],
    я: ['ya', 'ia', 'ja'],
    щ: ['sch', 'shch'],
    ц: ['ts', 'c'],
    ы: ['y', 'i'],
    г: ['g', 'h'],
    в: ['v', 'w'],
}

/** Lowercase, drop accents, and fold Cyrillic to its canonical Latin spelling. */
export function toLatin(text: string): string {
    const plain = text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
    return [...plain].map((char) => CANONICAL[char] ?? char).join('')
}

function escapeRegExp(text: string): string {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Build a predicate that tells whether `query` occurs in a name, ignoring
 * script, case and accents. Returns a plain substring test for Latin queries
 * and an alternatives-aware one for Cyrillic.
 */
export function nameMatcher(query: string): (name: string) => boolean {
    const trimmed = query.trim()
    if (!trimmed) return () => false

    const hasCyrillic = /\p{Script=Cyrillic}/u.test(trimmed)
    const folded = toLatin(trimmed)

    if (!hasCyrillic) {
        return (name) => toLatin(name).includes(folded)
    }

    const pattern = [...trimmed.toLowerCase()]
        .map((char) => {
            const options = ALTERNATIVES[char]
            if (options) return `(?:${options.join('|')})`

            const canonical = CANONICAL[char]
            if (canonical === '') return '' // ъ and ь have no Latin counterpart
            return escapeRegExp(canonical ?? char)
        })
        .join('')

    const regex = new RegExp(pattern)

    // The canonical fold catches spellings the alternatives miss, and vice versa.
    return (name) => {
        const latin = toLatin(name)
        return latin.includes(folded) || regex.test(latin)
    }
}
