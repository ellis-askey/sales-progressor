"use client";

import { createContext, useContext, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { AppBackground } from "@/components/decor/AppBackground";
import { Handshake, CalendarCheck, CirclesFour, Layout, ListChecks, Chats, CheckSquare, Bell, EnvelopeSimple, Folder, LinkSimple } from "@phosphor-icons/react";
import { FutureGlassRail, type FgNavItem } from "@/components/layout/futureglass/FutureGlassRail";
import { FutureGlassTopBar, TopBarRefreshButton } from "@/components/layout/futureglass/FutureGlassTopBar";
import { ShellFeedbackIsland, ShellFeedbackProvider } from "@/components/layout/futureglass/shell-feedback";
import { ThemeSwitch } from "@/components/ui/ThemeSwitch";
import { applyAgreedTokens, type Theme } from "@/app/dev/components/align/standards";

const CanonicalThemeContext = createContext<Theme>("sunset");
export const useCanonicalTheme = () => useContext(CanonicalThemeContext);

const galleryNav: FgNavItem[] = [
  { href: "/dev/canonical", label: "Canonical", Icon: CirclesFour },
  { href: "/dev/canonical#hub-card-previews", label: "Hub cards", Icon: Layout },
  { href: "/dev/canonical#reminders-card-previews", label: "Reminders cards", Icon: ListChecks },
  { href: "/dev/canonical#enquiries-card-previews", label: "Enquiries cards", Icon: Chats },
  { href: "/dev/canonical#completions-card-previews", label: "Completions cards", Icon: CalendarCheck },
  { href: "/dev/canonical#clients-card-previews", label: "Clients cards", Icon: Handshake },
  { href: "/dev/canonical#todo-card-previews", label: "To-Do cards", Icon: CheckSquare },
  { href: "/dev/canonical#updates-card-previews", label: "Updates cards", Icon: Bell },
  { href: "/dev/canonical#automation-card-previews", label: "Automated emails cards", Icon: EnvelopeSimple },
  { href: "/dev/canonical#files-card-previews", label: "All / My Files cards", Icon: Folder },
  { href: "/dev/canonical#chains-card-previews", label: "Chains cards", Icon: LinkSimple },
  { href: "/dev/canonical#analytics-card-previews", label: "Analytics cards", Icon: LinkSimple },
];

export function CanonicalTheme({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>("sunset");
  const [expanded, setExpanded] = useState(true);
  const [navOpen, setNavOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [previewTheme, setPreviewTheme] = useState<"light" | "dark" | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    const read = () => setTheme(root.dataset.theme === "dark" || root.dataset.night === "true" ? "dark" : "sunset");
    const observer = new MutationObserver(read);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme", "data-night"] });
    read();
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!previewTheme) return;
    const root = document.documentElement;
    const previousTheme = root.getAttribute("data-theme");
    const previousNight = root.getAttribute("data-night");
    root.dataset.theme = previewTheme;
    root.dataset.night = String(previewTheme === "dark");
    return () => {
      if (root.dataset.theme === previewTheme) {
        if (previousTheme === null) delete root.dataset.theme;
        else root.dataset.theme = previousTheme;
      }
      if (root.dataset.night === String(previewTheme === "dark")) {
        if (previousNight === null) delete root.dataset.night;
        else root.dataset.night = previousNight;
      }
    };
  }, [previewTheme]);

  function previewRefresh() {
    setRefreshing(true);
    window.setTimeout(() => setRefreshing(false), 450);
  }

  return (
    <CanonicalThemeContext.Provider value={theme}>
    <ShellFeedbackProvider>
    <div className="fgsh-root isolate agent-shell-root" data-theme="custom" data-appearance="futureglass" data-fg-rail={expanded ? "expanded" : "collapsed"}>
      <AppBackground />
      <div className="fgsh-topbar-wrap">
        <FutureGlassTopBar crumbs={[{ label: "Canonical" }]} centerSlot={<ShellFeedbackIsland />}
          refreshControl={<TopBarRefreshButton refreshing={refreshing} onRefresh={previewRefresh} />}
          navOpen={navOpen} onOpenNav={() => setNavOpen(true)} />
      </div>
      <aside className="fgsh-rail" data-open={navOpen}>
        <FutureGlassRail main={galleryNav} secondary={[]} pathname="/dev/canonical" expanded={expanded}
          onToggleExpanded={() => setExpanded((value) => !value)} onNavigate={() => setNavOpen(false)}
          resolveContext={() => null}
          workspaceSlot={<a href="/dev/canonical" className="text-sm font-semibold">Sales Progressor</a>} />
      </aside>
      {navOpen && <button type="button" className="fgsh-scrim" aria-label="Close navigation" onClick={() => setNavOpen(false)} />}
      <main className="agent-main-content fgsh-main text-[var(--agent-text-primary)]" style={applyAgreedTokens(theme) as CSSProperties}>
        <div className="mx-auto max-w-6xl space-y-5 pb-20">{children}</div>
        <div className="fixed right-4 bottom-4 z-50 rounded-full border px-2 py-1 shadow-md"
          style={{ background: "var(--fgsh-solid)", borderColor: "var(--fgsh-border)" }}>
          <ThemeSwitch theme={theme === "dark" ? "dark" : "light"} onThemeChange={setPreviewTheme} />
        </div>
      </main>
    </div>
    </ShellFeedbackProvider>
    </CanonicalThemeContext.Provider>
  );
}
