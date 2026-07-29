# telegram-mcp

MCP server for **your own** Telegram account, over MTProto ([mtcute](https://mtcute.dev)).

Not a bot. It signs in as you, so it sees your private chats — the ones the Bot API can
never reach. Every call goes to Telegram's servers and returns a real confirmation, and
the desktop app does not need to be running.

Runs entirely on your machine. Your credentials and session never leave it.

## Requirements

**Node.js 22 or newer.** Check with `node --version`. Node 20 reached end of life in
April 2026 and has no prebuilt SQLite binaries, so it is not supported.

The session is stored in SQLite via `better-sqlite3`, a native module. Prebuilt binaries
are published for the even-numbered LTS releases, so 22 and 24 install without a compiler.
On an odd-numbered Node it builds from source instead and needs a toolchain —
`xcode-select --install` on macOS, `build-essential` and `python3` on Linux, and Visual
Studio with the C++ workload on Windows. Sticking to an LTS avoids all of that.

## Install

**1. Get your own API credentials.** Log in at [my.telegram.org](https://my.telegram.org) →
*API development tools* → create an application (platform `Other`, URL and description can
be blank). You get an `api_id` and an `api_hash`.

> If the page answers with a blank `ERROR`, turn off your VPN, disable browser extensions
> and retry in a private window. That fixes most cases; the rest usually clear up after a
> day.

**2. Sign in once**, in a real terminal:

```sh
TELEGRAM_API_ID=... TELEGRAM_API_HASH=... npx @vkruglikov/telegram-mcp login
```

It asks for your phone number, the code Telegram sends to the app, and your 2FA password
if you have one. This is a terminal command on purpose — as an MCP tool, the code and
password would pass through the model's context and land in chat logs.

**3. Register the server** with your MCP client. Claude Code:

```sh
claude mcp add telegram \
  --env TELEGRAM_API_ID=... \
  --env TELEGRAM_API_HASH=... \
  -- npx -y @vkruglikov/telegram-mcp
```

Or, for any client that reads a JSON config:

```json
{
  "mcpServers": {
    "telegram": {
      "command": "npx",
      "args": ["-y", "@vkruglikov/telegram-mcp"],
      "env": {
        "TELEGRAM_API_ID": "...",
        "TELEGRAM_API_HASH": "..."
      }
    }
  }
}
```

Check it works:

```sh
npx @vkruglikov/telegram-mcp status
```

It prints the account you are signed in as.

## Commands

The package is `@vkruglikov/telegram-mcp`, the command it installs is `telegram-mcp`.
Run it either way — `npx @vkruglikov/telegram-mcp <command>` needs no install, and
`npm i -g @vkruglikov/telegram-mcp` makes the short `telegram-mcp <command>` available.

| Command | What it does |
|---|---|
| `telegram-mcp` | Run the MCP server over stdio. The default — this is how a client starts it |
| `telegram-mcp login` | Sign in once, interactively |
| `telegram-mcp logout` | Revoke the session on Telegram and delete it locally |
| `telegram-mcp status` | Show which account is signed in |
| `telegram-mcp help` | Usage summary |

`logout` revokes server-side first, then deletes the local files. Deleting
`~/.telegram-mcp` by hand does not revoke anything — the session stays live under
Telegram → Settings → Devices until you remove it there.

## Tools

| Tool | What it does |
|---|---|
| `whoami` | Which account this is signed in as |
| `list_chats` | Recent dialogs, newest first — the source of `chat_id` |
| `search_chats` | Find dialogs by title or username |
| `get_history` | Recent messages of a chat. Does **not** mark them read |
| `search_messages` | Full-text search, one chat or account-wide |
| `send_message` | Send text. Immediate, no undo |
| `send_file` | Upload a local file |
| `download_media` | Save a message's attachment |
| `list_contacts` | Saved contacts |
| `mark_read` | Mark a chat read — visible to the other side |

`chat` accepts a numeric `chat_id`, a `@username`, or `"me"` for Saved Messages. Take it
from `list_chats` or `search_chats` rather than guessing: a common first name matches
several people, and `send_message` has no undo.

## Where things are stored

Everything lives in `~/.telegram-mcp` (override with `TELEGRAM_MCP_DIR`):

- `session.db` — the login session
- `downloads/` — default target for `download_media` (override with `TELEGRAM_DOWNLOAD_DIR`)

**`session.db` grants full access to your account without a password and without 2FA.**
Keep the directory private, never copy it to another machine or into a repo. If it leaks,
revoke it in Telegram → Settings → Devices, which invalidates it immediately.

Signing out: `telegram-mcp logout`, or `Settings → Devices` in any Telegram client.

## Local development

```sh
npm install
cp .env.example .env      # fill in your api_id / api_hash
npm run build
npm run smoke             # starts the server and checks every tool is registered
node dist/index.js login
node dist/index.js status
```

## Releasing

CI builds on Linux, macOS and Windows against Node 22 and 24, then runs the smoke test.

Publishing is automated on tags and authenticated with npm trusted publishing (OIDC), so
there is no token in the repository:

```sh
npm version patch && git push --follow-tags
```

The first release is manual — npm only offers the *Trusted publisher* setting once the
package exists:

```sh
npm login
npm publish --access public
```

Then, on npmjs.com, open the package's **Settings → Trusted publisher**, choose GitHub
Actions, and point it at `vkruglikov/telegram-mcp` with workflow `publish.yml`. Every
later release goes out by tag alone.

## License

MIT
