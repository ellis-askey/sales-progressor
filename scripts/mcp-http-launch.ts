// scripts/mcp-http-launch.ts
//
// Launcher for the synthetic REMOTE MCP server. Sets a dummy DB url before
// importing the server (so the transitive access-scope/Prisma construct is
// harmless — the server never queries a DB), then starts it. Run: npm run mcp:http
// Env: MCP_PORT (default 3399), MCP_BASE_URL (default http://localhost:PORT).
//
// SCRIPTS_REGISTRY: ongoing dev tooling for the MCP synthetic foundation
// (remote/OAuth spike). Delete when the production gateway supersedes it.
// Author: Connected Intelligence. Date: 2026-11-28.

process.env.DATABASE_URL ??= "postgresql://synthetic:synthetic@localhost:5432/synthetic?schema=public";
process.env.DIRECT_URL ??= process.env.DATABASE_URL;
process.env.NEXTAUTH_SECRET ??= "synthetic-dev-only";
process.env.NODE_ENV ??= "development";

import("@/lib/mcp/http/server")
  .then((m) => m.startHttpServer())
  .catch((err: unknown) => {
    process.stderr.write(`[mcp-http] launch failed: ${(err as Error)?.stack ?? String(err)}\n`);
    process.exit(1);
  });
