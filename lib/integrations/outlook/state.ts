// lib/integrations/outlook/state.ts
//
// OAuth `state` handling for the Outlook connect flow. Protects against CSRF
// and account-linking attacks: the state is a random nonce, and we stash a
// signed copy — bound to the connecting user's id — in an httpOnly cookie.
// On callback we require (a) the cookie signature to verify, (b) the cookie's
// user id to match the current session, and (c) the returned `state` to equal
// the nonce. Anything else is rejected.

import "server-only";
import crypto from "crypto";

export const OUTLOOK_STATE_COOKIE = "sp_outlook_oauth_state";
export const OUTLOOK_STATE_MAX_AGE_SECONDS = 600; // 10 minutes

function signingKey(): Buffer {
  const hex = process.env.ADMIN_TOTP_ENCRYPTION_KEY;
  if (!hex) throw new Error("[outlook/state] ADMIN_TOTP_ENCRYPTION_KEY is not set");
  return Buffer.from(hex, "hex");
}

function sign(payload: string): string {
  return crypto.createHmac("sha256", signingKey()).update(payload).digest("hex");
}

/**
 * Creates a fresh state. Returns the `state` value to send to Microsoft and the
 * `cookieValue` to store in the httpOnly state cookie.
 *
 * `agencyId` is carried (signed) through the round-trip so the callback knows
 * which client agency a per-client inbound mailbox is for; omit it for the
 * owner's own user-level connect. cuids and the empty string carry no dots, so
 * the dot-delimited payload stays unambiguous.
 *
 * `purpose` (Business OS Batch 8E) marks a connect flow whose callback must
 * branch — currently only "outreach". It rides INSIDE the signed payload (a
 * fifth, dot-free segment), so it cannot be forged or swapped without breaking
 * the HMAC: a filing connect can never be replayed into an outreach store.
 * Restricted to [a-z_] to keep the dot-delimited payload unambiguous.
 */
export function createOutlookState(
  userId: string,
  agencyId?: string | null,
  purpose?: string | null
): { state: string; cookieValue: string } {
  if (purpose && !/^[a-z_]+$/.test(purpose)) {
    throw new Error("[outlook/state] purpose must match [a-z_]+");
  }
  const nonce = crypto.randomBytes(32).toString("hex");
  // 5-part payload only when a purpose is present; the plain flows keep the
  // existing 4-part payload so nothing already in flight changes shape.
  const payload = purpose
    ? `${userId}.${agencyId ?? ""}.${purpose}.${nonce}`
    : `${userId}.${agencyId ?? ""}.${nonce}`;
  return { state: nonce, cookieValue: `${payload}.${sign(payload)}` };
}

/**
 * Validates the returned `state` against the stored cookie for the given user.
 * Uses constant-time comparison. Returns `{ ok, agencyId, purpose }`; `ok` is
 * true only on a full match. Accepts the 5-part payload (with purpose — Batch
 * 8E), the 4-part payload (with agencyId) and the old 3-part payload, so
 * states already in flight during a deploy still verify; the older shapes
 * yield `purpose: null`.
 */
export function verifyOutlookState(
  cookieValue: string | undefined,
  returnedState: string | undefined,
  userId: string
): { ok: boolean; agencyId: string | null; purpose: string | null } {
  const fail = { ok: false as const, agencyId: null, purpose: null };
  if (!cookieValue || !returnedState) return fail;
  const parts = cookieValue.split(".");
  let cookieUserId: string, agencySeg: string, purposeSeg: string, nonce: string, sig: string;
  if (parts.length === 5) {
    [cookieUserId, agencySeg, purposeSeg, nonce, sig] = parts;
  } else if (parts.length === 4) {
    [cookieUserId, agencySeg, nonce, sig] = parts;
    purposeSeg = "";
  } else if (parts.length === 3) {
    [cookieUserId, nonce, sig] = parts;
    agencySeg = "";
    purposeSeg = "";
  } else {
    return fail;
  }

  const signedPayload =
    parts.length === 5
      ? `${cookieUserId}.${agencySeg}.${purposeSeg}.${nonce}`
      : parts.length === 4
        ? `${cookieUserId}.${agencySeg}.${nonce}`
        : `${cookieUserId}.${nonce}`;
  const expectedSig = sign(signedPayload);
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return fail;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return fail;

  if (cookieUserId !== userId) return fail;

  const nonceBuf = Buffer.from(nonce);
  const stateBuf = Buffer.from(returnedState);
  if (nonceBuf.length !== stateBuf.length) return fail;
  if (!crypto.timingSafeEqual(nonceBuf, stateBuf)) return fail;

  return { ok: true, agencyId: agencySeg || null, purpose: purposeSeg || null };
}
