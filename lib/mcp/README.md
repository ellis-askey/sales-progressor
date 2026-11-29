# Connected Intelligence — MCP synthetic foundation (package P-D)

The first working end-to-end MCP integration. A minimal, **provider-independent**
MCP server (stdio) exposing **read-only** property tools against **synthetic**
data, with **agency isolation enforced by the real access-scope functions**.
Synthetic-only, local-only, **disabled in production**.

> This is the Phase-03 "secure foundation + one harmless read-only probe" from the
> [roadmap](../../docs/active/connected-intelligence/01-roadmap.md). It proves the
> token → scope → tool → result path and tenant isolation. The remote OAuth gateway
> (ADR-001/002) and live data are later, separately-approved packages.

## What's here

| File | Role |
|---|---|
| `synthetic/fixtures.ts` | Two fictitious agencies, users of different roles, a TSP progressor with an assigned file, a shared chain. No DB, no real data. |
| `auth.ts` | Synthetic HMAC bearer credential — fail-closed verification; **privilege floor** (admin/superadmin/founder unreachable). Stands in for the pilot's OAuth token. |
| `scope.ts` | Resolves a verified principal to an `AccessScope` using the **real** `getAccessScope`, and decides per-sale visibility with the **real** `canReadTransaction`. |
| `tools.ts` | `list_sales` + `get_sale_details` with a minimised projection (no internal ids; not-found == forbidden). |
| `server.ts` | The stdio MCP server. Refuses to run in production or against a real `DATABASE_URL`. |

Reuse: the isolation decision is **the same code the UI uses** (`lib/security/access-scope.ts`) — not a reimplementation.

## Verify it (no Claude needed)

```bash
npm run test -- __tests__/mcp/isolation.test.ts   # 12 unit tests: isolation, privilege floor, fail-closed, tools
npm run mcp:smoke                                  # end-to-end over the real stdio transport (spawns the server, connects as Agency A then B)
```

## Connect it to Claude Desktop (experience it yourself)

1. **Mint synthetic tokens:**
   ```bash
   npm run mcp:mint
   ```
   This prints three credentials:
   - **Dana Alderney** (Agency A director) → sees `SALE-A1`, `SALE-A2`
   - **Bruno Brightwater** (Agency B director) → sees `SALE-B1`
   - **Pat Progressor** (TSP internal, assigned) → sees `SALE-A1` only

2. **Open the Claude Desktop config:** `%APPDATA%\Claude\claude_desktop_config.json`
   (Claude Desktop → Settings → Developer → Edit Config). Add:
   ```json
   {
     "mcpServers": {
       "tsp-synthetic": {
         "command": "cmd",
         "args": ["/c", "C:\\Users\\ellis\\Downloads\\Sales Prog App\\full\\scripts\\mcp-synthetic.cmd"],
         "env": {
           "MCP_SYNTHETIC_TOKEN": "PASTE_A_TOKEN_FROM_mcp:mint_HERE",
           "DATABASE_URL": "postgresql://synthetic:synthetic@localhost:5432/synthetic?schema=public"
         }
       }
     }
   }
   ```
   Paste **one** token into `MCP_SYNTHETIC_TOKEN`. (The `DATABASE_URL` is a dummy — the server refuses to run with a real one.)

3. **Restart Claude Desktop.** The `tsp-synthetic` connector appears with two tools.

4. **Try it in a chat:**
   - *"List the property sales I can see."* → as Agency A you get SALE-A1 + SALE-A2; as Agency B just SALE-B1.
   - *"Show me the details of SALE-A1."* → stage, next action, price, parties, chain.
   - **Prove isolation:** connected as **Agency A**, ask *"Show me the details of SALE-B1."* → "No sale found within your permitted scope." Swap the token to **Agency B**, restart, and B1 is visible but A1/A2 are not.

To switch identity, change `MCP_SYNTHETIC_TOKEN` and restart Claude Desktop.

## Guarantees

- **Synthetic only** — the server imports no Prisma client path; it reads only `fixtures.ts`.
- **Prod-disabled** — refuses to start if `NODE_ENV=production`/`VERCEL`, or if `DATABASE_URL` looks real (contains `supabase`/`pooler`).
- **Fail-closed** — no valid credential → the server refuses to start.
- **Privilege floor** — a credential can only ever resolve to a non-privileged (`agency`/`business`/`assigned`) scope; `all`/`platform`/superadmin are rejected at both the auth and scope layers.
- **Provider-independent** — stdio is the standard MCP transport; any MCP client can launch it. The remote OAuth gateway is the next transport, not a rewrite.
