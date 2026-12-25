// lib/agent/experimental-appearance.ts
//
// Reusable, server-enforced access control for the experimental "Future Glass".
// Two distinct, default-deny gates keyed to IMMUTABLE user ids:
//
//   • APPEARANCE eligibility — the exact three-account allowlist that may see/use
//     the Current/Future Glass switch and have the proposed presentation applied.
//     Enforced by resolveAuthorizedUserIds() → getExperimentalAppearanceState().
//   • PRIVILEGED TOOLING — the single PRIMARY account (design-system approvals,
//     Design Alignment, the /dev workspaces). Enforced by resolveAuthorizedUserId()
//     → isExperimentalAppearanceAuthorized(). The additional accounts get
//     appearance eligibility ONLY, never this — no developer fixture access.
//
// SECURITY NOTES (read before touching):
//  1. Plain server-only module. Do NOT add "use client" and do NOT export a Set/
//     Map that a server layout imports (the experimental-shell.ts incident:
//     a client-reference-proxy crash). Keep it functions + string constants.
//  2. RAW identity, never view-as. `requireSession()` pipes the session through
//     `applyViewAs`, which REWRITES `session.user.id`/`email` to an impersonated
//     target. Gating on that would let any superadmin "view as" an authorised
//     account and inherit the appearance. We read the RAW authenticated identity
//     via `getServerSession(authOptions)` (the JWT `token.id`), which
//     `applyViewAs` never touches — correct under cookie view-as, the
//     gallery-preview header path, agency switching, and regardless of role.
//  3. Default-deny. No session, no resolved id, role=admin/superadmin,
//     impersonation, or a non-member id all return false. Admin/superadmin powers
//     do NOT override this — it is a pure identity-membership check.
//  4. Immutable ids. We compare against each authorised account's User.id (a cuid
//     that is never mutated), resolved once per process from the unique email.
//     EXACT match only — no domain-wide/prefix matching, and all
//     plus-addresses are matched verbatim (never stripped). `FUTUREGLASS_AUTHORIZED_USER_ID`
//     (comma-separated ids accepted) pins them so an email change can't move
//     authorisation.

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/** The PRIMARY authorised account — the only one with privileged design-system
 *  tooling access. Kept in sync with the founder email (hybrid-emails.ts). */
export const EXPERIMENTAL_APPEARANCE_EMAIL = "ellis@thesalesprogressor.co.uk";

/** The exact APPEARANCE allowlist (appearance eligibility only for the additional accounts).
 *  Exact strings — the plus-addresses are deliberate and never stripped. */
export const EXPERIMENTAL_APPEARANCE_EMAILS = [
  "ellis@thesalesprogressor.co.uk",
  "ellis+boardwalk@thesalesprogressor.co.uk",
  "ellis+prog@thesalesprogressor.co.uk",
] as const;

/** The agentPreferences JSON key holding the per-account opt-in. */
export const EXPERIMENTAL_APPEARANCE_PREF_KEY = "experimentalAppearance";

/**
 * HUB-ONLY restricted cutover (founder-approved 2026-12-12). When true, Future
 * Glass is the SOLE Hub appearance for the authorised allowlist — pref-independent
 * — and the Current/Future Glass switch is removed on Hub for them. This is the
 * single, reversible rollback point: set to false (or env HUB_FG_CUTOVER="false")
 * to return Hub to the opt-in switch behaviour WITHOUT affecting any other page
 * (every other page keeps reading the per-account opt-in `enabled`). Scope is Hub
 * only because only app/agent/hub/hub-view.tsx reads `hubFgCutover`. Impersonation
 * is unaffected: the cutover requires the non-impersonating real identity (same
 * guard as `enabled`), so a superadmin viewing-as still sees the target's Current.
 */
export const HUB_FG_CUTOVER = process.env.HUB_FG_CUTOVER !== "false";

