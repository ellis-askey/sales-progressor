// lib/agent/experimental-appearance.ts
//
// Reusable, server-enforced access control for the experimental "Future Glass"
// APPEARANCE. Restricted to EXACTLY one account, keyed to its IMMUTABLE user id,
// default-deny. This is the shared infrastructure every subsequent experimental
// page inherits — a page opts in by calling getExperimentalAppearanceState() and
// only rendering the proposed presentation when `enabled` is true.
//
// SECURITY NOTES (read before touching):
//  1. Plain server-only module. Do NOT add "use client" and do NOT export a Set/
//     Map that a server layout imports (the experimental-shell.ts incident:
//     a client-reference-proxy crash). Keep it functions + string constants.
//  2. RAW identity, never view-as. `requireSession()` pipes the session through
//     `applyViewAs`, which REWRITES `session.user.id`/`email` to an impersonated
//     target. Gating on that would let any superadmin "view as" the authorised
//     account and inherit the appearance. We read the RAW authenticated identity
//     via `getServerSession(authOptions)` (the JWT `token.id`), which
//     `applyViewAs` never touches — correct under cookie view-as, the
//     gallery-preview header path, agency switching, and regardless of role.
//  3. Default-deny. No session, no resolved authorised id, role=admin/superadmin,
//     impersonation, or a mismatched id all return false. Admin/superadmin powers
//     do NOT override this restriction — it is a pure identity equality check.
//  4. Immutable id. We compare against the authorised account's User.id (a cuid
//     that is never mutated), resolved once per process from the unique email.
//     `FUTUREGLASS_AUTHORIZED_USER_ID` pins it explicitly so a future email
//     change can't move authorisation.

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/** The single authorised account. Kept in sync with the founder email used
 *  elsewhere (hybrid-emails.ts). The ID is what is actually enforced. */
export const EXPERIMENTAL_APPEARANCE_EMAIL = "ellis@thesalesprogressor.co.uk";

/** The agentPreferences JSON key holding the per-account opt-in. */
export const EXPERIMENTAL_APPEARANCE_PREF_KEY = "experimentalAppearance";

// Resolve the authorised account's immutable user id ONCE per process. Failures
// are not cached (so a transient DB blip doesn't permanently deny). An explicit
// env override pins the id and skips the lookup entirely.
let cachedIdPromise: Promise<string | null> | null = null;

export function resolveAuthorizedUserId(): Promise<string | null> {
  const pinned = process.env.FUTUREGLASS_AUTHORIZED_USER_ID?.trim();
  if (pinned) return Promise.resolve(pinned);
  if (!cachedIdPromise) {
    cachedIdPromise = prisma.user
      .findUnique({ where: { email: EXPERIMENTAL_APPEARANCE_EMAIL }, select: { id: true } })
      .then((u) => u?.id ?? null)
      .catch(() => {
        cachedIdPromise = null; // don't cache a failure
        return null;
      });
  }
  return cachedIdPromise;
}

/** Test/maintenance hook: clear the per-process id cache. */
export function __resetAuthorizedUserIdCache() {
  cachedIdPromise = null;
}

/** The RAW authenticated identity (JWT), never the view-as-swapped one. */
async function getRealIdentity(): Promise<{ id: string } | null> {
  const raw = await getServerSession(authOptions);
  if (!raw?.user?.id) return null;
  return { id: raw.user.id };
}

/** Hard gate: is the REAL authenticated user the single authorised account?
 *  Use this in any server action or route that exposes experimental data. */
export async function isExperimentalAppearanceAuthorized(): Promise<boolean> {
  const [real, authorizedId] = await Promise.all([getRealIdentity(), resolveAuthorizedUserId()]);
  return !!real && !!authorizedId && real.id === authorizedId;
}

export type ExperimentalAppearanceState = {
  /** May see and use the Current/Future Glass switch. */
  authorized: boolean;
  /** The proposed appearance is active for THIS render. */
  enabled: boolean;
};

/**
 * Full appearance state for a page render.
 *
 * `enabled` additionally requires, beyond authorisation:
 *   - NO active view-as — when the founder is impersonating another user they see
 *     that user's real (current) experience, so the effective session id must
 *     equal the real authenticated id; and
 *   - the authorised account's own opt-in preference
 *     (agentPreferences.experimentalAppearance === true).
 *
 * @param effectiveSession the `requireSession()` result the page already holds
 *        (its `user.id` is the EFFECTIVE, possibly-impersonated identity).
 */
export async function getExperimentalAppearanceState(
  effectiveSession: { user: { id: string } } | null | undefined,
): Promise<ExperimentalAppearanceState> {
  const [real, authorizedId] = await Promise.all([getRealIdentity(), resolveAuthorizedUserId()]);
  const authorized = !!real && !!authorizedId && real.id === authorizedId;
  if (!authorized || !real) return { authorized: false, enabled: false };

  // No active view-as: the effective identity must be the real one. If the
  // founder is viewing-as someone, the page renders the current appearance.
  const notImpersonating = !!effectiveSession && effectiveSession.user.id === real.id;
  if (!notImpersonating) return { authorized: true, enabled: false };

  // The authorised account's own opt-in, read from their immutable id.
  const user = await prisma.user.findUnique({
    where: { id: real.id },
    select: { agentPreferences: true },
  });
  const prefs =
    user?.agentPreferences && typeof user.agentPreferences === "object"
      ? (user.agentPreferences as Record<string, unknown>)
      : {};
  const enabled = prefs[EXPERIMENTAL_APPEARANCE_PREF_KEY] === true;
  return { authorized: true, enabled };
}

export type FgApprovalRecordLite = { status: string; version: string; note?: string; at: string };

/** The authorised account's Future Glass design-system approvals (empty for
 *  anyone else). Read server-side by the approval workspace. */
export async function getFutureglassApprovals(): Promise<Record<string, FgApprovalRecordLite>> {
  const [real, authorizedId] = await Promise.all([getRealIdentity(), resolveAuthorizedUserId()]);
  if (!real || !authorizedId || real.id !== authorizedId) return {};
  const user = await prisma.user.findUnique({ where: { id: real.id }, select: { agentPreferences: true } });
  const prefs =
    user?.agentPreferences && typeof user.agentPreferences === "object"
      ? (user.agentPreferences as Record<string, unknown>)
      : {};
  const a = prefs["futureglassApprovals"];
  return (a && typeof a === "object" ? a : {}) as Record<string, FgApprovalRecordLite>;
}

/** The authorised account's Design Alignment decisions (per discipline section:
 *  status + tuned values + note + version). Empty for anyone else. */
export async function getDesignAlignment(): Promise<Record<string, unknown>> {
  const [real, authorizedId] = await Promise.all([getRealIdentity(), resolveAuthorizedUserId()]);
  if (!real || !authorizedId || real.id !== authorizedId) return {};
  const user = await prisma.user.findUnique({ where: { id: real.id }, select: { agentPreferences: true } });
  const prefs =
    user?.agentPreferences && typeof user.agentPreferences === "object"
      ? (user.agentPreferences as Record<string, unknown>)
      : {};
  const a = prefs["designAlignment"];
  return (a && typeof a === "object" ? (a as Record<string, unknown>) : {});
}
