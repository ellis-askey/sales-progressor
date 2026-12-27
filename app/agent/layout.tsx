import type { Metadata, Viewport } from "next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { WelcomeProvider } from "@/components/welcome/WelcomeProvider";
import { welcomeEnabled, welcomeContext } from "@/lib/welcome/context";
import { AgentShell } from "@/components/layout/AgentShell";
import { AgentShellExperimental } from "@/components/layout/AgentShellExperimental";
import { FutureGlassShell } from "@/components/layout/FutureGlassShell";
import { userHasAnySale } from "@/lib/agent/has-sales";
import { usesExperimentalShell } from "@/lib/agent/experimental-shell";
import { FirstLookAccess } from "@/components/agent/first-look/Access";
import { getExperimentalAppearanceState } from "@/lib/agent/experimental-appearance";
import { AgentToaster } from "@/components/agent/AgentToaster";
import { ChainDeclineBanner } from "@/components/agent/ChainDeclineBanner";
import { FeedbackWidget } from "@/components/feedback/FeedbackWidget";
import { AgentInstallPrompt } from "@/components/agent/AgentInstallPrompt";
import { AgentPwaPing } from "@/components/agent/AgentPwaPing";
import { resolveAgentSession } from "@/lib/agent-session";
import { agencyUserHasSelfManagedFiles } from "@/lib/agent/self-managed-nav";
import { computeNavBadgeCounts } from "@/lib/agent/nav-badges";
import { progressionBusinessesEnabled, outsourcedIntakeEnabled } from "@/lib/progression/flags";
import { canMigrateSale } from "@/lib/agency-features/migrate-sale";
import { resolveBusinessMember, businessHasClients } from "@/lib/services/progression-clients";
import { getProgressorWelcomeState } from "@/lib/services/progressor-chase-prefs";
import { getAgentChasePrefs } from "@/lib/services/agent-chase-prefs";
import { ProgressorWelcomeModal } from "@/components/agent/ProgressorWelcomeModal";
import { SelfManagedWelcomeModal } from "@/components/agent/SelfManagedWelcomeModal";
import { WorkspaceArrival } from "@/components/auth/WorkspaceArrival";
import { ThemeModeBoot } from "@/components/theme/ThemeModeBoot";
import { ThemeModeReapply } from "@/components/theme/ThemeModeReapply";
import { AppBackground } from "@/components/decor/AppBackground";
import { FileBackTracker } from "@/components/agent/FileBackTracker";
import { GlassPicksProvider } from "@/lib/glass/context";
import { AiEnabledProvider } from "@/components/ai/AiEnabledProvider";
import { aiEnabled } from "@/lib/ai/enabled";
import { PageFadeIn } from "@/components/loading/PageFadeIn";
import { appColourCss } from "@/lib/agent/brand-theme";
import "./styles/themes.css";
import "./styles/agent-system.css";
import "./styles/agent-hover-link.css";
// Elevra-backgrounds pass, 2026-08-08. Page-level backgrounds keyed on
// [data-theme="light|dark"] on <html>. Coexists with the shell's
// data-theme={"sunset"|...} on .agent-shell-root (different selector,
// different token names). Cards still read --agent-* tokens.
import "@/app/styles/elevra.css";
// Design Lab (Ellis-only) — 22 glass variant classes + v00 baseline.
// Dormant until GlassCard consumers land in commit C. See file docstring.
import "@/app/styles/glass.css";

// Makes the agent app installable as a real PWA: a home-screen app on mobile
// and a standalone window on desktop Chrome/Edge (the "Install" affordance only
// appears once a valid manifest + service worker are present). start_url +
// icons live in public/manifest.json (scope "/"). The iOS home-screen icon is
// served automatically from app/apple-icon.png; Android/desktop use the
// manifest icon. Without this, tapping "Add to home screen" produced a
// generic, unbranded shortcut.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F7FA" },
    { media: "(prefers-color-scheme: dark)", color: "#191A1D" },
  ],
};

