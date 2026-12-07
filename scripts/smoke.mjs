/**
 * Start the built server, speak MCP to it over stdio, and check that every tool
 * is advertised. Touches no network: `tools/list` never reaches Telegram, and
 * the credentials below are deliberately fake.
 */
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

const EXPECTED_TOOLS = [
    'whoami',
    'list_chats',
    'search_chats',
    'search_public_chats',
    'get_history',
    'search_messages',
    'search_public_posts',
    'send_message',
    'send_file',
    'download_media',
    'list_contacts',
    'mark_read',
    'sample_my_messages',
    'save_style_profile',
    'get_style_profile',
    'forget_style_profile',
    'list_accounts',
]

const EXPECTED_PROMPTS = ['personalize', 'draft_reply', 'catch_up']

const server = spawn(process.execPath, [join(ROOT, 'dist', 'index.js')], {
    env: { ...process.env, TELEGRAM_API_ID: '1', TELEGRAM_API_HASH: 'smoke' },
    stdio: ['pipe', 'pipe', 'inherit'],
})

const send = (message) => server.stdin.write(`${JSON.stringify(message)}\n`)

send({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'smoke', version: '0' },
    },
})
send({ jsonrpc: '2.0', method: 'notifications/initialized' })
send({ jsonrpc: '2.0', id: 2, method: 'tools/list' })
send({ jsonrpc: '2.0', id: 3, method: 'prompts/list' })

const fail = (reason) => {
    console.error(`smoke: ${reason}`)
    server.kill()
    process.exit(1)
}

const timer = setTimeout(() => fail('server did not answer within 30s'), 30_000)

let buffer = ''

server.stdout.on('data', (chunk) => {
    buffer += chunk
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''

    for (const line of lines) {
        if (!line.trim()) continue

        const message = JSON.parse(line)

        if (message.id === 2) {
            checkTools(message)
            continue
        }
        if (message.id !== 3) continue

        clearTimeout(timer)

        const found = (message.result?.prompts ?? []).map((prompt) => prompt.name).sort()
        const missing = EXPECTED_PROMPTS.filter((name) => !found.includes(name))

        if (missing.length) fail(`missing prompts: ${missing.join(', ')}`)
        if (found.length !== EXPECTED_PROMPTS.length) {
            fail(`expected ${EXPECTED_PROMPTS.length} prompts, got ${found.join(', ')}`)
        }

        console.log(
            `smoke: ok — ${EXPECTED_TOOLS.length} tools and ${found.length} prompts registered`,
        )
        server.kill()
        process.exit(0)
    }
})

function checkTools(message) {
    const found = (message.result?.tools ?? []).map((tool) => tool.name).sort()
    const missing = EXPECTED_TOOLS.filter((name) => !found.includes(name))

    if (missing.length) fail(`missing tools: ${missing.join(', ')}`)
    if (found.length !== EXPECTED_TOOLS.length) {
        fail(`expected ${EXPECTED_TOOLS.length} tools, got ${found.length}: ${found.join(', ')}`)
    }
}

server.on('exit', (code) => fail(`server exited early with code ${code}`))
