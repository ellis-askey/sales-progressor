import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getAccessScope } from "@/lib/security/access-scope";
import { startAuthorization, completeAuthorization, OAuthFlowError } from "@/lib/mcp/oauth/flow";
import { currentGrant, OAuthStoreError } from "@/lib/mcp/oauth/db-store";
import { isMcpEnabledForUser } from "@/lib/services/mcp-controls";
import { baseUrlOf } from "@/lib/mcp/http/in-app";

import { csrf, eq, isStagingEnv } from "@/lib/mcp/http/confirm-page";
import { connectionReviewPage } from "@/lib/mcp/http/approval-shell";
import { membershipKey, offeredOptions, pilotRole, WRITE } from "@/lib/mcp/oauth/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY" };

function refuse(error: string, message: string, status = 400) {
  return NextResponse.json({ error, error_description: message }, { status, headers: noStore });
}

async function account() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  const scope = getAccessScope(session);
  if (!pilotRole(session.user.role) || !["agency", "assigned", "business"].includes(scope.kind) ||
      !(await isMcpEnabledForUser(session.user.id))) return false;
  const user = await prisma.user.findUnique({
    where: { id: session.user.id }, select: { id: true, name: true, role: true, agencyId: true, progressionBusinessId: true, progressionBusinessRole: true, sessionVersion: true, deactivatedAt: true },
  });
  if (!user || user.deactivatedAt || user.role !== session.user.role || !process.env.NEXTAUTH_SECRET) return false;
  return user;
}

const denied = () => refuse("access_denied", "This account cannot connect. Check your access and try again.", 403);

export async function GET(req: NextRequest) {
  const base = baseUrlOf(req);
  const user = await account();
  if (user === null) {
    const login = new URL("/login", base);
    login.searchParams.set("callbackUrl", "/api/mcp/oauth/authorize" + new URL(req.url).search);
    return NextResponse.redirect(login, { status: 302, headers: noStore });
  }
  if (!user) return denied();
  const p = new URL(req.url).searchParams;
  const resource = base + "/api/mcp";
  if (p.get("response_type") !== "code") return refuse("unsupported_response_type", "Use an authorisation code");
  if (p.has("resource") && p.get("resource") !== resource) return refuse("invalid_target", "Check the connection address");
  if (p.getAll("scope").length > 1) return refuse("invalid_scope", "Provide one set of permissions");
  try {
    const { grantId } = await startAuthorization(prisma, {
      clientId: p.get("client_id") ?? "", redirectUri: p.get("redirect_uri") ?? "",
      codeChallenge: p.get("code_challenge") ?? "", codeChallengeMethod: p.get("code_challenge_method") ?? "",
      scope: p.get("scope") ?? undefined, resource, state: p.get("state") ?? undefined,
    });
    const pending = await prisma.mcpOAuthGrant.findUniqueOrThrow({
      where: { id: grantId }, select: { scopes: true, redirectUri: true },
    });
    const html = connectionReviewPage({
      name: user.name || "your account", destination: new URL(pending.redirectUri).origin,
      write: pending.scopes.includes(WRITE), staging: isStagingEnv(), options: offeredOptions(pending.scopes, user),
    }, { grantId, csrf: csrf(user.id, `connect:${user.sessionVersion}:${grantId}:${membershipKey(user)}`) });
    return new NextResponse(html, { headers: {
      ...noStore, "Content-Type": "text/html; charset=utf-8",
      // A form under no-referrer posts Origin: null in Chromium. Send the
      // origin alone on this page, never the OAuth request path or query.
      // Keep no-referrer on the callback redirect and the strict POST check.
      "Referrer-Policy": "strict-origin",
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'",
    } });
  } catch (err) {
    if (err instanceof OAuthFlowError) return refuse(err.code, err.message);
    if (err instanceof OAuthStoreError) return refuse("invalid_request", "Check the connector and its return address");
    return refuse("server_error", "The connection could not be prepared. Try again.", 500);
  }
}

export async function POST(req: NextRequest) {
  const base = baseUrlOf(req);
  if (req.headers.get("origin") !== base) return denied();
  const user = await account();
  if (!user) return denied();
  const form = await req.formData().catch(() => null);
  const grantId = String(form?.get("grant") ?? "");
  const decision = form?.get("decision");
  if (!currentGrant(grantId) || !eq(String(form?.get("csrf") ?? ""), csrf(user.id, `connect:${user.sessionVersion}:${grantId}:${membershipKey(user)}`)) ||
      (decision !== "allow" && decision !== "deny")) return denied();
  const pending = await prisma.mcpOAuthGrant.findFirst({
    where: { id: grantId, status: "pending", revokedAt: null, expiresAt: { gt: new Date() }, resource: base + "/api/mcp" },
    select: { redirectUri: true, state: true },
  });
  if (!pending) return refuse("invalid_request", "This request has expired or was already used. Start the connection again.");
  const to = new URL(pending.redirectUri);
  if (decision === "deny") {
    const cancelled = await prisma.mcpOAuthGrant.deleteMany({ where: { id: grantId, status: "pending" } });
    if (cancelled.count !== 1) return denied();
    to.searchParams.set("error", "access_denied");
  } else {
    try {
      const { code } = await completeAuthorization(prisma, grantId, {
        userId: user.id, sessionVersion: user.sessionVersion, membership: membershipKey(user),
        options: (form?.getAll("option") ?? []).map(String),
      });
      to.searchParams.set("code", code);
    } catch {
      return refuse("invalid_request", "This request is unavailable. Start the connection again.");
    }
  }
  if (pending.state) to.searchParams.set("state", pending.state);
  return NextResponse.redirect(to, { status: 303, headers: noStore });
}