/**
 * REMINDERS-ONLY restricted cutover (prepared 2026-12-13; NOT YET ACTIVATED). Mirrors
 * HUB_FG_CUTOVER but defaults OFF — Reminders stays on the opt-in switch until the founder
 * activates it by setting REMINDERS_FG_CUTOVER="true". When true, Future Glass is the SOLE
 * Reminders appearance for the authorised allowlist (pref-independent) and the Current/
 * Future Glass switch is removed on Reminders for them. Independent of Hub (separate env +
 * field, so Hub's cutover is untouched), reversible (unset or "false"), and only
 * app/agent/work-queue/page.tsx reads it, so no other page is affected. Impersonation-safe:
 * requires the non-impersonating real identity (same guard as `enabled`/`hubFgCutover`).
 */
export const REMINDERS_FG_CUTOVER = process.env.REMINDERS_FG_CUTOVER === "true";

/**
 * ENQUIRIES-ONLY restricted cutover (founder-approved 2026-12-13). Mirrors
 * REMINDERS_FG_CUTOVER and defaults OFF — Enquiries stays on the opt-in switch until the
 * founder activates it by setting ENQUIRIES_FG_CUTOVER="true". When true, Future Glass is
 * the SOLE Enquiries appearance for the authorised allowlist (pref-independent) and the
 * Current/Future Glass switch is removed on Enquiries for them. Independent of Hub and
 * Reminders (separate env + field, so their cutovers are untouched), reversible (unset or
 * "false"), and only app/agent/enquiries/page.tsx reads it, so no other page is affected.
 * Impersonation-safe: requires the non-impersonating real identity (same guard as
 * `enabled`/`hubFgCutover`/`remindersFgCutover`). NOTE: an appearance rollback (this flag)
 * reverts only the PRESENTATION — the shared automated-chasing reliability improvements
 * (claim markers, send-outcome classification, operation records) are backend changes that
 * apply to BOTH appearances and are not reverted by flipping this flag.
 */
export const ENQUIRIES_FG_CUTOVER = process.env.ENQUIRIES_FG_CUTOVER === "true";

/**
 * APPLICATION-SHELL restricted cutover (founder-approved 2026-12-14). Independent of the
 * per-PAGE cutovers (Hub/Reminders/Enquiries): when true, the Future Glass application shell
 * (top + left navigation) is the SOLE shell for the authorised allowlist (pref-independent),
 * app-wide, INCLUDING on pages whose CONTENT has not yet been cut over (those pages keep their
 * Current content inside the Future Glass shell). Defaults OFF; activated by setting
 * SHELL_FG_CUTOVER="true". Reversible (unset / "false"). Impersonation-safe (same guard as
 * `enabled`). It does NOT enable any page's Future Glass CONTENT — each page still decides its
 * content via its own gate (hubFgCutover / remindersFgCutover / enquiriesFgCutover / the opt-in
 * `enabled`). Only app/agent/layout.tsx reads `shellFgCutover`.
 */
export const SHELL_FG_CUTOVER = process.env.SHELL_FG_CUTOVER === "true";

/**
 * COMPLETIONS-ONLY restricted cutover (founder-approved 2026-12-14). Mirrors
 * ENQUIRIES_FG_CUTOVER and defaults OFF — Completions stays on the opt-in switch until the
 * founder activates it by setting COMPLETIONS_FG_CUTOVER="true". When true, Future Glass is
 * the SOLE Completions appearance for the authorised allowlist (pref-independent) and the
 * Current/Future Glass switch is removed on Completions for them. Independent of Hub, Reminders
 * and Enquiries (separate env + field), reversible (unset or "false"), and only
 * app/agent/completions/page.tsx + app/agent/completions/loading.tsx read it, so no other page
 * is affected. Impersonation-safe (same guard as `enabled`). Code-only: the Completions FG and
 * Current presentations share the same services + server actions, so a rollback reverts only the
 * presentation. NOTE: the FG completion operational-feedback island lives in the Future Glass
 * shell, so activate this alongside SHELL_FG_CUTOVER (or with the account's opt-in on).
 */
export const COMPLETIONS_FG_CUTOVER = process.env.COMPLETIONS_FG_CUTOVER === "true";

