"use client";

import { createContext, useContext, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { AppBackground } from "@/components/decor/AppBackground";
import { Handshake, CalendarCheck, CirclesFour, Layout, ListChecks, Chats, CheckSquare, Bell, EnvelopeSimple, Folder, LinkSimple } from "@phosphor-icons/react";
import { FutureGlassRail, RailBackdrop, useRailDrawer, type FgNavItem } from "@/components/layout/futureglass/FutureGlassRail";
import { FutureGlassTopBar, TopBarRefreshButton } from "@/components/layout/futureglass/FutureGlassTopBar";
import { ShellFeedbackIsland, ShellFeedbackProvider } from "@/components/layout/futureglass/shell-feedback";
import { ThemeSwitch } from "@/components/ui/ThemeSwitch";
import { applyAgreedTokens, type Theme } from "@/app/dev/components/align/standards";

const CanonicalThemeContext = createContext<Theme>("sunset");
export const useCanonicalTheme = () => useContext(CanonicalThemeContext);

// Compare mode: render the active view's content at desktop width alongside a
// read-only mobile (400px) copy, so a card can be checked at both widths at once.
// The mobile copy is aria-hidden + non-interactive; the desktop copy owns the
// anchor ids, so deep-link scroll still targets it.
const CanonicalCompareContext = createContext(false);

export function CanonicalContent({ children }: { children: ReactNode }) {
  const compare = useContext(CanonicalCompareContext);
  if (!compare) return <>{children}</>;
  const label = "text-[11px] font-semibold uppercase tracking-wide text-[var(--agent-text-muted)]";
  return (
    <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
      <div className="min-w-0 flex-1 space-y-4">
        <p className={label}>Desktop</p>
        <div className="space-y-6">{children}</div>
      </div>
      <div aria-hidden className="shrink-0 space-y-4" style={{ width: 400, pointerEvents: "none" }}>
        <p className={label}>Mobile · 400px</p>
        <div className="space-y-6">{children}</div>
      </div>
    </div>
  );
}

// Page-level accent preview. Each preset re-maps the whole coral ramp (+ the rgb
// triplets the rgba(var(--…-rgb)) usages read) so a card can be previewed in a
// different brand accent without touching the app. "Coral" = no override (the
// real brand default resolves through the account brand engine). Preview only —
// it approximates a configured brand accent; it does not change any stored brand.
const ACCENT_PRESETS = [
  { key: "coral", label: "Coral", swatch: "#FF6B4A", vars: null },
  {
    key: "blue", label: "Blue", swatch: "#3C82D6",
    vars: { base: "#3C82D6", deep: "#2F6CAE", ink: "#1E4E85", light: "#6FA8E6", pale: "#E8F1FB", darker: "#163A63", rgb: "47,108,174" },
  },
  {
    key: "green", label: "Green", swatch: "#19A866",
    vars: { base: "#19A866", deep: "#0F7A4F", ink: "#0A5637", light: "#5FC79A", pale: "#E6F6EE", darker: "#073D27", rgb: "15,122,79" },
  },
  {
    key: "violet", label: "Violet", swatch: "#7C5CFF",
    vars: { base: "#7C5CFF", deep: "#6D4AFF", ink: "#4A2ED0", light: "#A48EFF", pale: "#EFEBFF", darker: "#331F9E", rgb: "109,74,255" },
  },
] as const;
type AccentKey = (typeof ACCENT_PRESETS)[number]["key"];

function accentVars(key: AccentKey): Record<string, string> {
  const preset = ACCENT_PRESETS.find((p) => p.key === key);
  if (!preset || !preset.vars) return {};
  const v = preset.vars;
  return {
    "--agent-coral": v.base, "--coral": v.base, "--agent-coral-base": v.base,
    "--agent-coral-deep": v.deep, "--coral-deep": v.deep, "--coral-vivid": v.deep,
    "--agent-coral-ink": v.ink, "--coral-ink": v.ink,
    "--agent-coral-light": v.light, "--agent-coral-pale": v.pale, "--agent-coral-darker": v.darker,
    "--agent-coral-rgb": v.rgb, "--coral-rgb": v.rgb, "--agent-coral-base-rgb": v.rgb,
    "--agent-attention": v.deep,
  };
}

// Responsive-width preview — constrain the content column to a device width so
// cards can be checked at the breakpoints they actually ship at.
const WIDTH_PRESETS = [
  { key: "full", label: "Full", px: null },
  { key: "tablet", label: "Tablet", px: 820 },
  { key: "phone", label: "Phone", px: 400 },
] as const;
type WidthKey = (typeof WIDTH_PRESETS)[number]["key"];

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

export function CanonicalTheme({ children, view, initialTheme, initialAccent, initialWidth }: {
  children: ReactNode;
  view?: string;
  initialTheme?: "light" | "dark";
  initialAccent?: string;
  initialWidth?: string;
}) {
  const [theme, setTheme] = useState<Theme>("sunset");
  const { navOpen, setNavOpen, preview, railProps } = useRailDrawer();
  const [refreshing, setRefreshing] = useState(false);
  const [previewTheme, setPreviewTheme] = useState<"light" | "dark" | null>(initialTheme ?? null);
  const [accent, setAccent] = useState<AccentKey>((initialAccent as AccentKey) ?? "coral");
  const [width, setWidth] = useState<WidthKey>((initialWidth as WidthKey) ?? "full");
  const [compare, setCompare] = useState(false);
  const widthPx = WIDTH_PRESETS.find((w) => w.key === width)?.px ?? null;

  // Reflect the presentation knobs in the URL (shareable, survives reload) without
  // a server round-trip. `view` stays router-driven (it drives the server render).
  function syncUrl(next: { theme?: "light" | "dark" | null; accent?: AccentKey; width?: WidthKey }) {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (view && view !== "components") params.set("view", view); else params.delete("view");
    const t = next.theme !== undefined ? next.theme : previewTheme;
    const a = next.accent ?? accent;
    const w = next.width ?? width;
    if (t) params.set("theme", t); else params.delete("theme");
    if (a !== "coral") params.set("accent", a); else params.delete("accent");
    if (w !== "full") params.set("width", w); else params.delete("width");
    const qs = params.toString();
    window.history.replaceState(null, "", qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
  }

  function chooseAccent(next: AccentKey) { setAccent(next); syncUrl({ accent: next }); }
  function chooseWidth(next: WidthKey) { setWidth(next); syncUrl({ width: next }); }
  function chooseTheme(next: "light" | "dark") { setPreviewTheme(next); syncUrl({ theme: next }); }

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
    <div className="fgsh-root isolate agent-shell-root" data-theme="custom" data-appearance="futureglass" data-fg-rail={navOpen ? "expanded" : "collapsed"}>
      <AppBackground />
      <div className="fgsh-topbar-wrap">
        <FutureGlassTopBar crumbs={[{ label: "Canonical" }]} centerSlot={<ShellFeedbackIsland />}
          refreshControl={<TopBarRefreshButton refreshing={refreshing} onRefresh={previewRefresh} />}
          navOpen={navOpen} onOpenNav={() => setNavOpen(true)} />
      </div>
      <aside {...railProps} className="fgsh-rail" data-open={navOpen}>
        <FutureGlassRail main={galleryNav} secondary={[]} pathname="/dev/canonical" expanded={navOpen} preview={preview}
          onToggleExpanded={() => setNavOpen(!navOpen)} onNavigate={() => setNavOpen(false)}
          resolveContext={() => null}
          workspaceSlot={<a href="/dev/canonical" className="text-sm font-semibold">Sales Progressor</a>} />
      </aside>
      <RailBackdrop open={navOpen} onClose={() => setNavOpen(false)} />
      <main className="agent-main-content fgsh-main text-[var(--agent-text-primary)]" style={{ ...applyAgreedTokens(theme), ...accentVars(accent) } as CSSProperties}>
        <div
          className="mx-auto space-y-5 pb-20 transition-[max-width] duration-300 ease-out"
          style={{ maxWidth: compare ? "none" : widthPx ? `${widthPx}px` : "72rem" }}
        >
          <CanonicalCompareContext.Provider value={compare}>{children}</CanonicalCompareContext.Provider>
        </div>
        <div className="fixed right-4 bottom-4 z-50 flex flex-col items-end gap-2 rounded-2xl border px-3 py-2.5 shadow-lg"
          style={{ background: "var(--fgsh-solid)", borderColor: "var(--fgsh-border)" }}>
          <div className="flex items-center gap-1.5" role="group" aria-label="Preview accent">
            {ACCENT_PRESETS.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => chooseAccent(p.key)}
                aria-label={`${p.label} accent`}
                aria-pressed={accent === p.key}
                className="h-5 w-5 rounded-full border transition-transform hover:scale-110"
                style={{ background: p.swatch, borderColor: accent === p.key ? "var(--agent-text-primary)" : "var(--fgsh-border)", outline: accent === p.key ? "2px solid var(--agent-text-primary)" : "none", outlineOffset: "1px" }}
              />
            ))}
          </div>
          <div className="flex items-center gap-1 rounded-full p-0.5" role="group" aria-label="Preview width"
            style={{ background: "var(--agent-surface-elevated)" }}>
            {WIDTH_PRESETS.map((w) => (
              <button
                key={w.key}
                type="button"
                onClick={() => chooseWidth(w.key)}
                aria-pressed={width === w.key}
                className="rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors"
                style={width === w.key ? { background: "var(--agent-text-primary)", color: "var(--fgsh-solid)" } : { color: "var(--agent-text-secondary)" }}
              >
                {w.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setCompare((c) => !c)}
            aria-pressed={compare}
            className="w-full rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors"
            style={compare ? { background: "var(--agent-text-primary)", color: "var(--fgsh-solid)" } : { background: "var(--agent-surface-elevated)", color: "var(--agent-text-secondary)" }}
            title="Show the view at desktop and mobile width side by side"
          >
            Compare widths
          </button>
          <ThemeSwitch theme={theme === "dark" ? "dark" : "light"} onThemeChange={chooseTheme} />
        </div>
      </main>
    </div>
    </ShellFeedbackProvider>
    </CanonicalThemeContext.Provider>
  );
}
