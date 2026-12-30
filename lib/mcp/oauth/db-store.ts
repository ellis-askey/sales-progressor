// lib/mcp/oauth/db-store.ts
//
// Persistent OAuth state for the IN-APP MCP authorization server (ADR-026), on the
// app/authorization-server Prisma client (NOT the restricted tsp_mcp role — these are
// control-plane tables). Serverless-safe: DCR registrations, the parked /authorize
// request, the authorization code, and the refresh handle all live in Postgres so the
// handshake survives Vercel's stateless/multi-instance route handlers.
//
// Security properties implemented here:
//  • authorization codes + refresh handles are stored SHA-256 HASHED, never plaintext;
//  • single-use code consumption is ATOMIC (a conditional UPDATE whose affected-row
//    count is the lock) so concurrent redemptions cannot both succeed;
//  • refresh-token ROTATION with REPLAY DETECTION (a presented older generation or a
//    hash mismatch revokes the whole connection);
//  • CONNECTION-specific revocation (one grant row = one connection);
//  • bounded RETENTION (expired/consumed grants + abandoned clients are pruned);
//  • DCR-growth protection (per-window registration cap + prune-on-register).

import { samePermissions } from "./permissions";
import { consentedScopes, membershipKey, OPTIONAL_SCOPES } from "./permissions";
import { createHash, randomBytes } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";

type Db = PrismaClient | Prisma.TransactionClient;

export const sha256 = (s: string): string => createHash("sha256").update(s).digest("hex");
const token = (): string => randomBytes(32).toString("base64url");

export const PENDING_TTL_MS = 10 * 60 * 1000; // /authorize parked -> login -> code
export const CODE_TTL_MS = 5 * 60 * 1000; // issued code validity
const DCR_WINDOW_MS = 60 * 60 * 1000; // 1h
const DCR_MAX_PER_WINDOW = 50; // cap new client registrations / hour (growth guard)
const ABANDONED_CLIENT_MS = 30 * 24 * 60 * 60 * 1000; // prune clients unused 30d with no live grant
const CONSUMED_RETENTION_MS = 30 * 24 * 60 * 60 * 1000; // keep consumed/revoked grants 30d for audit then prune

export class OAuthStoreError extends Error {}

// ── Dynamic client registration (with growth protection) ──
export async function registerClient(
  db: Db,
  input: { realm: string; redirectUris: string[]; tokenEndpointAuthMethod?: string; grantTypes?: string[]; responseTypes?: string[]; clientName?: string },
): Promise<{ clientId: string }> {
  if (!input.redirectUris?.length) throw new OAuthStoreError("at least one redirect_uri is required");
  for (const u of input.redirectUris) {
    let parsed: URL;
    try { parsed = new URL(u); } catch { throw new OAuthStoreError(`invalid redirect_uri: ${u}`); }
    // loopback http is allowed (native apps / mcp-remote); everything else must be https.
    const loopback = parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost" || parsed.hostname === "[::1]";
    if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && loopback)) throw new OAuthStoreError(`redirect_uri must be https (or http loopback): ${u}`);
  }
  // growth guard: cap registrations per window, and opportunistically prune abandoned ones.
  const since = new Date(Date.now() - DCR_WINDOW_MS);
  const recent = await db.mcpOAuthClient.count({ where: { createdAt: { gte: since } } });
  if (recent >= DCR_MAX_PER_WINDOW) throw new OAuthStoreError("dynamic client registration rate exceeded; try again later");
  await pruneAbandonedClients(db).catch(() => {});
  const clientId = token();
  await db.mcpOAuthClient.create({
    data: {
      id: clientId,
      realm: input.realm,
      redirectUris: input.redirectUris,
      tokenEndpointAuthMethod: input.tokenEndpointAuthMethod ?? "none",
      grantTypes: input.grantTypes ?? ["authorization_code", "refresh_token"],
      responseTypes: input.responseTypes ?? ["code"],
      clientName: input.clientName ?? null,
    },
  });
  return { clientId };
}

export async function getClient(db: Db, clientId: string) {
  return db.mcpOAuthClient.findUnique({ where: { id: clientId } });
}

// ── Parked /authorize request (pre-login) ──
// Old connections predate scope consent. Give newly parked requests a distinct
// namespace, so neither an old code nor an old refresh token can be upgraded.
const GRANT_PREFIX = "consent2_";
export const currentGrant = (id: string) => id.startsWith(GRANT_PREFIX);

export async function createPendingAuthorization(
  db: Db,
  input: { clientId: string; realm: string; codeChallenge: string; redirectUri: string; scopes: string[]; resource?: string | null; state?: string | null },
): Promise<{ grantId: string }> {
  const client = await getClient(db, input.clientId);
  if (!client) throw new OAuthStoreError("unknown client");
  if (client.realm !== input.realm) throw new OAuthStoreError("client realm mismatch"); // realm-confusion refusal
  if (!client.redirectUris.includes(input.redirectUri)) throw new OAuthStoreError("redirect_uri not registered for this client");
  const g = await db.mcpOAuthGrant.create({
    data: {
      id: GRANT_PREFIX + token(), status: "pending", realm: input.realm, clientId: input.clientId,
      codeChallenge: input.codeChallenge, redirectUri: input.redirectUri,
      scopes: input.scopes, resource: input.resource ?? null, state: input.state ?? null,
      expiresAt: new Date(Date.now() + PENDING_TTL_MS),
    },
    select: { id: true },
  });
  return { grantId: g.id };
}