/**
 * FUTURE GLASS CORE universal cutover (prepared 2026-12-21; DISABLED BY DEFAULT —
 * NOT YET ACTIVATED). The ONE switch that makes the Future Glass CORE EXPERIENCE —
 * the application shell (top + left navigation, integrated feedback island) AND the
 * Hub content — the default for EVERY eligible user, not just the authorised
 * allowlist. Defaults OFF; activated only by setting FG_CORE_UNIVERSAL="true".
 *
 * Deliberately a SEPARATE field from the allowlist-restricted per-surface cutovers
 * (hub/shell/reminders/enquiries/completions): those stay allowlist + opt-in gated and
 * are UNAFFECTED by this flag. This field is set in EVERY branch of
 * getExperimentalAppearanceState (before the authorisation / impersonation
 * early-returns), so it is identity-independent: it does NOT grant `authorized` (so
 * developer tooling stays restricted to the allowlist) and does NOT set `enabled` (so
 * no other page's content is cut over). Only app/agent/layout.tsx (shell) and
 * app/agent/hub/hub-view.tsx (Hub) read it. Impersonation-safe by construction — being
 * identity-independent, a superadmin viewing-as a user sees the same Future Glass core
 * the user sees (no Current/Future Glass mismatch).
 *
 * ROLLBACK: like the other flags this is read at module load and baked into the
 * deployment, so clearing the env var does NOT hot-revert a running deployment. The
 * reliable no-rebuild rollback is Vercel instant-rollback to the previous deployment;
 * setting the flag to "false" takes effect only on the next deploy. Precise procedure:
 * docs/design-system/HUB_FG_CUTOVER_AUDIT_2026-12-21.md.
 */
export const FG_CORE_UNIVERSAL = process.env.FG_CORE_UNIVERSAL === "true";

// To Do only. Roll back the page and loading state together without changing the shell.
export function showFutureGlassTodo(appearance: { enabled: boolean; coreUniversal: boolean }) {
  return appearance.enabled || appearance.coreUniversal;
}

/** Parse the (optionally comma-separated) env pin into trimmed ids. */
function pinnedIds(): string[] | null {
  const raw = process.env.FUTUREGLASS_AUTHORIZED_USER_ID;
  if (!raw) return null;
  const ids = raw.split(",").map((s) => s.trim()).filter(Boolean);
  return ids.length ? ids : null;
}

// Resolve the PRIMARY account's immutable id ONCE per process (privileged tooling).
// Failures are not cached (a transient DB blip must not permanently deny).
let cachedPrimaryId: Promise<string | null> | null = null;
// Resolve the APPEARANCE allowlist ids ONCE per process.
let cachedAllowlist: Promise<Set<string>> | null = null;

/** The PRIMARY account's immutable id — privileged-tooling gate. */
export function resolveAuthorizedUserId(): Promise<string | null> {
  const pin = pinnedIds();
  if (pin) return Promise.resolve(pin[0]); // first pinned id is the primary
  if (!cachedPrimaryId) {
    cachedPrimaryId = prisma.user
      .findUnique({ where: { email: EXPERIMENTAL_APPEARANCE_EMAIL }, select: { id: true } })
      .then((u) => u?.id ?? null)
      .catch(() => {
        cachedPrimaryId = null; // don't cache a failure
        return null;
      });
  }
  return cachedPrimaryId;
}

/** The APPEARANCE allowlist ids (all three accounts) — appearance-eligibility gate. */
export function resolveAuthorizedUserIds(): Promise<Set<string>> {
  const pin = pinnedIds();
  if (pin) return Promise.resolve(new Set(pin));
  if (!cachedAllowlist) {
    cachedAllowlist = prisma.user
      .findMany({ where: { email: { in: [...EXPERIMENTAL_APPEARANCE_EMAILS] } }, select: { id: true } })
      .then((rows) => new Set(rows.map((r) => r.id)))
      .catch(() => {
        cachedAllowlist = null; // don't cache a failure
        return new Set<string>();
      });
  }
  return cachedAllowlist;
}

/** Test/maintenance hook: clear the per-process id caches. */
export function __resetAuthorizedUserIdCache() {
  cachedPrimaryId = null;
  cachedAllowlist = null;
}

/** The RAW authenticated identity (JWT), never the view-as-swapped one. */
async function getRealIdentity(): Promise<{ id: string } | null> {
  const raw = await getServerSession(authOptions);
  if (!raw?.user?.id) return null;
  return { id: raw.user.id };
}

