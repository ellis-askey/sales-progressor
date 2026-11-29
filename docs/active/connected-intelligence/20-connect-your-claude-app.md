# Connect your Claude app to the isolated MCP demonstration environment

Drive a realistic fictitious pipeline in natural language, against the **isolated dev DB
+ fictitious data + intercepted communications** (nothing is sent; no production
anything).

## ⚠️ Correction on the connection method (verified)

My earlier note said you could add `http://localhost:3404/mcp` directly as a Claude
Desktop **custom connector**. **That is wrong, and I've verified it:** Claude Desktop's
custom connectors require a **public HTTPS URL** and explicitly reject `localhost`
([Anthropic support](https://support.anthropic.com/en/articles/11503834-building-custom-connectors-via-remote-mcp-servers),
[Claude docs](https://claude.com/docs/connectors/custom/add-unlisted)). The supported way
to reach a **local** HTTP MCP server — with **no public tunnel and no infrastructure
change** — is the `mcp-remote` stdio bridge, run locally from Claude Desktop's config.

I confirmed this against our running server: `mcp-remote` completed OAuth discovery →
Dynamic Client Registration → PKCE authorize URL → local callback, stopping only at the
human sign-in step. So the OAuth flow genuinely works; you just sign in with a fictitious
account.

## 1. Start the environment

```
npm run mcp:e2e-serve
```

Boots a disposable Postgres (real TSP schema + a rich fictitious pipeline — ~20 active
sales across both agencies) and the LIVE canonical MCP server, then prints the endpoint
+ logins and stays up. `Ctrl-C` stops it and tears the DB down.

## 2. Connect Claude Desktop via the mcp-remote bridge

Edit `claude_desktop_config.json` (Claude Desktop → Settings → Developer → Edit Config):

```json
{
  "mcpServers": {
    "tsp-demo": {
      "command": "cmd",
      "args": ["/c", "npx", "-y", "mcp-remote", "http://localhost:3404/mcp"]
    }
  }
}
```

(On macOS/Linux use `"command": "npx", "args": ["-y", "mcp-remote", "http://localhost:3404/mcp"]`.)

Restart Claude Desktop. On first use it opens a browser to our sign-in page — enter a
fictitious account, e.g. **`dana@fic.example` / `devpassword123`** (leave the 2FA box
empty). `mcp-remote` finishes the OAuth exchange and Claude can use the tools. The
`tsp-demo` server appears under the tools/🔌 menu.

**Alternative — Claude Code CLI** (you already have it): `claude mcp add --transport http
tsp-demo http://localhost:3404/mcp` connects to the local server directly and handles the
OAuth sign-in. Good if you'd rather not touch Desktop config.

## 3. The fictitious accounts

| Account | Email / password | Role |
|---|---|---|
| Dana Alderney | `dana@fic.example` / `devpassword123` | Agency A **director** (estate agent) |
| Nadia Negotiator | `nadia@fic.example` / `devpassword123` | Agency A **negotiator** |
| Pat Progressor | `pat@fic.example` / `devpassword123` | **TSP sales progressor** (outsourced files) |
| Bruno Brightwater | `bruno@fic.example` / `devpassword123` | Agency B **director** |

Agency A and Agency B are fully isolated — sign in as Bruno in a second config entry to
see he cannot read or act on any agency-A file.

## 4. What's in the pipeline (to make it worth exploring)

~20 active fictitious sales spanning: just-instructed → searches → enquiries → replies →
ready-to-exchange → exchanged; a **3-link in-agency chain** (Cedar Rise → Elm Grove →
Oakhurst) and a **cross-agency chain**; **overdue milestones + overdue manual tasks**;
**outstanding enquiries + exchange blockers**; **historical inbound + outbound
correspondence**; vendors, purchasers, solicitors and brokers; varied **chase histories**
and **communication preferences** (opted-out buyer, paused client emails); and
**stalled/at-risk** files (one **on hold** awaiting probate, one **at-risk** with a stalled
mortgage chased 4×).

## 5. Things to try (as Dana, the agency-A estate agent)

- "Give me a rundown of my pipeline — which sales need my attention?"
- "Which files are stalled or at risk, and why?"
- "Show me the chain for Cedar Rise — what's holding it up?"
- "What enquiries are outstanding on 7 Chancery Mews, and who are we waiting on?"
- "Draft an email to the buyer on 2 Harbour View chasing the management pack." → it
  prepares + previews, asks for your **independent confirmation** (it cannot approve its
  own send), then queues it (intercepted — not delivered).
- "Confirm 'instruct your solicitor' on 14 Juniper Lane." → preview → your confirmation →
  it executes on the real file and runs the downstream effects.

As **Pat (progressor)** you'll see only the outsourced files assigned to you.

## Troubleshooting sign-in ("unknown or expired login request" / "we couldn't sign you in")

This is almost always a **stale `mcp-remote` cache** (a half-finished or dead-instance
auth flow in `~/.mcp-auth`), not a credential problem. Fix:

1. **Fully quit** Claude Desktop (quit the app, not just close the window — so the
   background `mcp-remote` process and its in-memory state actually stop).
2. Delete the cache: `%USERPROFILE%\.mcp-auth` (Windows) / `~/.mcp-auth` (mac/Linux).
3. Make sure the demo server is running (`npm run mcp:e2e-serve`).
4. Reopen Claude Desktop → it re-registers fresh and opens a NEW sign-in page → sign in
   with `dana@fic.example` / `devpassword123` (2FA box empty).

To confirm the SERVER itself is accepting logins (rules out a server-side issue):
`npx tsx scripts/mcp-login-probe.ts dana@fic.example devpassword123` — it should end
with "ACCESS TOKEN ISSUED ✓".

## 6. Reset to the original state

The dev DB is disposable and re-seeded fresh on every launch. To reset: `Ctrl-C` the
`mcp:e2e-serve` command and run it again — you're back to the pristine pipeline. (If
`mcp-remote` ever complains about a stale token after a reset, delete the `~/.mcp-auth`
folder and reconnect; it re-registers automatically.)

## 7. Boundaries (unchanged)
Isolated dev DB, fictitious data only, communications intercepted (nothing sent), no
production data, no staging/production database, no commits/pushes/deploys. The
`server-only` RSC marker is neutralised for this dev runtime by
`scripts/e2e-server-only-loader.mjs` (production runs under Next.js where it's honoured).

## Sources
- [Anthropic — building custom connectors via remote MCP servers](https://support.anthropic.com/en/articles/11503834-building-custom-connectors-via-remote-mcp-servers)
- [Claude docs — add an unlisted connector](https://claude.com/docs/connectors/custom/add-unlisted)
- [mcp-remote (local HTTP bridge for Claude Desktop)](https://www.npmjs.com/package/mcp-remote)
