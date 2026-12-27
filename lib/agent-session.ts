// lib/agent-session.ts
//
// Shared session + theme resolution for the agent surface. Used by both
// `app/agent/layout.tsx` (the working-app shell) and the (billing-chrome)
// route-group layout (which steps billing out of the working-app chrome
// onto a quieter near-document environment). Wrapped in React `cache()`
// so calling it from two layouts in the same request hits the DB once.
//
// Extracted as part of the billing-hub v2 reframe — without this shared
// helper, each layout would re-resolve session/role/theme independently,
// hitting Prisma twice per render.

import { cache as reactCache } from "react";
import { redirect } from "next/navigation";

// React's `cache()` only exists in the server-components build of React.
// Under Jest's node environment (which loads this module transitively via
// lib/security/access-scope → lib/services/* import chains) it's
// undefined, and calling it at module scope crashed every test suite that
// touched those chains. Fall back to identity — per-request memoisation is
// a render-time optimisation, irrelevant in tests.
const cache: typeof reactCache =
  typeof reactCache === "function" ? reactCache : ((fn: never) => fn) as typeof reactCache;
import { requireSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
// Import from the LEAN inviting module, NOT lib/services/progression-clients: that
// service statically pulls the email/SMTP sender chain (node-only net/tls/dns), and
// agent-session reaches the client bundle via access-scope, so importing it from the
// heavy service breaks the Turbopack build. See lib/progression/inviting.
import { getInvitingProgressorName } from "@/lib/progression/inviting";
import {
  getAgentTheme,
  getBrandColor,
  getAppColour,
  getMobileAgentTheme,
  getNightMode,
  type AgentTheme,
  type MobileAgentTheme,
} from "@/lib/agent/themes";
import type { AppColourConfig } from "@/lib/agent/brand-theme";
import { readThemeModeFromPrefs, type ThemeMode } from "@/lib/agent/theme-mode";
import { readAuroraOpacityFromPrefs } from "@/lib/agent/aurora-opacity";
import { isGlassVariantId, type GlassVariantId, type GlassPick, type GlassPicks } from "@/lib/glass/variants";
import { isCustomStyleId, parseGlassStyles, type GlassStyle } from "@/lib/glass/custom";
import type { Session } from "next-auth";
import type { UserRole } from "@prisma/client";

const AGENT_ROLES = new Set<UserRole>([
  "director",
  "negotiator",
  "admin",
  "sales_progressor",
  "viewer",
  // Founder god mode: a superadmin may open the agent app to view/act on any
  // agency's file. Their platform scope (lib/security/access-scope.ts) grants
  // every file; writes are ghosted (lib/security/god-mode.ts). Before this they
  // were redirected to /dashboard.
  "superadmin",
]);

// Hybrid users — sales_progressor accounts that get additional powers layered
// on top of their SP role. Email allowlists live in lib/security/hybrid-emails.ts
// (edge-safe, no Node imports) so the middleware can read the same lists. Keep
// both allowlists tiny — they exist as a per-user exception, not a policy.

import { isHybridAdminEmail, isHybridSuperadminEmail, isCritiqueTesterEmail } from "@/lib/security/hybrid-emails";

export function hasAdminPowers(session: Session): boolean {
  const role = session.user.role as UserRole;
  if (role === "admin" || role === "superadmin") return true;
  if (role === "sales_progressor" && isHybridAdminEmail(session.user.email)) return true;
  return false;
}

// Hybrid superadmin — same idea, one level up. Lets the listed email reach
// /command/* despite role=sales_progressor. Bypasses the 2FA step-up flow per
// product decision (single trusted user, friction trade).
export function hasSuperAdminPowers(session: Session): boolean {
  if (session.user.role === "superadmin") return true;
  if (isHybridSuperadminEmail(session.user.email)) return true;
  return false;
}

// A hybrid superadmin is an allowlisted non-superadmin (e.g. ellis as SP) who
// reaches /command/* via hasSuperAdminPowers but is NOT a real `superadmin`
// role. The Command Centre layout uses this to decide who skips the TOTP
// step-up flow. Keyed on the email allowlist (the same signal as
// hasSuperAdminPowers and the middleware) rather than on `role !== "superadmin"`
// alone, so the two definitions can't drift. Behaviour is unchanged for every
// user who can actually reach the layout: a real superadmin returns false
// (goes through 2FA), the one allowlisted hybrid returns true (skips it).
export function isHybridSuperadmin(session: Session): boolean {
  return session.user.role !== "superadmin" && isHybridSuperadminEmail(session.user.email);
}

// Who may fire a Critique note. Superadmins always can; plus the founder test
// accounts (isCritiqueTesterEmail) so the external progression business + its
// client agency can be critiqued from their own production logins. This grants
// ONLY the critique capability — nothing else in the command centre.
export function canUseCritique(session: Session): boolean {
  return hasSuperAdminPowers(session) || isCritiqueTesterEmail(session.user.email);
}

export type AgentSessionContext = {
  session: Session;
  role: UserRole;
  isInternalStaff: boolean;
  showWelcome: boolean;
  unseenBusinessWelcome: boolean;
  theme: AgentTheme;
  brandColor: string;
  appColour: AppColourConfig;
  // DB-sourced display name (not the JWT). The JWT name goes stale after a
  // profile rename until the token refreshes; the chrome reads this instead so
  // a rename shows immediately once the /agent layout revalidates.
  userName: string;
  userImage: string | null;
  mobileTheme: MobileAgentTheme;
  nightModePref: boolean | null;
  // Elevra-backgrounds pass, 2026-08-08. Three-state theme axis
  // ("system" | "light" | "dark"). Separate from `theme` above (sunset/coastal/
  // etc.) — that legacy field stays for card/token compatibility while cards
  // still use the old --agent-* palette. themeMode drives the Elevra
  // background layer + the toggle in the topbar.
  themeMode: ThemeMode;
  // Aurora (moving background) intensity, 0–100. 100 = full, 0 = off.
  // Drives --aurora-opacity, set pre-paint by ThemeModeBoot and live-adjusted
  // by the topbar control. 2026-08-11.
  backgroundOpacity: number;
  // Design Lab (Ellis-only): per-card glass-variant picks. Empty {} for
  // non-Ellis users so their tagged cards render as defaultVariant every
  // time. Written to User.agentPreferences.glassPicks by
  // updateGlassPicksAction. 2026-08-08.
  glassPicks: GlassPicks;
  // Ellis's saved custom glass styles (named recipes). Empty for everyone
  // else. Written to User.agentPreferences.glassStyles.
  glassStyles: GlassStyle[];
  chainDeclineNotif: string | null;
  // Server-backed baseline for the notification bell's unread count
  // (User.agentPreferences.agentBellClearedAt). Null until the user first
  // clears the bell. Replaces the old per-device localStorage stamp.
  agentBellClearedAt: string | null;
  // Agency.modeProfile — drives the conditional copy in the welcome tour.
  // Defaults to "self_progressed" if the user has no agency (shouldn't
  // happen for non-internal staff, but defensive).
  agencyModeProfile: "self_progressed" | "progressor_managed" | "mixed";
  // Personal "All files / Just mine" view choice (agentPreferences.fileViewMode).
  fileViewMode: "all" | "mine";
  // The progression business that invited this agent (the ProgressionBusinessClient
  // link, set the moment the progressor adds them) — null for self-signup. Powers
  // the welcome-modal copy variant. Only resolved when the welcome modal will show.
  progressorName: string | null;
};

export const resolveAgentSession = cache(async (): Promise<AgentSessionContext> => {
  const session = await requireSession();
  const role = session.user.role as UserRole;
  if (!AGENT_ROLES.has(role)) {
    redirect("/dashboard");
  }

  const userRecord = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      name: true,
      hasSeenAgentWelcome: true,
      hasSeenProgressorWelcome: true,
      progressionBusinessRole: true,
      agentPreferences: true,
      image: true,
      chainDeclineNotificationAddress: true,
      chainDeclineNotificationAt: true,
      agency: { select: { modeProfile: true } },
    },
  });

  const isInternalStaff =
    role === "admin" || role === "sales_progressor" || role === "viewer" || role === "superadmin";
  const showWelcome = isInternalStaff ? false : !userRecord?.hasSeenAgentWelcome;
  const theme = getAgentTheme(userRecord?.agentPreferences);
  const brandColor = getBrandColor(userRecord?.agentPreferences);
  const appColour = getAppColour(userRecord?.agentPreferences);
  const userName = userRecord?.name ?? session.user.name ?? "";
  const userImage = userRecord?.image ?? null;
  const mobileTheme = getMobileAgentTheme(userRecord?.agentPreferences);
  const nightModePref = getNightMode(userRecord?.agentPreferences);
  const themeMode = readThemeModeFromPrefs(userRecord?.agentPreferences);
  const backgroundOpacity = readAuroraOpacityFromPrefs(userRecord?.agentPreferences);
  // Personal "All files / Just mine" view toggle (inlined to avoid a lib/services
  // import cycle; mirrors readFileViewMode in lib/services/agent.ts).
  const fileViewMode: "all" | "mine" =
    userRecord?.agentPreferences && typeof userRecord.agentPreferences === "object"
      && (userRecord.agentPreferences as Record<string, unknown>).fileViewMode === "mine"
      ? "mine" : "all";
  const glassPicks = readGlassPicksFromPrefs(userRecord?.agentPreferences);
  const glassStyles = readGlassStylesFromPrefs(userRecord?.agentPreferences);
  const agentBellClearedAt =
    userRecord?.agentPreferences && typeof userRecord.agentPreferences === "object"
      ? (() => {
          const v = (userRecord.agentPreferences as Record<string, unknown>).agentBellClearedAt;
          return typeof v === "string" ? v : null;
        })()
      : null;
  const chainDeclineNotif = userRecord?.chainDeclineNotificationAddress ?? null;
  const agencyModeProfile = userRecord?.agency?.modeProfile ?? "self_progressed";

  // Only the welcome modal reads this, so resolve it only when that will show —
  // no extra query on the hot path for everyone else.
  const progressorName = showWelcome ? await getInvitingProgressorName(session.user.agencyId) : null;

  return {
    session,
    role,
    isInternalStaff,
    showWelcome,
    unseenBusinessWelcome: userRecord?.progressionBusinessRole === "owner"
      ? !userRecord.hasSeenProgressorWelcome
      : !userRecord?.hasSeenAgentWelcome,
    theme,
    brandColor,
    appColour,
    userName,
    userImage,
    mobileTheme,
    nightModePref,
    themeMode,
    backgroundOpacity,
    glassPicks,
    glassStyles,
    chainDeclineNotif,
    agentBellClearedAt,
    agencyModeProfile,
    progressorName,
    fileViewMode,
  };
});

