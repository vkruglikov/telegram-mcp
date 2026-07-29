# telegram-mcp

MCP server for **your own** Telegram account, over MTProto ([mtcute](https://mtcute.dev)).

Not a bot — it signs in as you, so it reaches your private chats. Needs Node 22+.

## Install

Two steps, both required, in this order. The first creates your session, the second tells
the client how to start the server — neither works without the other.

```sh
# 1. sign in once — interactive, asks for your phone, the code and 2FA if you use it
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

Verify with `npx @vkruglikov/telegram-mcp status`.

## Everything stays on your machine

There is no service behind this. The server runs as a local process, talks straight to
Telegram, and stores everything in `~/.telegram-mcp`:

- `session.db` — your login session
- `style.md` — your writing-style profile, if you made one
- `downloads/` — where `download_media` saves files

Nothing is sent anywhere else. No account of ours, no telemetry, no third party ever sees
your credentials, your session or your messages.

**Treat `session.db` like a password.** It grants full access to your account without the
password and without 2FA. Keep it private, never copy it to another machine or into a
repo. If it leaks, revoke it in Telegram → Settings → Devices.

Signing out: `npx @vkruglikov/telegram-mcp logout` revokes the session server-side and
deletes it locally. Deleting the folder by hand does not revoke anything.

## Getting TELEGRAM_API_ID and TELEGRAM_API_HASH

They are yours, not ours — one pair per Telegram account, free.

1. Open [my.telegram.org](https://my.telegram.org) and log in with your phone number
2. Go to **API development tools**
3. Create an application — platform `Other`, URL and description can be blank
4. Copy **App api_id** and **App api_hash**

> Blank `ERROR` on that page is a known long-standing bug on Telegram's side. Turn off
> your VPN, disable browser extensions, retry in a private window. Most cases clear up
> that way; the rest usually work after a day.

Sign-in is a terminal command, not a tool, on purpose: as a tool, the login code and your
2FA password would pass through the model's context and land in chat logs.

## Tools

| Tool | What it does |
|---|---|
| `whoami` | Which account this is signed in as |
| `list_chats` | Recent dialogs, newest first — the source of `chat_id` |
| `search_chats` | Find dialogs by name. Matches across scripts: `Вадим` finds `Vadim` |
| `get_history` | Recent messages. Does **not** mark them read |
| `search_messages` | Full-text search, one chat or account-wide |
| `send_message` | Send text. Immediate, no undo |
| `send_file` | Upload a local file |
| `download_media` | Save a message's attachment |
| `list_contacts` | Saved contacts |
| `mark_read` | Mark a chat read — the other side sees it |

`chat` takes a numeric `chat_id`, a `@username`, or `"me"` for Saved Messages.

## Writing in your voice

Three prompts, which Claude Code shows as slash commands:

| Prompt | |
|---|---|
| `personalize` | Reads messages you have sent, describes how you write, saves it |
| `draft_reply` | Drafts a reply in that voice. Shows it, never sends |
| `catch_up` | Summarises unread chats and flags what needs an answer |

`personalize` samples your own messages from recent private chats, works out the patterns
— length, punctuation, emoji, greetings, what you never do — and stores the description in
`~/.telegram-mcp/style.md`. It shows you the profile before saving. From the next start it
is loaded automatically, so drafts sound like you without being asked each time.

The profile describes *how* you write, not what you think. Facts, opinions and
commitments are still yours to supply, and drafts are always shown before anything is
sent. `get_style_profile` prints it, `forget_style_profile` deletes it.

The server also ships usage rules to the client: resolve a chat before sending, never
guess an id, ask when a name matches several people. Read tools are annotated read-only
and the two sending tools are flagged as irreversible, so clients can confirm before
they fire.

## Commands

`npx @vkruglikov/telegram-mcp <command>`, or just `telegram-mcp <command>` after
`npm i -g @vkruglikov/telegram-mcp`.

| Command | |
|---|---|
| *(none)* | Run the MCP server over stdio — how a client starts it |
| `login` | Sign in, interactively |
| `logout` | Revoke the session and delete it |
| `status` | Show the signed-in account |
| `help` | Usage |

## Development

```sh
npm install
cp .env.example .env
npm test        # unit tests
npm run smoke   # starts the server, checks every tool is registered
```

Releases go out by tag, authenticated with npm trusted publishing (OIDC) — no token in
the repo:

```sh
npm version patch && git push --follow-tags
```

The first publish is manual (`npm publish --access public`), since npm only offers the
*Trusted publisher* setting once the package exists.

## License

MIT
