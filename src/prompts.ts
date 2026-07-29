import type { McpServer } from '@modelcontextprotocol/server'
import * as z from 'zod'
import { PROFILE_PATH } from './profile.js'

const PERSONALIZE = `Build a description of how I write, so you can draft messages that sound like me.

Steps:
1. Call sample_my_messages to collect messages I sent.
2. Read them and describe the *style*, not the content. Cover:
   - language, and how I mix them if I do
   - message length, and whether I split a thought across several messages
   - greetings and sign-offs, or their absence
   - punctuation and capitalisation habits, including what I skip
   - emoji: which ones, how often, where in the message
   - filler words, verbal tics, recurring phrasings
   - how formality shifts between close contacts and everyone else
   - what I never do — the negative space matters as much
3. Write it as short markdown, with a few short verbatim examples.
4. Save it with save_style_profile.

Two rules for the write-up:
- Describe patterns, never copy private content. Examples should be ordinary turns of
  phrase, not anything personal, and never anyone's name, address or credentials.
- If the sample is too small or too uniform to support a claim, leave the claim out and
  say the sample was thin. A confident wrong profile is worse than a short one.

Show me the profile before saving it.`

const DRAFT = `Draft a reply in my voice, using the stored style profile.

Steps:
1. Call get_style_profile. If there is none, say so and stop — do not invent a voice.
2. Call get_history for the chat to see what is being replied to.
3. Write the draft and show it to me. Do not send anything.

The profile describes how I write, not what I think. Where the two conflict — a claim,
a commitment, a decision — leave a blank for me to fill rather than guessing.`

const CATCH_UP = `Summarise what I have missed.

Call list_chats with unread_only, then get_history for the chats that matter. Group the
summary by chat, note anything that looks like it needs an answer, and say which ones
seem urgent.

Do not call mark_read — the other side sees read receipts. Leave everything unread.`

const text = (content: string) => ({
    messages: [{ role: 'user' as const, content: { type: 'text' as const, text: content } }],
})

export function registerPrompts(server: McpServer): void {
    server.registerPrompt(
        'personalize',
        {
            title: 'Learn my writing style',
            description:
                'Read messages I have sent, describe how I write, and save it locally at ' +
                `${PROFILE_PATH} for drafting later.`,
            argsSchema: z.object({}),
        },
        () => text(PERSONALIZE),
    )

    server.registerPrompt(
        'draft_reply',
        {
            title: 'Draft a reply in my voice',
            description: 'Write a reply using the saved style profile. Shows it, never sends.',
            argsSchema: z.object({
                chat: z.string().describe('Chat name or id to reply in'),
                intent: z.string().optional().describe('What the reply should get across'),
            }),
        },
        ({ chat, intent }) =>
            text(
                `${DRAFT}\n\nChat: ${chat}` + (intent ? `\nWhat I want to say: ${intent}` : ''),
            ),
    )

    server.registerPrompt(
        'catch_up',
        {
            title: 'Summarise unread chats',
            description: 'Go through unread dialogs and report what needs an answer.',
            argsSchema: z.object({}),
        },
        () => text(CATCH_UP),
    )
}