/** Reads Design-Lab glass picks off the agentPreferences JSON blob.
 *  Sanitises unknown keys / variant IDs so a bad DB row can't crash the
 *  layout. Empty object for anyone who hasn't picked anything. */
function readGlassPicksFromPrefs(prefs: unknown): GlassPicks {
  if (!prefs || typeof prefs !== "object") return {};
  const blob = (prefs as { glassPicks?: unknown }).glassPicks;
  if (!blob || typeof blob !== "object") return {};
  const out: GlassPicks = {};
  for (const [k, v] of Object.entries(blob as Record<string, unknown>)) {
    if (typeof k !== "string" || !k) continue;
    if (isGlassVariantId(v)) {
      // Legacy flat format {card: variant} → apply to both modes.
      out[k] = { light: v, dark: v };
    } else if (v && typeof v === "object") {
      const rec = v as { light?: unknown; dark?: unknown };
      const valid = (x: unknown): x is string => isGlassVariantId(x) || isCustomStyleId(x);
      const entry: GlassPick = {};
      if (valid(rec.light)) entry.light = rec.light;
      if (valid(rec.dark)) entry.dark = rec.dark;
      if (entry.light || entry.dark) out[k] = entry;
    }
  }
  return out;
}

/** Reads Ellis's saved custom glass styles off the agentPreferences JSON. */
function readGlassStylesFromPrefs(prefs: unknown): GlassStyle[] {
  if (!prefs || typeof prefs !== "object") return [];
  return parseGlassStyles((prefs as { glassStyles?: unknown }).glassStyles);
}

/**
 * Director-only guard. Use in the billing-chrome layout — negotiators get
 * a 404 (they hit the negotiator-billing-modal route instead). Internal
 * staff (admin / sales_progressor) don't have billing because they don't
 * own an agency that's being charged.
 */
export async function resolveDirectorSession(): Promise<AgentSessionContext> {
  const ctx = await resolveAgentSession();
  if (ctx.role !== "director") {
    // 404 keeps the route undiscoverable for non-directors rather than
    // signalling "exists but forbidden". Matches the existing /agent/billing
    // posture.
    const { notFound } = await import("next/navigation");
    notFound();
  }
  return ctx;
}
