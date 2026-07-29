#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/server'
import { serveStdio } from '@modelcontextprotocol/server/stdio'
import { closeClient, getClient } from './client.js'
import { login } from './login.js'
import { logout } from './logout.js'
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
- "me" is Saved Messages, the user's own notes.

Before sending
- Messages and files are delivered immediately and cannot be unsent.
- Name the recipient back to the user before the first message of a conversation,
  so a wrong match is caught before it is delivered rather than after.

Reading
- get_history and search_messages do not mark anything as read. Only mark_read does,
  and the other side sees the read receipt, so do not call it just to tidy up.
- Chat 777000 ("Telegram") is the service chat. It contains login codes and account
  notifications. Do not read it unless asked, and never repeat a code from it.`

function serve(): void {
    serveStdio(() => {
        const server = new McpServer(
            { name: 'telegram', version: VERSION },
            { instructions: INSTRUCTIONS },
        )
        registerTools(server)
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