/** Hard gate for PRIVILEGED tooling: is the REAL authenticated user the single
 *  PRIMARY account? Use this for design-system approvals, Design Alignment, and
 *  the /dev workspaces — the appearance-only accounts are NOT authorised. */
export async function isExperimentalAppearanceAuthorized(): Promise<boolean> {
  const [real, primaryId] = await Promise.all([getRealIdentity(), resolveAuthorizedUserId()]);
  return !!real && !!primaryId && real.id === primaryId;
}

export type ExperimentalAppearanceState = {
  /** May see and use the Current/Future Glass switch. */
  authorized: boolean;
  /** The proposed appearance is active for THIS render (per-account opt-in). */
  enabled: boolean;
  /** Hub-only: Future Glass is the SOLE Hub appearance (pref-independent) for the
   *  authorised allowlist, not impersonating, with HUB_FG_CUTOVER on. Only
   *  hub-view reads this; every other page uses `enabled`. */
  hubFgCutover: boolean;
  /** Reminders-only: Future Glass is the SOLE Reminders appearance (pref-independent) for
   *  the authorised allowlist, not impersonating, with REMINDERS_FG_CUTOVER on (defaults
   *  OFF — not yet activated). Only app/agent/work-queue/page.tsx reads this. */
  remindersFgCutover: boolean;
  /** Enquiries-only: Future Glass is the SOLE Enquiries appearance (pref-independent) for
   *  the authorised allowlist, not impersonating, with ENQUIRIES_FG_CUTOVER on (defaults
   *  OFF). Only app/agent/enquiries/page.tsx reads this. */
  enquiriesFgCutover: boolean;
  /** Application-shell: the Future Glass shell (top + left nav) is the SOLE shell
   *  (pref-independent) for the authorised allowlist, not impersonating, with
   *  SHELL_FG_CUTOVER on (defaults OFF). Independent of the per-page content cutovers.
   *  Only app/agent/layout.tsx reads this. */
  shellFgCutover: boolean;
  /** Completions-only: Future Glass is the SOLE Completions appearance (pref-independent) for
   *  the authorised allowlist, not impersonating, with COMPLETIONS_FG_CUTOVER on (defaults
   *  OFF). Only app/agent/completions/page.tsx + loading.tsx read this. */
  completionsFgCutover: boolean;
  /** Future Glass CORE universal cutover: when true (env FG_CORE_UNIVERSAL), the
   *  Future Glass shell AND Hub are the default for EVERY user — identity-independent,
   *  so it does NOT grant `authorized` (dev tooling stays allowlist-only) and does NOT
   *  set `enabled` (no other page's content changes). Read only by app/agent/layout.tsx
   *  (shell) and app/agent/hub/hub-view.tsx (Hub). Defaults OFF. */
  coreUniversal: boolean;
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
  const [real, allowlist] = await Promise.all([getRealIdentity(), resolveAuthorizedUserIds()]);
  const authorized = !!real && allowlist.has(real.id);
  if (!authorized || !real) return { authorized: false, enabled: false, hubFgCutover: false, remindersFgCutover: false, enquiriesFgCutover: false, shellFgCutover: false, completionsFgCutover: false, coreUniversal: FG_CORE_UNIVERSAL };

  // No active view-as: the effective identity must be the real one. If the
  // founder is viewing-as someone, the page renders the current appearance.
  const notImpersonating = !!effectiveSession && effectiveSession.user.id === real.id;
  if (!notImpersonating) return { authorized: true, enabled: false, hubFgCutover: false, remindersFgCutover: false, enquiriesFgCutover: false, shellFgCutover: false, completionsFgCutover: false, coreUniversal: FG_CORE_UNIVERSAL };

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
  // Reached only when authorised AND not impersonating, so the Hub cutover is
  // simply the reversible flag here. Other pages ignore this and use `enabled`.
  return { authorized: true, enabled, hubFgCutover: HUB_FG_CUTOVER, remindersFgCutover: REMINDERS_FG_CUTOVER, enquiriesFgCutover: ENQUIRIES_FG_CUTOVER, shellFgCutover: SHELL_FG_CUTOVER, completionsFgCutover: COMPLETIONS_FG_CUTOVER, coreUniversal: FG_CORE_UNIVERSAL };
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
