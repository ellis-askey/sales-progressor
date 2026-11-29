// scripts/mcp-synthetic-launch.ts
//
// Launcher for the synthetic MCP server. Sets a DUMMY database url (never a real
// one) BEFORE importing the server, so the transitive Prisma construct in the
// real access-scope chain is harmless — the server never queries a DB. Then
// dynamically imports the server (dynamic import defers evaluation until after
// the env is set, which a static import could not guarantee under ESM).
//
// Claude Desktop launches this file via `npx tsx <abs path>` with
// MCP_SYNTHETIC_TOKEN in its env. See lib/mcp/README.md.
//
// SCRIPTS_REGISTRY: ongoing dev tooling for the MCP synthetic foundation
// (package P-D). Delete when the remote OAuth gateway replaces the stdio server.
// Author: Connected Intelligence. Date: 2026-11-28.

process.env.DATABASE_URL ??= "postgresql://synthetic:synthetic@localhost:5432/synthetic?schema=public";
process.env.DIRECT_URL ??= process.env.DATABASE_URL;
process.env.NEXTAUTH_SECRET ??= "synthetic-dev-only";
process.env.NODE_ENV ??= "development";

// No top-level await (keeps this runnable whether tsx treats the file as CJS or
// ESM). The env above is set synchronously before the server module evaluates.
import("@/lib/mcp/server").catch((err: unknown) => {
  process.stderr.write(`[mcp-synthetic] launch failed: ${(err as Error)?.stack ?? String(err)}\n`);
  process.exit(1);
});
