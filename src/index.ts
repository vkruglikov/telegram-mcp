#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/server'
import { serveStdio } from '@modelcontextprotocol/server/stdio'
import { closeClient, getClient } from './client.js'
import { login } from './login.js'
import { logout } from './logout.js'
import { readProfile } from './profile.js'
import { registerPrompts } from './prompts.js'
import { registerTools } from './tools.js'

const VERSION = '0.1.0'

const USAGE = `telegram-mcp ${VERSION}

Usage: telegram-mcp [command]

  serve     Run the MCP server over stdio (default — this is how an MCP client starts it)
  login     Sign in to Telegram once, interactively
  logout    Revoke the session on Telegram and delete it locally
  status    Show which account is signed in
  help      Show this message

Credentials come from TELEGRAM_API_ID and TELEGRAM_API_HASH.
Get your own at https://my.telegram.org -> API development tools.`

async function status(): Promise<void> {
    try {
        const client = await getClient()
        const self = await client.getMe()
        console.log(`Signed in as ${self.displayName} (id ${self.id}).`)
    } catch (err) {
        console.log(err instanceof Error ? err.message : String(err))
        process.exitCode = 1
    } finally {
        await closeClient()
    }
}

// Sent once at initialize. Everything here is a rule the tool descriptions
// cannot express on their own, because it spans several calls.
const INSTRUCTIONS = `This server is signed in as the user's own Telegram account, not a bot.
Anything it sends comes from them personally.

Resolving a chat
- Never invent or guess a chat_id. Take it from list_chats or search_chats.
- One first name usually matches several dialogs. If more than one result is a
  plausible match, show them and ask which one — do not pick for the user.
- The user says a name the way they speak it; the contact may be saved in another
  script or spelling. search_chats already matches "Вадим" against "Vadim" and
  back, so search the name as given first.
- If that finds nothing, the contact is probably saved under something else: a
  short form (Саша for Александр, Dima for Dmitry), a surname, a @username, or a
  nickname. Try those, or fall back to list_chats and look. Report that you could
  not find them rather than sending to the closest guess.
- "me" is Saved Messages, the user's own notes.

Searching the rest of Telegram
- search_chats and search_messages only ever see the user's own dialogs.
  search_public_chats and search_public_posts see all of Telegram, including
  channels the user has never joined and people they have never met.
- A chat_id from a public result is a stranger. Reading its history is fine;
  writing to it is a first contact from the user's personal account, so say who
  it is and wait for a yes before sending anything.
- Names in the public directory are not unique — impostors copy popular channels
  outright. Prefer verified results, skip the ones flagged as scam, and show the
  username and member count when reporting a find.
- Free public post searches are metered per day. The result says how many are
  left; refine a query before repeating it, and do not sweep the same topic twice.

Before sending
- Messages and files are delivered immediately and cannot be unsent.
- Name the recipient back to the user before the first message of a conversation,
  so a wrong match is caught before it is delivered rather than after.

Reading
- get_history and search_messages do not mark anything as read. Only mark_read does,
  and the other side sees the read receipt, so do not call it just to tidy up.
- Chat 777000 ("Telegram") is the service chat. It contains login codes and account
  notifications. Do not read it unless asked, and never repeat a code from it.`

function buildInstructions(): string {
    const profile = readProfile()
    if (!profile) return INSTRUCTIONS

    return `${INSTRUCTIONS}

How the user writes
The description below was built from their own sent messages by the personalize prompt.
Use it when drafting on their behalf, so a message reads as theirs. It says how they
write, not what they think — never invent a fact, an opinion or a commitment to fit the
voice, and show a draft before sending it.

${profile}`
}

function serve(): void {
    serveStdio(() => {
        const server = new McpServer(
            { name: 'telegram', version: VERSION },
            { instructions: buildInstructions() },
        )
        registerTools(server)
        registerPrompts(server)
        return server
    })
}

const command = process.argv[2]

switch (command) {
    case 'login':
        await login()
        break
    case 'logout':
        await logout()
        break
    case 'status':
        await status()
        break
    case undefined:
    case 'serve':
        serve()
        break
    case 'help':
    case '--help':
    case '-h':
        console.log(USAGE)
        break
    case '--version':
    case '-v':
        console.log(VERSION)
        break
    default:
        console.error(`Unknown command: ${command}\n\n${USAGE}`)
        process.exit(1)
}