// ── Bind the authenticated user + issue the one-time authorization code ──
export async function bindUserAndIssueCode(
  db: Db,
  grantId: string,
  user: { userId: string; sessionVersion: number; realm: string; options?: string[]; membership?: string | null },
): Promise<{ code: string; redirectUri: string; state: string | null }> {
  const g = await db.mcpOAuthGrant.findUnique({ where: { id: grantId } });
  if (!currentGrant(grantId) || !g || g.status !== "pending" || g.revokedAt) throw new OAuthStoreError("no pending authorization");
  if (g.expiresAt < new Date()) throw new OAuthStoreError("authorization request expired");
  if (g.realm !== user.realm) throw new OAuthStoreError("realm mismatch"); // realm-confusion refusal
  const options = user.options ?? [];
  const member = options.length ? await db.user.findFirst({
    where: { id: user.userId, sessionVersion: user.sessionVersion, deactivatedAt: null },
    select: membershipFields,
  }) : null;
  const accountBinding = member && membershipKey(member);
  if (options.length && (!accountBinding || user.membership !== accountBinding)) throw new OAuthStoreError("Reconnect to confirm access");
  const scopes = consentedScopes(g.scopes, options, member ?? undefined);
  const code = token();
  const issued = await db.mcpOAuthGrant.updateMany({
    where: { id: grantId, status: "pending", revokedAt: null, scopes: { equals: g.scopes }, expiresAt: { gt: new Date() } },
    data: { status: "code", scopes, accountBinding, codeHash: sha256(code), userId: user.userId, sessionVersion: user.sessionVersion, expiresAt: new Date(Date.now() + CODE_TTL_MS) },
  });
  if (issued.count !== 1) throw new OAuthStoreError("authorization no longer available");
  return { code, redirectUri: g.redirectUri, state: g.state };
}

// ── ATOMIC single-use code consumption (concurrency-safe) ──
export async function consumeCode(
  db: Db,
  input: { code: string; clientId: string; redirectUri: string; realm: string },
): Promise<{ grantId: string; userId: string; sessionVersion: number; scopes: string[]; resource: string | null; codeChallenge: string }> {
  const codeHash = sha256(input.code);
  // The conditional updateMany is the lock: only ONE caller can flip status code->consumed.
  const claimed = await db.mcpOAuthGrant.updateMany({
    where: { codeHash, status: "code", clientId: input.clientId, realm: input.realm, redirectUri: input.redirectUri, expiresAt: { gt: new Date() }, revokedAt: null },
    data: { status: "consumed", consumedAt: new Date() },
  });
  if (claimed.count !== 1) throw new OAuthStoreError("invalid or already-used authorization code");
  const g = await db.mcpOAuthGrant.findFirst({ where: { codeHash } });
  if (!g || !g.userId) throw new OAuthStoreError("authorization code not bound to a user");
  return { grantId: g.id, userId: g.userId, sessionVersion: g.sessionVersion ?? 0, scopes: g.scopes, resource: g.resource, codeChallenge: g.codeChallenge };
}

// PKCE S256 verification (done at the token endpoint).
export function verifyPkce(codeVerifier: string, codeChallenge: string): boolean {
  if (!codeVerifier) return false;
  return createHash("sha256").update(codeVerifier).digest("base64url") === codeChallenge;
}

// ── Refresh handle: store hash + generation ──
export async function setRefresh(db: Db, grantId: string, refreshToken: string, gen: number): Promise<void> {
  await db.mcpOAuthGrant.update({ where: { id: grantId }, data: { refreshHash: sha256(refreshToken), refreshGen: gen } });
}

// ── Refresh rotation WITH replay detection ──
// presentedGen/presentedToken come from the verified refresh JWT. If the connection is
// revoked, or the presented generation/hash is not the CURRENT one, it is a replay of a
// rotated-out token: revoke the whole connection and refuse.
export async function rotateRefresh(
  db: Db,
  input: { grantId: string; presentedGen: number; presentedToken: string; nextToken: string },
): Promise<{ nextGen: number }> {
  // Compare and replace in the same statement. A second redemption cannot
  // pass a check while the first request is still signing its new token.
  const nextGen = input.presentedGen + 1;
  const result = await db.mcpOAuthGrant.updateMany({
    where: {
      id: input.grantId, status: "consumed", revokedAt: null,
      refreshGen: input.presentedGen, refreshHash: sha256(input.presentedToken),
    },
    data: { refreshGen: nextGen, refreshHash: sha256(input.nextToken) },
  });
  if (!result.count) {
    const g = await db.mcpOAuthGrant.findUnique({ where: { id: input.grantId }, select: { revokedAt: true } });
    if (!g) throw new OAuthStoreError("unknown connection");
    if (g.revokedAt) throw new OAuthStoreError("connection revoked");
    // Replay-detection revocation: kill the chain AND expire the connection's outstanding approvals.
    await runAtomic(db, async (tx) => {
      await tx.mcpOAuthGrant.update({ where: { id: input.grantId }, data: { revokedAt: new Date() } });
      await expireGrantApprovals(tx, input.grantId);
    });
    throw new OAuthStoreError("refresh token replay detected; connection revoked");
  }
  return { nextGen };
}