export const metadata: Metadata = {
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    title: "Sales Progressor",
    statusBarStyle: "default",
  },
};

export default async function AgentLayout({ children }: { children: React.ReactNode }) {
  const { session, isInternalStaff, showWelcome, unseenBusinessWelcome, theme, brandColor, appColour, userName, userImage, mobileTheme, nightModePref, themeMode, backgroundOpacity, glassPicks, glassStyles, chainDeclineNotif, agentBellClearedAt, agencyModeProfile, progressorName, fileViewMode } =
    await resolveAgentSession();
  void theme; void mobileTheme; void brandColor; // legacy preset/hex fields; the app now runs on the App Colour config

  // Personal All/Mine view toggle shows only for an agency user ALLOWED to see all
  // (director, or a negotiator the director granted "All files"). Everyone else has
  // nothing to toggle, so the control is hidden.
  const canToggleViewAll =
    (session.user.role === "director") ||
    (session.user.role === "negotiator" && session.user.canViewAllFiles === true);


  // Gates the Reminders + Auto-emails nav items (see helper docstring).
  const hasSelfManagedFiles = await agencyUserHasSelfManagedFiles(
    session.user.role,
    session.user.id,
    session.user.agencyId,
  );

  // Nav "needs attention" badges (To-Do, Enquiries, Reminders, Chains,
  // Completions) — each a "your move" count, computed once here for first paint
  // and refetched client-side on navigation so they stay live. See
  // lib/agent/nav-badges.ts.
  const badges = await computeNavBadgeCounts(session, hasSelfManagedFiles);

  // Whether the quick-action dock's New note / New email are usable (a note/email
  // needs a sale to attach to). Disabled with a hint before the first sale.
  const hasSales = await userHasAnySale(session);

  // One lookup, two uses. "Clients" nav + new-sale→clients stay owner-only
  // (showClientsNav). isBusinessMember (owner OR team) points the Account link at
  // the member's own settings area instead of the blank agency account. The flag
  // is checked first so there is NO extra query in production until switched on.
  const businessMember = progressionBusinessesEnabled() ? await resolveBusinessMember(session) : null;
  const showClientsNav = !!businessMember?.isOwner;
  const isBusinessMember = !!businessMember;
  // A non-owner team member's "New sale" dead-ends (bounces to the hub) until the
  // business has a client to attach a sale to — hide it until then (P1). Owners go
  // via the Clients screen, which is never a dead-end, so they're unaffected.
  const businessMemberHasClients = businessMember && !businessMember.isOwner
    ? await businessHasClients(businessMember.businessId)
    : true;

  // Completed users resolve the film only if they ask to replay it from Help.
  // Keep the previous modals available for an independent visual rollback.
  const useNewWelcome = welcomeEnabled();
  const journey = useNewWelcome && !session.user.viewAsOperatorId &&
    !session.user.demoSandboxTransactionIds?.length && (!isInternalStaff || isBusinessMember);
  const welcome = journey && (isBusinessMember ? unseenBusinessWelcome : showWelcome)
    ? await welcomeContext(session)
    : null;
  const progressorWelcome = !useNewWelcome && businessMember?.isOwner
    ? await getProgressorWelcomeState(session)
    : null;

  const selfManagedWelcomePrefs =
    !useNewWelcome && showWelcome && !progressorWelcome && !progressorName && session.user.role === "director" && session.user.agencyId
      ? await getAgentChasePrefs(session.user.agencyId, session.user.id)
      : null;

  // Experimental chrome (Floating drawers / Compact command bar) via a persisted
  // switcher. A pure UI swap; everyone else gets the production AgentShell. The
  // allowlist + check live in a SERVER-SAFE module — importing a Set from the
  // "use client" AgentShell into this server component made it a client-reference
  // proxy whose `.has` threw on every /agent page (incident 2026-11-11). Widen by
  // editing lib/agent/experimental-shell.ts.
  // Future Glass application shell — the redesigned top bar + persistent rail,
  // app-wide, ONLY when Future Glass appearance is enabled. Gated by the exact
  // same server-side state the Hub + /agent/comms use (RAW identity, default-deny,
  // opt-in pref, disabled under impersonation) — one eligibility check, no drift.
  // Everyone else, and the authorised account with Future Glass off, keeps the
  // unchanged experimental shell (or the legacy AgentShell behind the shell gate).
  const fgAppearance = await getExperimentalAppearanceState(session);
  // The Future Glass SHELL (top + left nav) applies when the restricted shell cutover is on for
  // this authorised, non-impersonating identity (SHELL_FG_CUTOVER — defaults OFF) OR when they've
  // opted in via the appearance switch. The shell is INDEPENDENT of each page's CONTENT cutover:
  // a page whose content isn't cut over still renders its Current content inside the FG shell.
  // Everyone else (and the authorised account with the shell off + opt-in off) keeps the unchanged
  // experimental shell (or the legacy AgentShell behind the shell gate).
  const Shell = usesExperimentalShell(session.user.email)
    ? ((fgAppearance.shellFgCutover || fgAppearance.enabled || fgAppearance.coreUniversal) ? FutureGlassShell : AgentShellExperimental)
    : AgentShell;

  // AI master switch (#291): mirror the global flag to client AI-trigger
  // components so they hide when AI is off.
  const aiOn = await aiEnabled();

  return (
    <div data-theme="custom" style={{ display: "contents" }}>
      {/* The user's App Colour config, derived into the full token set + button
          tokens at render (light + dark), overriding the neutral
          [data-theme="custom"] base. */}
      <style dangerouslySetInnerHTML={{ __html: appColourCss(appColour) }} />
      {/* Inline script runs BEFORE React hydrates — sets data-theme +
          elevra-bg on <html> so first paint has the right background. */}
      <ThemeModeBoot initialMode={themeMode} initialAuroraOpacity={backgroundOpacity} />
      {/* Client companion to the boot script: re-establishes <html> theme + bg
          state on client-side navigation into the agent app (the inline boot
          script only runs on a hard load), fixing the dimmed nav when returning
          from the Command Centre. */}
      <WorkspaceArrival name={userName} intro={welcome?.step === "intro" && !welcome.deferred} />
      <ThemeModeReapply initialMode={themeMode} initialAuroraOpacity={backgroundOpacity} />
      {/* WebGL backdrop: SoftAurora on dark, Iridescence on light,
          CSS fallback on iOS. Reads data-theme on <html> and swaps live. */}
      <AppBackground />
      {/* Records where you came from before entering each file, so the file
          hero's "Back" returns you there (not always "all files"). */}
      <FileBackTracker />
      {/* Design Lab (Ellis-only) — provides per-card glass-variant picks
          via context. Empty for anyone who hasn't set picks, so their
          tagged cards render as their defaultVariant (v00 = today). */}
      <GlassPicksProvider initialPicks={glassPicks} initialStyles={glassStyles} initialMode={themeMode}>
      <AiEnabledProvider enabled={aiOn}>
      <AgentToaster>
        <WelcomeProvider key={session.user.id} enabled={journey} initial={welcome}>
        <Shell showRailHelp={!isInternalStaff || isBusinessMember} session={session} showWelcome={showWelcome && !useNewWelcome} theme={theme} mobileTheme={mobileTheme} userName={userName} userImage={userImage} nightModePref={nightModePref} themeMode={themeMode} backgroundOpacity={backgroundOpacity} agencyModeProfile={agencyModeProfile} progressorName={progressorName} suppressSimpleWelcome={!!selfManagedWelcomePrefs} hasSelfManagedFiles={hasSelfManagedFiles} todoDueCount={badges.todo} enquiriesOpenCount={badges.enquiries} remindersCount={badges.reminders} chainsCount={badges.chains} completionsCount={badges.completions} agentBellClearedAt={agentBellClearedAt} whatsNewVisible={badges.whatsNewVisible} whatsNewUnread={badges.whatsNewUnread} showClientsNav={showClientsNav} isBusinessMember={isBusinessMember} businessMemberHasClients={businessMemberHasClients} canMigrateSale={canMigrateSale(session)} canToggleViewAll={canToggleViewAll} fileViewMode={fileViewMode} hasSales={hasSales}>
          {session.user.viewAsOperatorId && (
            <div style={{ padding: "12px 24px 0" }}>
              <div
                role="status"
                style={{
                  display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12,
                  padding: "9px 14px", borderRadius: 12, fontSize: 13, fontWeight: 600, color: "#fff",
                  background: "linear-gradient(90deg,#0ea5e9,#6366f1)", boxShadow: "0 4px 16px rgba(99,102,241,0.28)",
                }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span aria-hidden style={{ fontSize: 15 }}>👁</span>
                  Viewing as {userName || "this agent"}. Exactly what they see. Read-only.
                </span>
                <a
                  href="/api/view-as/stop"
                  style={{ color: "#fff", textDecoration: "underline", fontWeight: 700, whiteSpace: "nowrap" }}
                >
                  Exit view-as
                </a>
              </div>
            </div>
          )}
          {chainDeclineNotif && (
            <div style={{ padding: "16px 24px 0" }}>
              <ChainDeclineBanner address={chainDeclineNotif} />
            </div>
          )}
          {/* Every agent page fades in on mount + on client-side navigation
              via PageFadeIn (usePathname keys the reset). Same 280ms fade +
              8px translateY as the hub SectionReveal. Layout chrome (topbar,
              sidebar) stays static; only the page content region animates.
              Reduced-motion snaps to visible. 2026-08-10. */}
          <PageFadeIn>
            <FirstLookAccess enabled>{children}</FirstLookAccess>
          </PageFadeIn>
        </Shell>
        {/* Help / feedback pill. Shown to agency users (director / negotiator)
            and to EXTERNAL progression-business users (own sales-prog companies),
            who carry role=sales_progressor but belong to a non-TSP business
            (isBusinessMember). Stays hidden for TSP internal staff only. The
            onboarding-checklist dodge applies to agency users, not business
            members (they have the ProgressorWelcomeModal, not the checklist). */}
        {Shell !== FutureGlassShell && (!isInternalStaff || isBusinessMember) && (
          <FeedbackWidget professional checklistAware={!isInternalStaff} userId={session.user.id} />
        )}
        {progressorWelcome && (
          <ProgressorWelcomeModal
            businessName={progressorWelcome.businessName}
            userName={userName}
            initialPrefs={progressorWelcome.prefs}
            themeMode={themeMode}
          />
        )}
        {selfManagedWelcomePrefs && (
          <SelfManagedWelcomeModal
            agencyModeProfile={outsourcedIntakeEnabled() ? (agencyModeProfile ?? "self_progressed") : "self_progressed"}
            userName={userName}
            initialPrefs={selfManagedWelcomePrefs}
            themeMode={themeMode}
          />
        )}
        <AgentInstallPrompt key={session.user.id} id={session.user.id} />
        </WelcomeProvider>
        {/* Records staff PWA adoption (pwaInstalledAt / pwaLastOpenedAt on User),
            so we can see which team members actually run it as an app. */}
        <AgentPwaPing />
        {/* Real-user speed monitoring (perf audit Track 1, 2026-10-10).
            Collects Core Web Vitals per route from real sessions and sends
            them to Vercel's Speed Insights dashboard. Agent app only —
            portal and Command Centre are outside the audit's scope. No-ops
            entirely until Speed Insights is enabled on the Vercel project
            (see docs/active/ELLIS_MANUAL_TODO.md), and sends nothing in
            local dev. No cookies, no PII — route-level timings only. */}
        <SpeedInsights />
      </AgentToaster>
      </AiEnabledProvider>
      </GlassPicksProvider>
    </div>
  );
}
