# telegram-mcp

Your Telegram account, in an MCP client. Not a bot — it signs in as you, so it reaches
your private chats, and anything it sends comes from you.

## Install

Node 22+. First get your own Telegram API keys: open
[my.telegram.org](https://my.telegram.org) → **API development tools** → create an app
(platform `Other`, the rest can be blank) → copy **api_id** and **api_hash**.

> A blank `ERROR` on that page is a long-standing Telegram bug. Turn off your VPN, retry
> in a private window; the rest usually work after a day.

Then two steps, in this order:

```sh
# 1. sign in once — asks for your phone, the code, and 2FA if you use it
TELEGRAM_API_ID=... TELEGRAM_API_HASH=... npx @vkruglikov/telegram-mcp login

# 2. register the server (Claude Code; same credentials)
claude mcp add telegram \
  --env TELEGRAM_API_ID=... \
  --env TELEGRAM_API_HASH=... \
  -- npx -y @vkruglikov/telegram-mcp
```

Any client that reads a JSON config instead:

```json
{
  "mcpServers": {
    "telegram": {
      "command": "npx",
      "args": ["-y", "@vkruglikov/telegram-mcp"],
      "env": { "TELEGRAM_API_ID": "...", "TELEGRAM_API_HASH": "..." }
    }
  }
}
```

Check it with `npx @vkruglikov/telegram-mcp status`. Sign out with `logout`.

Signing in is a terminal command, not a tool, on purpose: as a tool, the login code and
your 2FA password would pass through the model's context and land in chat logs.

## What it can do

**Your chats** — list dialogs and unread, read history, full-text search, send messages
and files, download attachments, mark read. Reading never marks anything read; only
`mark_read` does, and the other side sees it.

**All of Telegram** — `search_public_chats` finds channels, groups and people you have
never opened; `search_public_posts` searches the text of every public channel. Telegram
allows a few free post searches a day and the result says how many are left.

**Your voice** — three prompts, shown as slash commands. `personalize` reads messages you
have sent, works out how you write (length, punctuation, emoji, what you never do) and
saves the description; from then on `draft_reply` writes in that voice. `catch_up`
summarises unread chats and flags what needs an answer.

Drafts are always shown before anything is sent, and sending has no undo, so the server
tells the client to confirm the recipient first.

## Everything stays on your machine

There is no service behind this. The server is a local process that talks straight to
Telegram and keeps everything in `~/.telegram-mcp`:

- `session.db` — your login session
- `style.md` — your writing-style profile, if you made one
- `downloads/` — where downloaded attachments land

No account of ours, no telemetry, no third party. Your credentials, your session and your
messages never go anywhere else.

**Treat `session.db` like a password.** It grants full access to your account without the
password and without 2FA. Never copy it to another machine or into a repo. If it leaks,
revoke it in Telegram → Settings → Devices. `logout` revokes it server-side and deletes
it; deleting the folder by hand revokes nothing.

## License

MIT
