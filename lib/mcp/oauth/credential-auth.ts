// lib/mcp/oauth/credential-auth.ts
//
// I-2: TSP credential verification for the MCP OAuth login, reusing the EXACT
// primitives and checks of the production NextAuth credentials authorize()
// (lib/auth.ts): find-by-email, deactivation refusal, bcrypt password compare, and
// mandatory TOTP / backup-code when 2FA is active. MCP therefore offers NO weaker
// route around the existing login security. It runs against the authentication
// connection (the app's DB role) — credential verification is an authorization-
// server concern; all MCP DATA + the per-request identity re-check use the
// restricted role (lib/mcp/oauth/identity.ts). Rate-limiting / analytics / event
// logging from the web authorize() are production cross-cutting and omitted here.

import { compare } from "bcryptjs";
import type { PrismaClient } from "@prisma/client";
import { verifyTotp, consumeBackupCode } from "@/lib/security/totp";
import { decryptIfEncrypted } from "@/lib/security/token-crypto";
import type { SyntheticPrincipal } from "@/lib/mcp/auth";

export interface TspCredentials {
  email: string;
  password: string;
  totp?: string;
}

/** Verify credentials exactly as the web login does; return the principal or null. */
export async function verifyTspCredentials(authDb: PrismaClient, creds: TspCredentials): Promise<SyntheticPrincipal | null> {
  const email = (creds.email ?? "").toLowerCase().trim();
  if (!email || !creds.password) return null;

  const user = await authDb.user.findUnique({ where: { email } });
  if (!user || !user.password) return null;
  if (user.deactivatedAt) return null; // removed team members cannot sign in

  const valid = await compare(creds.password, user.password);
  if (!valid) return null;

  // 2FA: once activated, a valid TOTP or one-time backup code is mandatory — the
  // MCP path can NOT bypass it (same enforcement as lib/auth.ts).
  if (user.totpActivatedAt && user.totpSecret) {
    const code = (creds.totp ?? "").trim();
    let twoFaOk = code ? verifyTotp(decryptIfEncrypted(user.totpSecret), code) : false;
    if (!twoFaOk && code && user.totpBackupCodes.length > 0) {
      const remaining = await consumeBackupCode(code, user.totpBackupCodes);
      if (remaining) {
        twoFaOk = true;
        await authDb.user.update({ where: { id: user.id }, data: { totpBackupCodes: remaining } });
      }
    }
    if (!twoFaOk) return null;
  }

  return {
    userId: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    agencyId: user.agencyId ?? "",
    progressionBusinessId: user.progressionBusinessId ?? null,
    progressionBusinessRole: user.progressionBusinessRole ?? null,
    canViewAllFiles: user.canViewAllFiles ?? false,
    sessionVersion: user.sessionVersion ?? 0,
  };
}
