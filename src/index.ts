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

function serve(): void {
    serveStdio(() => {
        const server = new McpServer({ name: 'telegram', version: VERSION })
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
