// GET /api/integrations/outlook/callback
//
// Microsoft redirects here after the user signs in + consents. We validate the
// OAuth state, exchange the authorization code for tokens server-side, identify
// the mailbox via Graph /me, and persist an encrypted connection against the
// currently authenticated user. Then we redirect back to Settings with a
// success/error flag. Tokens are never logged and never leave the server.

import { NextResponse } from "next/server";
import { requireSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { encryptSecret } from "@/lib/security/token-crypto";
import { hasSuperAdminPowers } from "@/lib/agent-session";
import {
  exchangeCodeForTokens,
  fetchGraphMe,
  OUTLOOK_SCOPE_STRING,
  OUTREACH_OUTLOOK_SCOPE_STRING,
  outreachOAuthConfig,
} from "@/lib/integrations/outlook/config";
import { storeOutreachConnection } from "@/lib/integrations/outlook/outreach-connect";
import { verifyOutlookState, OUTLOOK_STATE_COOKIE } from "@/lib/integrations/outlook/state";
import { assertOwnerOfClient } from "@/lib/services/progression-clients";

// Send agency users back to the Account area, internal staff to the Command
// Centre, so the flow returns to the surface it started from.
function returnPathFor(user: { role?: string | null; progressionBusinessId?: string | null }): string {
  if (user.role === "director" || user.role === "negotiator") return "/agent/account/connections";
  if (user.role === "sales_progressor" && user.progressionBusinessId) return "/agent/settings/connections";
  return "/command/settings/connections";
}

export async function GET(req: Request) {
  const session = await requireSession();
  const url = new URL(req.url);
  // Default landing (the owner's own connections surface). Overridden below to the
  // client page when this was a per-client inbound-mailbox connect.
  let back = new URL(returnPathFor(session.user), url.origin);

  // Always clear the one-shot state cookie on the way out.
  const finish = (params: Record<string, string>) => {
    for (const [k, v] of Object.entries(params)) back.searchParams.set(k, v);
    const res = NextResponse.redirect(back);
    res.cookies.delete(OUTLOOK_STATE_COOKIE);
    return res;
  };

  // Microsoft returned an error (e.g. user cancelled consent).
  const oauthError = url.searchParams.get("error");

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookie = req.headers.get("cookie");
  const cookieState = cookie
    ?.split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${OUTLOOK_STATE_COOKIE}=`))
    ?.slice(OUTLOOK_STATE_COOKIE.length + 1);

  const verified = verifyOutlookState(cookieState, state ?? undefined, session.user.id);
  if (oauthError) {
    if (verified.ok && verified.purpose !== "outreach" && verified.agencyId &&
        await assertOwnerOfClient(session,verified.agencyId)) {
      back = new URL("/agent/clients/"+encodeURIComponent(verified.agencyId),url.origin);
      back.searchParams.set("tab","branding");
      const approval = /\bAADSTS90094\b/.test(url.searchParams.get("error_description") ?? "");
      return finish({outlook:"error",reason:approval?"admin_required":"denied"});
    }
    return finish({outlook:"error",reason:oauthError});
  }
  if (!code || !verified.ok) {
    return finish({ outlook: "error", reason: "state" });
  }

  // ── Outreach branch (Business OS Batch 8E, runbook doc 11 Phase B) ──────────
  // The signed state carries purpose:"outreach" (set only by the superadmin-
  // gated connect-outreach route — it cannot be forged without breaking the
  // HMAC). This branch is a Command Centre feature: re-check superadmin here
  // (defence in depth), exchange the code with the OUTREACH scope set, validate
  // the GRANTED scopes, and store the single purpose:"outreach" connection.
  // It returns before the filing/per-client logic below and NEVER touches a
  // purpose:"filing" connection. No SendGrid, no fallback sender of any kind.
  if (verified.purpose === "outreach") {
    back = new URL("/command/growth", url.origin);
    back.searchParams.set("tab", "inbox");
    if (!hasSuperAdminPowers(session)) {
      return finish({ outreach: "error", reason: "forbidden" });
    }
    try {
      const tokens = await exchangeCodeForTokens(code, {
        scope: OUTREACH_OUTLOOK_SCOPE_STRING,
        oauth: outreachOAuthConfig(),
      });
      if (!tokens.refresh_token) {
        return finish({ outreach: "error", reason: "no_refresh_token" });
      }
      // The MEMBER identity — expected and correct: the shared mailbox has no
      // sign-in; sending-as is enforced by /users/{OUTREACH_MAILBOX_ADDRESS}
      // targeting in the Graph client, never by this credential's own address.
      const me = await fetchGraphMe(tokens.access_token);
      if (!me.email) {
        return finish({ outreach: "error", reason: "no_identity" });
      }
      const stored = await storeOutreachConnection(prisma, {
        userId: session.user.id,
        me,
        tokens: { ...tokens, refresh_token: tokens.refresh_token },
        grantedScopeFallback: OUTREACH_OUTLOOK_SCOPE_STRING,
      });
      if (!stored.ok) {
        return finish({ outreach: "error", reason: stored.reason });
      }
      // scopesOk false = stored unusable (needsReconnect + honest lastError):
      // Entra admin consent for the .Shared scopes hasn't been granted yet.
      return finish({ outreach: stored.scopesOk ? "connected" : "missing_scopes" });
    } catch (err) {
      console.error("[outlook] outreach connect failed:", (err as Error).message);
      return finish({ outreach: "error", reason: "exchange" });
    }
  }

  // Per-client inbound mailbox: the signed state carries the client agency. Send
  // the user back to that client's page, and re-check ownership now (defence in
  // depth — a business may have stopped serving the agency since it started the
  // flow). A connection is NEVER tagged to an agency the owner can't claim.
  const agencyId = verified.agencyId;
  if (agencyId) {
    const owner = await assertOwnerOfClient(session, agencyId);
    if (!owner) {
      back = new URL(returnPathFor(session.user), url.origin);
      return finish({ outlook: "error", reason: "not_your_client" });
    }
    back = new URL(`/agent/clients/${agencyId}`, url.origin);
    back.searchParams.set("tab", "branding");
  }

  try {
    const tokens = await exchangeCodeForTokens(code);
    if (!tokens.refresh_token) {
      // offline_access should guarantee this; treat its absence as a failure
      // rather than silently storing a connection we can't keep alive later.
      return finish({ outlook: "error", reason: "no_refresh_token" });
    }

    const me = await fetchGraphMe(tokens.access_token);
    if (!me.email) {
      return finish({ outlook: "error", reason: "no_identity" });
    }

    const tokenExpiresAt = new Date(Date.now() + tokens.expires_in * 1000);
    const data = {
      // null for the owner's own connection; the client agency for a per-client one.
      agencyId: agencyId ?? null,
      email: me.email,
      displayName: me.displayName,
      accessToken: encryptSecret(tokens.access_token),
      refreshToken: encryptSecret(tokens.refresh_token),
      tokenExpiresAt,
      scope: tokens.scope || OUTLOOK_SCOPE_STRING,
    };

    // Add a new mailbox, or refresh this same mailbox if it's already connected.
    await prisma.outlookConnection.upsert({
      where: {
        userId_microsoftUserId: { userId: session.user.id, microsoftUserId: me.id },
      },
      create: { userId: session.user.id, microsoftUserId: me.id, ...data },
      update: data,
    });

    return finish({ outlook: "connected", ...(agencyId ? { inbound: "connected" } : {}) });
  } catch (err) {
    // Log the message only (our helpers throw with codes, not token contents).
    console.error("[outlook] connect failed:", (err as Error).message);
    return finish({ outlook: "error", reason: "exchange" });
  }
}