// ── Connection state / revocation ──
// Connection-bound-approval policy: revoking a connection (explicit admin revoke OR replay-detection)
// EXPIRES that connection's outstanding (proposed/approved) approvals, so a reconnection must request
// fresh approval. Executed/rejected records are left intact (auditability preserved). The sweep runs in
// the SAME transaction as the grant revoke; the execute path SELECTs the McpApproval row FOR UPDATE, so
// revoke-vs-execute serialises on that row — exactly one wins (no double-execute, no bypass). Ordinary
// refresh ROTATION keeps the same grantId and does NOT call these, so legitimate approvals survive refresh.
async function runAtomic(db: Db, fn: (tx: Prisma.TransactionClient) => Promise<void>): Promise<void> {
  if ("$transaction" in db && typeof (db as PrismaClient).$transaction === "function") {
    await (db as PrismaClient).$transaction((tx) => fn(tx));
    return;
  }
  await fn(db as Prisma.TransactionClient); // already inside a caller transaction
}
async function expireGrantApprovals(tx: Prisma.TransactionClient, grantId: string): Promise<void> {
  await tx.mcpApproval.updateMany({ where: { grantId, status: { in: ["proposed", "approved"] } }, data: { status: "expired" } });
}
const membershipFields = { role: true, agencyId: true, progressionBusinessId: true, progressionBusinessRole: true } as const;

export async function permitsRequest(db: Db, grantId: string, input: {
  clientId: string; userId: string; scopes: string[]; realm: string; resource: string; sessionVersion: number;
}): Promise<boolean> {
  if (!currentGrant(grantId) || !input.userId || !input.clientId || !input.realm) return false;
  const g = await db.mcpOAuthGrant.findUnique({ where: { id: grantId }, select: {
    status: true, revokedAt: true, userId: true, sessionVersion: true, realm: true,
    clientId: true, scopes: true, resource: true, accountBinding: true,
  } });
  if (g && g.scopes.some(s => OPTIONAL_SCOPES.includes(s))) {
    const member = await db.user.findUnique({ where: { id: input.userId }, select: membershipFields });
    if (!member || !g.accountBinding || g.accountBinding !== membershipKey(member)) return false;
  }
  return !!g && g.status === "consumed" && !g.revokedAt && g.userId === input.userId &&
    g.clientId === input.clientId && g.realm === input.realm && g.sessionVersion === input.sessionVersion &&
    (!g.resource || g.resource === input.resource) && samePermissions(g.scopes, input.scopes);
}

export async function isConnectionActive(db: Db, grantId: string): Promise<boolean> {
  const g = await db.mcpOAuthGrant.findUnique({ where: { id: grantId }, select: { revokedAt: true } });
  return !!g && g.revokedAt === null;
}
export async function revokeConnection(db: Db, grantId: string): Promise<void> {
  await runAtomic(db, async (tx) => {
    await tx.mcpOAuthGrant.updateMany({ where: { id: grantId }, data: { revokedAt: new Date() } });
    await expireGrantApprovals(tx, grantId);
  });
}
// Revoke ALL of a user's MCP connections (e.g. on a global sessionVersion bump / "sign out everywhere").
// Expires every outstanding connection-bound approval for the user (all belong to now-revoked grants).
export async function revokeAllForUser(db: Db, userId: string): Promise<number> {
  let count = 0;
  await runAtomic(db, async (tx) => {
    const r = await tx.mcpOAuthGrant.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
    count = r.count;
    await tx.mcpApproval.updateMany({ where: { actorUserId: userId, grantId: { not: null }, status: { in: ["proposed", "approved"] } }, data: { status: "expired" } });
  });
  return count;
}

// ── Bounded retention / cleanup (run by a scheduled job) ──
export async function pruneAbandonedClients(db: Db): Promise<number> {
  const cutoff = new Date(Date.now() - ABANDONED_CLIENT_MS);
  const r = await db.mcpOAuthClient.deleteMany({ where: { createdAt: { lt: cutoff }, lastUsedAt: null, grants: { none: {} } } });
  return r.count;
}
export async function cleanupExpiredGrants(db: Db): Promise<{ grants: number; clients: number }> {
  const now = new Date();
  const expired = await db.mcpOAuthGrant.deleteMany({ where: { status: { in: ["pending", "code"] }, expiresAt: { lt: now } } });
  const old = await db.mcpOAuthGrant.deleteMany({ where: { OR: [{ status: "consumed", consumedAt: { lt: new Date(Date.now() - CONSUMED_RETENTION_MS) } }, { revokedAt: { lt: new Date(Date.now() - CONSUMED_RETENTION_MS) } }] } });
  const clients = await pruneAbandonedClients(db);
  return { grants: expired.count + old.count, clients };
}
