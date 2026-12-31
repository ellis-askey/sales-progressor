"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type PointerEvent as ReactPointerEvent } from "react";
import { useRouter } from "next/navigation";
import { CaretDown, SlidersHorizontal } from "@phosphor-icons/react";
import { AppBackground } from "@/components/decor/AppBackground";
import { Handshake, CalendarCheck, CirclesFour, Layout, ListChecks, Chats, CheckSquare, Bell, EnvelopeSimple, Folder, LinkSimple, SignIn, Sparkle, Users, ChartBar } from "@phosphor-icons/react";
import { FutureGlassRail, RailBackdrop, useRailDrawer, type FgNavItem } from "@/components/layout/futureglass/FutureGlassRail";
import { FutureGlassTopBar, TopBarRefreshButton } from "@/components/layout/futureglass/FutureGlassTopBar";
import { ShellFeedbackIsland, ShellFeedbackProvider } from "@/components/layout/futureglass/shell-feedback";
import { ThemeSwitch } from "@/components/ui/ThemeSwitch";
import { applyAgreedTokens, type Theme } from "@/app/dev/components/align/standards";
import { DockRegistryContext, CanonicalEnvContext, VIEWER_ROLES, type DockControl, type DockRegistry, type ViewerRole } from "./dock-context";
import { PAGE_VIEWS } from "./views";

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

const pageIcons = {
  hub: Layout, appointments: CalendarCheck, "client-care": Users, reminders: ListChecks, enquiries: Chats,
  completions: CalendarCheck, clients: Handshake, todo: CheckSquare, updates: Bell,
  "automated-emails": EnvelopeSimple, files: Folder, chains: LinkSimple, analytics: ChartBar,
};
const standaloneViews = [
  { value: "auth", label: "Auth", Icon: SignIn },
  { value: "welcome", label: "Welcome", Icon: Sparkle },
  { value: "first-run", label: "First sale states", Icon: ListChecks },
  { value: "add-sale", label: "Add sale", Icon: Sparkle },
  { value: "first-looks", label: "First looks", Icon: Sparkle },
];
const galleryNav: FgNavItem[] = [
  { href: "/dev/canonical?view=components", label: "Canonical", Icon: CirclesFour },
  ...standaloneViews.map(({ value, label, Icon }) => ({ href: "/dev/canonical?view=" + value, label, Icon })),
  ...PAGE_VIEWS.map(({ value, label }) => ({
    href: "/dev/canonical?view=" + value, label: label + " cards", Icon: pageIcons[value],
  })),
];

// The page dropdown in the dock — lets you switch page without the left rail,
// which immersive mode hides. Mirrors the left-nav groups.
const PAGE_OPTIONS: { value: string; label: string }[] = [
  { value: "components", label: "Library" },
  { value: "foundations", label: "Foundations" },
  ...standaloneViews,
  ...PAGE_VIEWS.map((v) => ({ value: v.value as string, label: v.label })),
  { value: "overlays", label: "Overlays" },
  { value: "design-rules", label: "Design rules" },
  { value: "acceptance", label: "Acceptance" },
];

// Immersive mode hides the review chrome so the page reads like the real thing:
// the dock's own left nav, the per-section headers ("Hub cards") and the per-card
// titles. Targets the ids this file's layout owns, so no per-card edits are needed.
// Immersive strips the review chrome for pages that DON'T yet have a faithful real
// layout (those swap the whole view via PageImmersiveSwitch instead). Hides the
// dock's own left nav and the per-section / per-card titles.
const IMMERSIVE_CSS = `
[data-canon-immersive="true"] [data-canon-nav]{display:none !important}
[data-canon-immersive="true"] h2[id$="-card-previews"],
[data-canon-immersive="true"] h3[id$="-title"],
[data-canon-immersive="true"] h4[id$="-title"]{display:none !important}
`;

const DOCK_SELECT = "w-full min-w-0 truncate rounded-lg border px-2 py-1 text-[12px] font-medium";
const dockSelectStyle: CSSProperties = { borderColor: "var(--fgsh-border)", background: "var(--agent-surface-elevated)", color: "var(--agent-text-primary)" };

function DockRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid grid-cols-[54px_1fr] items-center gap-2">
      <span className="text-[11px] font-medium text-[var(--agent-text-muted)]">{label}</span>
      {children}
    </label>
  );
}

function DockToggle({ active, disabled, onClick, children }: { active: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className="flex-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors disabled:opacity-40"
      style={active ? { background: "var(--agent-text-primary)", color: "var(--fgsh-solid)" } : { background: "var(--agent-surface-elevated)", color: "var(--agent-text-secondary)" }}
    >
      {children}
    </button>
  );
}

export function CanonicalTheme({ children, view, initialTheme, initialAccent, initialWidth, initialRole, initialImmersive }: {
  children: ReactNode;
  view?: string;
  initialTheme?: "light" | "dark";
  initialAccent?: string;
  initialWidth?: string;
  initialRole?: string;
  initialImmersive?: boolean;
}) {
  const router = useRouter();
  const [theme, setTheme] = useState<Theme>("sunset");
  const { navOpen, setNavOpen, railProps } = useRailDrawer();
  const [refreshing, setRefreshing] = useState(false);
  const [previewTheme, setPreviewTheme] = useState<"light" | "dark" | null>(initialTheme ?? null);
  const [accent, setAccent] = useState<AccentKey>((initialAccent as AccentKey) ?? "coral");
  const [width, setWidth] = useState<WidthKey>((initialWidth as WidthKey) ?? "full");
  const [compare, setCompare] = useState(false);
  const [role, setRole] = useState<ViewerRole>((initialRole as ViewerRole) ?? "director");
  const [immersive, setImmersive] = useState(Boolean(initialImmersive));
  const [dockOpen, setDockOpen] = useState(view !== "appointments");
  const dockRef = useRef<HTMLDivElement>(null);
  const [dockPos, setDockPos] = useState<{ left: number; top: number } | null>(null);
  const widthPx = WIDTH_PRESETS.find((w) => w.key === width)?.px ?? null;
  const effectiveCompare = compare && !immersive;

  // Drag the dock by its header. Position is tracked once the user moves it;
  // until then it sits bottom-right. Resize is pure CSS (resize: both), which the
  // browser applies to the element's inline size and React never overwrites.
  function onDockDragStart(event: ReactPointerEvent) {
    if (!dockRef.current) return;
    event.preventDefault();
    const startX = event.clientX;
    const startY = event.clientY;
    const rect = dockRef.current.getBoundingClientRect();
    const move = (e: PointerEvent) => {
      const left = Math.max(4, Math.min(window.innerWidth - rect.width - 4, rect.left + (e.clientX - startX)));
      const top = Math.max(4, Math.min(window.innerHeight - 40, rect.top + (e.clientY - startY)));
      setDockPos({ left, top });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  // ── Per-card state registry ───────────────────────────────────────────────
  // StatePicker instances register here; the dock draws one dropdown each for the
  // current page. The map lives in a ref (so re-registration doesn't churn) with a
  // version counter to re-render the dock. `children` is a stable RSC element, so a
  // version bump re-renders only the dock, not the cards.
  const controlsRef = useRef(new Map<string, DockControl>());
  const orderRef = useRef(0);
  const [controlsVersion, setControlsVersion] = useState(0);
  const registry = useMemo<DockRegistry>(() => ({
    register: ({ id, label, options, value, onChange }) => {
      const prev = controlsRef.current.get(id);
      controlsRef.current.set(id, { id, label, options, value, onChange, order: prev?.order ?? orderRef.current++ });
      setControlsVersion((v) => v + 1);
    },
    unregister: (id) => { if (controlsRef.current.delete(id)) setControlsVersion((v) => v + 1); },
    setValue: (id, value) => {
      const c = controlsRef.current.get(id);
      if (c && c.value !== value) { controlsRef.current.set(id, { ...c, value }); setControlsVersion((v) => v + 1); }
    },
  }), []);
  const controls = useMemo(
    () => [...controlsRef.current.values()].sort((a, b) => a.order - b.order),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [controlsVersion],
  );
  const env = useMemo(() => ({ role, immersive }), [role, immersive]);

  // Reflect the presentation knobs in the URL (shareable, survives reload) without
  // a server round-trip. `view` stays router-driven (it drives the server render).
  function syncUrl(next: { theme?: "light" | "dark" | null; accent?: AccentKey; width?: WidthKey; role?: ViewerRole; immersive?: boolean }) {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (view && view !== "components") params.set("view", view); else params.delete("view");
    const t = next.theme !== undefined ? next.theme : previewTheme;
    const a = next.accent ?? accent;
    const w = next.width ?? width;
    const r = next.role ?? role;
    const im = next.immersive ?? immersive;
    if (t) params.set("theme", t); else params.delete("theme");
    if (a !== "coral") params.set("accent", a); else params.delete("accent");
    if (w !== "full") params.set("width", w); else params.delete("width");
    if (r !== "director") params.set("role", r); else params.delete("role");
    if (im) params.set("immersive", "1"); else params.delete("immersive");
    const qs = params.toString();
    window.history.replaceState(null, "", qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
  }

  function chooseAccent(next: AccentKey) { setAccent(next); syncUrl({ accent: next }); }
  function chooseWidth(next: WidthKey) { setWidth(next); syncUrl({ width: next }); }
  function chooseTheme(next: "light" | "dark") { setPreviewTheme(next); syncUrl({ theme: next }); }
  function chooseRole(next: ViewerRole) { setRole(next); syncUrl({ role: next }); }
  function toggleImmersive() { setImmersive((v) => { const n = !v; syncUrl({ immersive: n }); return n; }); }

  // Switch page from the dock (immersive hides the left rail), keeping the knobs.
  function goToView(next: string) {
    if (next === view || (next === "components" && !view)) return;
    const params = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
    params.delete("view");
    params.delete("discipline"); params.delete("source"); params.delete("report"); params.delete("inspect");
    if (next !== "components") params.set("view", next);
    const qs = params.toString();
    router.push(qs ? `/dev/canonical?${qs}` : "/dev/canonical");
  }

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
        <FutureGlassRail main={galleryNav} secondary={[]} pathname={PAGE_VIEWS.some(item => item.value === view) ? "/dev/canonical?view=" + view : "/dev/canonical?view=components"} expanded={navOpen}
          onToggleExpanded={() => setNavOpen(!navOpen)} onNavigate={() => setNavOpen(false)}
          resolveContext={() => null}
          workspaceSlot={<a href="/dev/canonical" className="text-sm font-semibold">Sales Progressor</a>} />
      </aside>
      <RailBackdrop open={navOpen} onClose={() => setNavOpen(false)} />
      <main
        className="agent-main-content fgsh-main text-[var(--agent-text-primary)]"
        data-canon-immersive={immersive ? "true" : "false"}
        style={{ ...applyAgreedTokens(theme), ...accentVars(accent) } as CSSProperties}
      >
        <style dangerouslySetInnerHTML={{ __html: IMMERSIVE_CSS }} />
        <div
          className="mx-auto space-y-5 pb-20 transition-[max-width] duration-300 ease-out"
          style={{ maxWidth: immersive ? "none" : effectiveCompare ? "none" : widthPx ? `${widthPx}px` : "72rem" }}
        >
          <DockRegistryContext.Provider value={registry}>
            <CanonicalEnvContext.Provider value={env}>
              <CanonicalCompareContext.Provider value={effectiveCompare}>{children}</CanonicalCompareContext.Provider>
            </CanonicalEnvContext.Provider>
          </DockRegistryContext.Provider>
        </div>

        {/* ── Control dock ───────────────────────────────────────────────── */}
        {dockOpen ? (
          <div
            ref={dockRef}
            className="fixed z-50 flex w-[268px] flex-col overflow-hidden rounded-2xl border shadow-xl"
            style={{
              background: "var(--fgsh-solid)", borderColor: "var(--fgsh-border)",
              ...(dockPos ? { left: dockPos.left, top: dockPos.top } : { right: 16, bottom: 16 }),
              resize: "both", minWidth: 220, minHeight: 200, maxWidth: 520, maxHeight: "88vh",
            }}
          >
            <div
              onPointerDown={onDockDragStart}
              className="flex cursor-grab items-center justify-between border-b px-3 py-2 active:cursor-grabbing"
              style={{ borderColor: "var(--fgsh-border)", touchAction: "none", userSelect: "none" }}
            >
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--agent-text-primary)]">
                <SlidersHorizontal size={14} weight="bold" /> Controls
              </span>
              <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={() => setDockOpen(false)} aria-label="Collapse controls"
                className="rounded-md p-1 text-[var(--agent-text-muted)] transition-colors hover:text-[var(--agent-text-primary)]">
                <CaretDown size={14} weight="bold" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto px-3 py-3">
              <DockRow label="Page">
                <select value={view ?? "components"} onChange={(e) => goToView(e.target.value)} className={DOCK_SELECT} style={dockSelectStyle}>
                  {PAGE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </DockRow>
              <DockRow label="Viewer">
                <select value={role} onChange={(e) => chooseRole(e.target.value as ViewerRole)} className={DOCK_SELECT} style={dockSelectStyle}>
                  {VIEWER_ROLES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
                </select>
              </DockRow>
              {!immersive && (
                <DockRow label="Width">
                  <div className="flex items-center gap-1 rounded-full p-0.5" role="group" aria-label="Preview width" style={{ background: "var(--agent-surface-elevated)" }}>
                    {WIDTH_PRESETS.map((w) => (
                      <button key={w.key} type="button" onClick={() => chooseWidth(w.key)} aria-pressed={width === w.key}
                        className="flex-1 rounded-full px-2 py-1 text-[11px] font-medium transition-colors"
                        style={width === w.key ? { background: "var(--agent-text-primary)", color: "var(--fgsh-solid)" } : { color: "var(--agent-text-secondary)" }}>
                        {w.label}
                      </button>
                    ))}
                  </div>
                </DockRow>
              )}

              <div className="flex gap-1.5">
                <DockToggle active={immersive} onClick={toggleImmersive}>Immersive</DockToggle>
                <DockToggle active={effectiveCompare} disabled={immersive} onClick={() => setCompare((c) => !c)}>Compare</DockToggle>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5" role="group" aria-label="Preview accent">
                  {ACCENT_PRESETS.map((p) => (
                    <button key={p.key} type="button" onClick={() => chooseAccent(p.key)} aria-label={`${p.label} accent`} aria-pressed={accent === p.key}
                      className="h-5 w-5 rounded-full border transition-transform hover:scale-110"
                      style={{ background: p.swatch, borderColor: accent === p.key ? "var(--agent-text-primary)" : "var(--fgsh-border)", outline: accent === p.key ? "2px solid var(--agent-text-primary)" : "none", outlineOffset: "1px" }} />
                  ))}
                </div>
                <ThemeSwitch theme={theme === "dark" ? "dark" : "light"} onThemeChange={chooseTheme} />
              </div>

              <div className="border-t pt-2.5" style={{ borderColor: "var(--fgsh-border)" }}>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--agent-text-muted)]">This page’s states</span>
                  {controls.length > 0 && (
                    <button type="button" onClick={() => controls.forEach((c) => c.onChange(c.options[0]))}
                      className="text-[10px] font-medium text-[var(--agent-text-secondary)] underline-offset-2 hover:underline">Reset</button>
                  )}
                </div>
                {controls.length === 0 ? (
                  <p className="text-[11px] text-[var(--agent-text-muted)]">No adjustable states on this page.</p>
                ) : (
                  <div className="space-y-1.5">
                    {controls.map((c) => (
                      <label key={c.id} className="grid grid-cols-[1fr_120px] items-center gap-2">
                        <span className="truncate text-[11px] text-[var(--agent-text-secondary)]" title={c.label}>{c.label}</span>
                        <select value={c.value} onChange={(e) => c.onChange(e.target.value)} aria-label={c.label} className={DOCK_SELECT} style={dockSelectStyle}>
                          {c.options.map((o) => <option key={o} value={o}>{o}</option>)}
                        </select>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setDockOpen(true)} aria-label="Open controls"
            className="fixed right-4 bottom-4 z-50 flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-semibold shadow-lg"
            style={{ background: "var(--fgsh-solid)", borderColor: "var(--fgsh-border)", color: "var(--agent-text-primary)" }}>
            <SlidersHorizontal size={14} weight="bold" /> Controls
          </button>
        )}
      </main>
    </div>
    </ShellFeedbackProvider>
    </CanonicalThemeContext.Provider>
  );
}
