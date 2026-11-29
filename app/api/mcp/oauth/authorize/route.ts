import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getAccessScope } from "@/lib/security/access-scope";
import { startAuthorization, completeAuthorization, OAuthFlowError } from "@/lib/mcp/oauth/flow";
import { OAuthStoreError } from "@/lib/mcp/oauth/db-store";
import { isMcpEnabledForUser } from "@/lib/services/mcp-controls";
import { baseUrlOf } from "@/lib/mcp/http/in-app";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GENUINE NextAuth federation: if there is no TSP session, send the user to the REAL
// /login (which does password + TOTP + rate-limit + account-status + audit) and come back
// here; once authenticated, bind the real user and issue the authorization code. Identity
// is taken from getServerSession (canonical) — never from the client.
export async function GET(req: NextRequest) {
  const base = baseUrlOf(req);
  const url = new URL(req.url);
  const p = url.searchParams;
  const params = {
    clientId: p.get("client_id") ?? "",
    redirectUri: p.get("redirect_uri") ?? "",
    codeChallenge: p.get("code_challenge") ?? "",
    codeChallengeMethod: p.get("code_challenge_method") ?? "",
    scope: p.get("scope") ?? undefined,
    resource: p.get("resource") ?? undefined,
    state: p.get("state") ?? undefined,
  };

  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    // Preserve the whole authorize request across the login round-trip.
    const login = new URL("/login", base);
    login.searchParams.set("callbackUrl", req.url);
    return NextResponse.redirect(login, { status: 302 });
  }

  // Privilege floor: a privileged account (admin/superadmin/hybrid → all/platform/demo)
  // must never be able to obtain an MCP token. Refuse at issuance, not just per request.
  const scope = getAccessScope(session);
  if (scope.kind === "all" || scope.kind === "platform" || scope.kind === "demo") {
    return NextResponse.json({ error: "access_denied", error_description: "This account type cannot be connected via MCP." }, { status: 403 });
  }

  const u = await prisma.user.findUnique({ where: { id: session.user.id }, select: { sessionVersion: true, deactivatedAt: true } });
  if (!u || u.deactivatedAt) {
    return NextResponse.json({ error: "access_denied", error_description: "Account not available." }, { status: 403 });
  }

  // Enablement gate (ADR-020, default-deny): do not issue an authorization code to an
  // account for which MCP is not enabled (global + agency + user). Server-enforced.
  if (!(await isMcpEnabledForUser(session.user.id))) {
    return NextResponse.json({ error: "access_denied", error_description: "MCP is not enabled for this account." }, { status: 403 });
  }

  try {
    const { grantId } = await startAuthorization(prisma, { ...params });
    const { code, redirectUri, state } = await completeAuthorization(prisma, grantId, { userId: session.user.id, sessionVersion: u.sessionVersion ?? 0 });
    const to = new URL(redirectUri);
    to.searchParams.set("code", code);
    if (state) to.searchParams.set("state", state);
    return NextResponse.redirect(to, { status: 302 });
  } catch (err) {
    // Validation errors (unknown client, unregistered redirect_uri, bad PKCE) must NOT
    // redirect to an unvalidated URI — return a direct error.
    const msg = err instanceof Error ? err.message : "authorization failed";
    const status = err instanceof OAuthStoreError || err instanceof OAuthFlowError ? 400 : 500;
    return NextResponse.json({ error: "invalid_request", error_description: msg }, { status });
  }
}
