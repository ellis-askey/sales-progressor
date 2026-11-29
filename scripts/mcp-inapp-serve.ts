// scripts/mcp-inapp-serve.ts
//
// Stands up the ISOLATED local database for genuine in-app browser verification: an
// embedded Postgres (fixed port 5464, positively verified local before any write),
// seeded with fictitious canonical data + the restricted tsp_mcp role/RLS, plus a
// TOTP-enabled fictitious login. Writes a coord file the next-dev launcher + the
// Playwright spec read, then stays alive until SIGINT. NEVER touches staging/prod.
//   npx tsx scripts/mcp-inapp-serve.ts
// SCRIPTS_REGISTRY: dev harness for the in-app MCP auth browser round-trip (ADR-025).

process.env.DATABASE_URL ??= "postgresql://synthetic:synthetic@localhost:5432/synthetic?schema=public";
process.env.DIRECT_URL ??= process.env.DATABASE_URL;
process.env.NEXTAUTH_SECRET ??= "inapp-verify-nextauth-secret-0123456789";
process.env.NODE_ENV ??= "development";

import { writeFileSync } from "node:fs";
const PORT = 5464;
const DIR = "C:/Users/ellis/AppData/Local/Temp/claude/c--Users-ellis-Downloads-Sales-Prog-App-full/2d38740a-a500-4aaf-aee9-142b2656c1f3/scratchpad/pgdata-inapp";
const COORD = "C:/Users/ellis/AppData/Local/Temp/claude/c--Users-ellis-Downloads-Sales-Prog-App-full/2d38740a-a500-4aaf-aee9-142b2656c1f3/scratchpad/inapp-env.json";
const say = (s: string) => process.stdout.write(s + "\n");

async function main() {
  const { startCanonicalPg } = await import("@/lib/mcp/db/canonical-harness");
  const { PrismaClient } = await import("@prisma/client");
  const { FIC } = await import("@/lib/mcp/db/seed-canonical");
  const { generateTotpSecret } = await import("@/lib/security/totp");
  const { hash } = await import("bcryptjs");

  say("Bringing up the ISOLATED local DB (embedded postgres, 127.0.0.1:5464)...");
  const pg = await startCanonicalPg({ port: PORT, dir: DIR, log: () => {} });
  // Positive local-target safety check (NOT just env naming): refuse unless the URL is the
  // loopback cluster we just created, and nothing that looks like Supabase/staging/prod.
  const local = /@127\.0\.0\.1:5464\//.test(pg.appUrl) && !/supabase|pooler|\.co\b/.test(pg.appUrl);
  if (!local) { say(`ABORT: target is not the isolated local DB (${pg.appUrl})`); await pg.stop(); process.exit(1); }
  say("  isolation: embedded loopback cluster, verified ✓");

  const app = new PrismaClient({ datasources: { db: { url: pg.appUrl } } });
  // TOTP-enabled fictitious login (plaintext base32 secret; decryptIfEncrypted passes it
  // through, so verifyTotp accepts codes generated from it). Password + 2FA both genuine.
  const totpSecret = generateTotpSecret();
  const password = "InApp-Verify-Pw-" + Math.abs(PORT).toString(36);
  const EMAIL = "pilot.totp@fic.example";
  await app.user.upsert({
    where: { email: EMAIL },
    update: { password: await hash(password, 10), totpSecret, totpActivatedAt: new Date(), totpBackupCodes: [], role: "director", agencyId: FIC.agencyA, deactivatedAt: null, sessionVersion: 0, canViewAllFiles: true },
    create: { email: EMAIL, name: "TOTP Pilot", role: "director", agencyId: FIC.agencyA, canViewAllFiles: true, password: await hash(password, 10), totpSecret, totpActivatedAt: new Date(), totpBackupCodes: [] },
  });
  await app.$disconnect();

  const coord = { appUrl: pg.appUrl, mcpUrl: pg.mcpUrl, email: EMAIL, password, totpSecret, baseUrl: "http://localhost:3002", saleRef: FIC.saleX1 };
  writeFileSync(COORD, JSON.stringify(coord, null, 2));
  say("\nISOLATED DB READY. Coord file written:\n  " + COORD);
  say("  appUrl (next dev DATABASE_URL): " + pg.appUrl);
  say("  mcpUrl (MCP_DATABASE_URL):      " + pg.mcpUrl);
  say("  TOTP login: " + EMAIL + " / " + password + "  (secret " + totpSecret + ")");
  say("  Leave this running; start next dev + Playwright against it. Ctrl-C to tear down.\n");

  process.on("SIGINT", async () => { say("tearing down isolated DB..."); await pg.stop().catch(() => {}); process.exit(0); });
  await new Promise<never>(() => {});
}
main().catch((e) => { say("inapp-serve fatal: " + ((e as Error).stack ?? e)); process.exit(1); });
