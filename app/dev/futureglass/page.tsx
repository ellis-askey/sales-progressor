"use client";

// /dev/futureglass — a throwaway showroom for the "Liquid Glass" UI kit
// (liquidglass.onemorethink.dev), vendored VERBATIM into ./liquid-glass per the
// kit's one rule ("copy the files verbatim"). Every one of the 19 components the
// docs page shows is mounted here, live, in the way the docs demo each — plus a
// 20th cell for this page's own Tile container (Tile.tsx).
//
// This is a /dev prototype (Law 22): throwaway, logged for deletion. It is the
// ONLY place this kit lives; it is distinct from the repo's own components/liquid/.
// Delete trigger: once we decide whether to adopt the kit (or not), remove this
// folder and the two @ui-sdk/* deps.
//
// Light/dark follows OUR app theme: AppBackground + [data-theme] + --agent-* tokens
// (the same mechanism the agent app uses), toggled on <html> below.

import { useEffect, useState } from "react";
import "@/app/agent/styles/themes.css";
import "@/app/agent/styles/agent-system.css";
import "./futureglass.css";
import "./nav/nav.css";
import "./topbar/topbar.css";
import "./typography/type.css";
import "./composition/comp.css";
import "./colour/colour.css";
import "./studio/studio.css";
import { AppBackground } from "@/components/decor/AppBackground";
import { Tile } from "./Tile";
import { NavShowcase } from "./nav/NavShowcase";
import { TopBarShowcase } from "./topbar/TopBarShowcase";
import { TypeLab } from "./typography/TypeLab";
import { CompLab } from "./composition/CompLab";
import { ColourLab } from "./colour/ColourLab";
import { StudioLab } from "./studio/StudioLab";

// The 7 the kit re-exports from its index, + the shared GlassStyles injector.
import {
  GlassButton,
  GlassActionButton,
  GlassTabs,
  GlassBadge,
  GlassSlideToConfirm,
  GlassCard,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupSeparator,
  GlassStyles,
} from "./liquid-glass";
// The rest live in their own files (the index doesn't re-export them).
import { GlassSelect } from "./liquid-glass/glass-select";
import {
  GlassDropdownMenu,
  GlassDropdownMenuTrigger,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuSeparator,
} from "./liquid-glass/glass-dropdown-menu";
import {
  GlassPopover,
  GlassPopoverTrigger,
  GlassPopoverContent,
  GlassPopoverTitle,
  GlassPopoverClose,
} from "./liquid-glass/glass-popover";
import {
  GlassMenu,
  GlassMenuTrigger,
  GlassMenuContent,
  GlassMenuItem,
  GlassMenuCheckboxItem,
  GlassMenuSeparator,
  GlassMenuSub,
  GlassMenuSubTrigger,
  GlassMenuSubContent,
} from "./liquid-glass/glass-menu";
import { GlassSearch } from "./liquid-glass/glass-search";
import {
  GlassDialog,
  GlassDialogTrigger,
  GlassDialogContent,
  GlassDialogTitle,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogClose,
} from "./liquid-glass/glass-dialog";
import {
  GlassAccordion,
  GlassAccordionList,
  GlassAccordionItem,
  GlassAccordionTrigger,
  GlassAccordionContent,
  GlassAccordionPrevious,
  GlassAccordionNext,
  GlassAccordionClose,
} from "./liquid-glass/glass-accordion";
import { GlassToaster, toast } from "./liquid-glass/glass-toast";
import { sweepPage, sweepFrom } from "./liquid-glass/glass-sweep";
import { RangeSlider } from "./liquid-glass/controls/RangeSlider";
import { Switch } from "./liquid-glass/controls/Switch";
import { Checkbox } from "./liquid-glass/controls/Checkbox";

// ---- tiny inline icons (the kit takes any ReactNode as an icon) -------------
const Arrow = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12h14" /><path d="m12 5 7 7-7 7" />
  </svg>
);
const Back = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M19 12H5" /><path d="m12 19-7-7 7-7" />
  </svg>
);
const Dots = () => (
  <svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>
);
const Grid = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" />
  </svg>
);
const Folder = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 20a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2Z" />
  </svg>
);
const Person = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" />
  </svg>
);
const Sun = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
);
const Moon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
  </svg>
);

// agent-token helpers for this page's own (non-glass) scaffolding text
const MUTED = { color: "var(--agent-text-muted)" } as const;
const SECONDARY = { color: "var(--agent-text-secondary)" } as const;

// ---------------------------------------------------------------------------
export default function FutureGlassPage() {
  // Our light/dark, driven onto <html data-theme> like the agent app.
  const [theme, setTheme] = useState<"light" | "dark">("light");
  useEffect(() => {
    const html = document.documentElement;
    const prev = html.getAttribute("data-theme");
    html.setAttribute("data-theme", theme);
    return () => {
      if (prev) html.setAttribute("data-theme", prev);
      else html.removeAttribute("data-theme");
    };
  }, [theme]);

  // Tabs
  const [range, setRange] = useState<"day" | "week" | "month" | "year">("week");
  // Controls
  const [brightness, setBrightness] = useState(40);
  const [notifications, setNotifications] = useState(true);
  const [remember, setRemember] = useState(true);
  const [circle, setCircle] = useState(false);
  // Menu checkbox
  const [pinned, setPinned] = useState(true);
  // Select
  const [speed, setSpeed] = useState<string | null>(null);
  // Sweep demo
  const [turned, setTurned] = useState(0);

  // The WebGL controls (slider/switch/checkbox) take a real hex, not a CSS var,
  // so resolve --fg-accent (set by the layout from your brand colour) on mount.
  const [accentHex, setAccentHex] = useState("#FF6B4A");
  useEffect(() => {
    const v = getComputedStyle(document.documentElement).getPropertyValue("--fg-accent").trim();
    if (v) setAccentHex(v);
  }, []);

  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  return (
    <>
      {/* The kit's stylesheet (first-paint + no-WebGL2 fallback look) and the toast region. */}
      <GlassStyles />
      <GlassToaster title="Notifications" />

      {/* data-night under a dark <html> unlocks the app's REAL dark token set
          (globals.css `:root[data-theme="dark"] [data-night]`) — proper dark
          surfaces/text/borders, not a translucent-white wash. Same trick the
          agent app's portaled overlays use to escape the shell scope. */}
      <main
        data-theme={theme}
        {...(theme === "dark" ? { "data-night": "" } : {})}
        className="fg-root relative min-h-screen"
        style={{ color: "var(--agent-text-primary)" }}
      >
        {/* Our real app background — iridescent in light, deep in dark — so the glass has
            something of ours to bend, and the page follows the toggle below. */}
        <AppBackground />

        <div className="relative mx-auto max-w-[1200px] px-6 py-16">
          <header className="mb-12 flex items-start justify-between gap-6">
            <div>
              <p className="text-[13px] font-semibold uppercase tracking-[0.14em] text-[var(--fg-accent)]">/dev · futureglass</p>
              <h1 className="mt-2 text-4xl font-bold tracking-tight">Liquid Glass</h1>
              <p className="mt-3 max-w-2xl text-[15px] leading-relaxed" style={SECONDARY}>
                Every component from liquidglass.onemorethink.dev, vendored verbatim and mounted live. One WebGL2 engine draws
                every glass surface. Point, press, drag and open them. Without WebGL2 each keeps a plain frosted CSS look.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
              aria-label="Toggle light and dark"
              className="fg-surface inline-flex shrink-0 items-center gap-2 rounded-full px-3.5 py-2 text-[13px] font-semibold [&_svg]:size-4"
              style={{ color: "var(--agent-text-primary)" }}
            >
              {theme === "dark" ? <Sun /> : <Moon />}
              {theme === "dark" ? "Light" : "Dark"}
            </button>
          </header>

          {/* Entry point to the combined application preview — the culmination of every lab. */}
          <a
            href="/dev/futureglass/preview"
            className="fg-surface-hero group mb-12 block overflow-hidden rounded-[24px]"
            style={{ color: "var(--agent-text-primary)", textDecoration: "none" }}
          >
            <div className="relative flex flex-col gap-5 p-8 sm:flex-row sm:items-center sm:justify-between">
              <div className="max-w-2xl">
                <p className="text-[13px] font-semibold tracking-tight" style={{ color: "var(--fg-accent)" }}>The combined experience</p>
                <h2 className="mt-2 text-[28px] font-bold leading-tight tracking-tight">Experience the next generation of TSP</h2>
                <p className="mt-3 text-[15px] leading-relaxed" style={SECONDARY}>
                  The whole design system assembled as one working application — the real navigation, contextual top bar, Hub,
                  property file, chains and Add a sale, on a connected simulated agency. Isolated and safe: nothing sends an email
                  or touches a live sale.
                </p>
              </div>
              <span
                className="inline-flex shrink-0 items-center gap-2 rounded-full px-5 py-3 text-[14px] font-semibold transition-transform group-hover:translate-x-0.5"
                style={{ background: "var(--fg-accent)", color: "#fff" }}
              >
                Open preview <Arrow />
              </span>
            </div>
          </a>

          {/* Formal approval workspace — the definitive design system for review (account-gated). */}
          <a
            href="/dev/futureglass/approve"
            className="fg-surface group mb-12 block overflow-hidden rounded-[20px]"
            style={{ color: "var(--agent-text-primary)", textDecoration: "none" }}
          >
            <div className="relative flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="max-w-2xl">
                <p className="text-[13px] font-semibold tracking-tight" style={{ color: "var(--fg-accent)" }}>Establish the system</p>
                <h2 className="mt-1.5 text-[22px] font-bold leading-tight tracking-tight">Approve the Future Glass design system</h2>
                <p className="mt-2 text-[14px] leading-relaxed" style={SECONDARY}>
                  Every component family and composition pattern as the real proposed component, with its design contract. Approve,
                  request refinement or defer; decisions are saved against a versioned manifest. Restricted to your account.
                </p>
              </div>
              <span
                className="inline-flex shrink-0 items-center gap-2 rounded-full px-5 py-2.5 text-[13px] font-semibold transition-transform group-hover:translate-x-0.5"
                style={{ border: "1px solid var(--fg-accent)", color: "var(--fg-accent)" }}
              >
                Open approval <Arrow />
              </span>
            </div>
          </a>

          {/* Contextual top bar prototype — at the very top, above the component demos. */}
          <TopBarShowcase />

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {/* 01 — Button */}
            <Tile n={1} name="Button" verb="press" blurb="Swells under the pointer, bends the page behind it.">
              <div className="flex flex-col items-center gap-4">
                <GlassButton material="tinted" className="bg-[var(--fg-accent)] text-white" icon={<Arrow />}>
                  Deploy to production
                </GlassButton>
                <GlassButton icon={<Arrow />}>Get started</GlassButton>
              </div>
            </Tile>

            {/* 02 — Action Button */}
            <Tile n={2} name="Action Button" verb="merge" blurb="The arrow is a droplet: press it and it melts in for good.">
              <GlassActionButton
                material="tinted"
                className="bg-[var(--fg-accent)] text-white"
                pendingLabel="Deploying"
                successLabel="Deployed"
                resetAfter={1600}
                onAction={() => sleep(1400)}
              >
                Deploy
              </GlassActionButton>
            </Tile>

            {/* 03 — Tabs */}
            <Tile n={3} name="Tabs" verb="travel" blurb="The selection travels as a lens that magnifies what it passes.">
              <div className="flex flex-col items-center gap-4">
                <div className="text-center">
                  <div className="text-4xl font-bold tracking-tight">52.1 km</div>
                  <div className="text-[13px]" style={MUTED}>Distance this {range}</div>
                </div>
                <GlassTabs
                  aria-label="Range"
                  value={range}
                  onValueChange={setRange}
                  options={[
                    { value: "day", label: "Day" },
                    { value: "week", label: "Week" },
                    { value: "month", label: "Month" },
                    { value: "year", label: "Year" },
                  ]}
                />
              </div>
            </Tile>

            {/* 04 — Badge */}
            <Tile n={4} name="Badge" verb="flow" blurb="Text flows through the glass; the rim bends each letter.">
              <div className="relative">
                <div className="h-36 w-56 rounded-[22px] bg-gradient-to-br from-[#ff8a3d] to-[#ff4e7e] p-5 text-white shadow-lg">
                  <div className="text-lg font-semibold">Aralık</div>
                  <p className="mt-1 text-[13px] leading-snug text-white/85">Sliders, switches and checkboxes, now in liquid glass.</p>
                </div>
                <GlassBadge className="absolute -right-2 -top-2 bg-[var(--fg-accent)] text-white">New</GlassBadge>
              </div>
            </Tile>

            {/* 05 — Slide to Confirm */}
            <Tile n={5} name="Slide to Confirm" verb="drag" blurb="Drag the glass thumb to the end to confirm.">
              <div className="flex w-full max-w-[260px] flex-col items-center gap-4">
                <div className="text-center">
                  <div className="flex items-center justify-center gap-1.5 text-[13px]" style={MUTED}>
                    Time to wake up
                  </div>
                  <div className="text-5xl font-bold tracking-tight tabular-nums">17:19</div>
                </div>
                <GlassButton material="tinted" className="w-full justify-center bg-[#ff9500] text-white">
                  Snooze
                </GlassButton>
                <GlassSlideToConfirm
                  fillClassName="bg-[var(--fg-accent)] text-white"
                  pendingLabel="Stopping"
                  successLabel="Stopped"
                  resetAfter={1800}
                  onConfirm={() => sleep(900)}
                >
                  Slide to stop
                </GlassSlideToConfirm>
              </div>
            </Tile>

            {/* 06 — Card */}
            <Tile n={6} name="Card" verb="hold" blurb="Holds your content; its rim bends what slides behind.">
              <GlassCard className="w-56 p-5">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-[13px] font-medium" style={SECONDARY}>Istanbul</div>
                    <div className="mt-1 text-5xl font-semibold tracking-tight">16°</div>
                  </div>
                  <svg viewBox="0 0 24 24" className="size-9" style={MUTED} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17.5 19a4.5 4.5 0 0 0 0-9 6 6 0 0 0-11.3-2A4.5 4.5 0 0 0 6.5 19Z" />
                  </svg>
                </div>
                <div className="mt-3 text-[13px]" style={SECONDARY}>Cloudy · H:19° L:13°</div>
              </GlassCard>
            </Tile>

            {/* 07 — Slider */}
            <Tile n={7} name="Slider" verb="slide" blurb="The thumb opens into a wide lens that bends and stretches the track.">
              <div className="w-full max-w-[260px]">
                <RangeSlider value={brightness} onChange={setBrightness} label="Brightness" showValue min={0} max={100} color={accentHex} />
              </div>
            </Tile>

            {/* 08 — Switch */}
            <Tile n={8} name="Switch" verb="flip" blurb="The knob swells into clear glass as it crosses, then settles white.">
              <Switch checked={notifications} onChange={setNotifications} label="Notifications" description="Banners and sounds" color={accentHex} />
            </Tile>

            {/* 09 — Checkbox */}
            <Tile n={9} name="Checkbox" verb="tick" blurb="The mark draws itself beneath a clear cap that swells when pressed.">
              <div className="flex flex-col gap-4">
                <Checkbox checked={remember} onChange={setRemember} label="Remember this device" color={accentHex} />
                <Checkbox checked={circle} onChange={setCircle} shape="circle" label="Subscribe to updates" color={accentHex} />
              </div>
            </Tile>

            {/* 10 — Select */}
            <Tile n={10} name="Select" verb="stretch" blurb="The list and its button are one liquid: a neck stretches, thins and snaps.">
              <GlassSelect
                label="Delivery"
                placeholder="Choose a speed"
                value={speed}
                onValueChange={setSpeed}
                options={[
                  { value: "standard", label: "Standard · 3–5 days" },
                  { value: "express", label: "Express · next day" },
                  { value: "priority", label: "Priority · today" },
                  { value: "pickup", label: "Collect in store" },
                ]}
              />
            </Tile>

            {/* 11 — Button Group */}
            <Tile n={11} name="Button Group" verb="share" blurb="Several buttons, one body of glass.">
              <GlassButtonGroup aria-label="Message">
                <GlassButtonGroupItem reveal="Back">
                  <Back />
                </GlassButtonGroupItem>
                <GlassButtonGroupSeparator />
                <GlassButtonGroupItem>Archive</GlassButtonGroupItem>
                <GlassButtonGroupItem>Report</GlassButtonGroupItem>
                <GlassButtonGroupSeparator />
                <GlassButtonGroupItem aria-label="More">
                  <Dots />
                </GlassButtonGroupItem>
              </GlassButtonGroup>
            </Tile>

            {/* 12 — Dropdown Menu */}
            <Tile n={12} name="Dropdown Menu" verb="open" blurb="Actions pour out of the control that opens them.">
              <GlassDropdownMenu>
                <GlassDropdownMenuTrigger>Options</GlassDropdownMenuTrigger>
                <GlassDropdownMenuContent>
                  <GlassDropdownMenuItem onSelect={() => toast("Renamed")}>Rename</GlassDropdownMenuItem>
                  <GlassDropdownMenuItem onSelect={() => toast("Duplicated")}>Duplicate</GlassDropdownMenuItem>
                  <GlassDropdownMenuSeparator />
                  <GlassDropdownMenuItem destructive onSelect={() => toast("Removed")}>
                    Delete
                  </GlassDropdownMenuItem>
                </GlassDropdownMenuContent>
              </GlassDropdownMenu>
            </Tile>

            {/* 13 — Popover */}
            <Tile n={13} name="Popover" verb="unfold" blurb="The button unfolds into a small surface, right where it is.">
              <GlassPopover>
                <GlassPopoverTrigger>Remind me</GlassPopoverTrigger>
                <GlassPopoverContent>
                  <GlassPopoverTitle>Remind me</GlassPopoverTitle>
                  <GlassPopoverClose onClick={() => toast("Reminder set for an hour")}>In an hour</GlassPopoverClose>
                  <GlassPopoverClose onClick={() => toast("Reminder set for tomorrow")}>Tomorrow morning</GlassPopoverClose>
                  <GlassPopoverClose onClick={() => toast("Reminder set for next week")}>Next week</GlassPopoverClose>
                </GlassPopoverContent>
              </GlassPopover>
            </Tile>

            {/* 14 — Menu */}
            <Tile n={14} name="Menu" verb="grow" blurb="The button's glass grows into a full menu, on whichever side it lies.">
              <GlassMenu>
                <GlassMenuTrigger>Actions</GlassMenuTrigger>
                <GlassMenuContent align="center">
                  <GlassMenuItem onSelect={() => toast("Saved to library")}>Save to library</GlassMenuItem>
                  <GlassMenuCheckboxItem value="pinned" checked={pinned} onCheckedChange={setPinned}>
                    Pinned
                  </GlassMenuCheckboxItem>
                  <GlassMenuSeparator />
                  <GlassMenuSub>
                    <GlassMenuSubTrigger>Move to</GlassMenuSubTrigger>
                    <GlassMenuSubContent>
                      <GlassMenuItem onSelect={() => toast("Moved to Archive")}>Archive</GlassMenuItem>
                      <GlassMenuItem onSelect={() => toast("Moved to Projects")}>Projects</GlassMenuItem>
                    </GlassMenuSubContent>
                  </GlassMenuSub>
                  <GlassMenuSeparator />
                  <GlassMenuItem destructive onSelect={() => toast("Deleted")}>
                    Delete
                  </GlassMenuItem>
                </GlassMenuContent>
              </GlassMenu>
            </Tile>

            {/* 15 — Search */}
            <Tile n={15} name="Search" verb="find" blurb="One field, several layers: they bud off as droplets, and answer together when you type.">
              <GlassSearch
                label="Search"
                placeholder="Search"
                onAction={(item, layer) => toast(`Opened ${layer.label}: ${String(item.label)}`)}
                layers={[
                  {
                    value: "apps",
                    label: "Apps",
                    icon: <Grid />,
                    items: [
                      { value: "notes", label: "Notes" },
                      { value: "calendar", label: "Calendar" },
                      { value: "mail", label: "Mail" },
                    ],
                  },
                  {
                    value: "files",
                    label: "Files",
                    icon: <Folder />,
                    items: [
                      { value: "budget", label: "Budget.xlsx" },
                      { value: "deck", label: "Pitch deck" },
                    ],
                  },
                  {
                    value: "people",
                    label: "People",
                    icon: <Person />,
                    items: [
                      { value: "ada", label: "Ada Lovelace" },
                      { value: "alan", label: "Alan Turing" },
                    ],
                  },
                ]}
              />
            </Tile>

            {/* 16 — Dialog */}
            <Tile n={16} name="Dialog" verb="rise" blurb="A pane of glass rises over the whole page, which dims and waits behind it.">
              <GlassDialog>
                <GlassDialogTrigger>Rename board</GlassDialogTrigger>
                <GlassDialogContent>
                  <GlassDialogTitle>Rename board</GlassDialogTitle>
                  <GlassDialogDescription>Everyone on the team will see the new name.</GlassDialogDescription>
                  <input
                    defaultValue="Q4 Roadmap"
                    className="mt-4 h-11 w-full rounded-xl border border-black/10 bg-white/70 px-4 text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-[#3291FF] dark:border-white/15 dark:bg-white/10"
                  />
                  <GlassDialogFooter>
                    <GlassDialogClose>Cancel</GlassDialogClose>
                    <GlassDialogClose variant="solid" onClick={() => toast.success("Board renamed")}>
                      Save
                    </GlassDialogClose>
                  </GlassDialogFooter>
                </GlassDialogContent>
              </GlassDialog>
            </Tile>

            {/* 17 — Accordion */}
            <Tile n={17} name="Accordion" verb="expand" blurb="A glass pill expands into a card while the others make room." className="min-h-[300px]">
              <GlassAccordion>
                <GlassAccordionPrevious />
                <GlassAccordionNext />
                <GlassAccordionList>
                  <GlassAccordionItem value="shahada">
                    <GlassAccordionTrigger>Shahada</GlassAccordionTrigger>
                    <GlassAccordionContent>The declaration of faith.</GlassAccordionContent>
                  </GlassAccordionItem>
                  <GlassAccordionItem value="salah">
                    <GlassAccordionTrigger>Salah</GlassAccordionTrigger>
                    <GlassAccordionContent>Five prayers a day, facing the Kaaba.</GlassAccordionContent>
                  </GlassAccordionItem>
                  <GlassAccordionItem value="zakat">
                    <GlassAccordionTrigger>Zakat</GlassAccordionTrigger>
                    <GlassAccordionContent>Giving a share of your wealth.</GlassAccordionContent>
                  </GlassAccordionItem>
                  <GlassAccordionItem value="sawm">
                    <GlassAccordionTrigger>Sawm</GlassAccordionTrigger>
                    <GlassAccordionContent>Fasting through the month of Ramadan.</GlassAccordionContent>
                  </GlassAccordionItem>
                </GlassAccordionList>
                <GlassAccordionClose />
              </GlassAccordion>
            </Tile>

            {/* 18 — Toast */}
            <Tile n={18} name="Toast" verb="arrive" blurb="The page leans in towards one place, and a toast comes up out of it.">
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <GlassButton size="sm" onClick={() => toast("Event created")}>
                  Default
                </GlassButton>
                <GlassButton size="sm" onClick={() => toast.success("Changes saved", { description: "Friday at 10:00" })}>
                  Success
                </GlassButton>
                <GlassButton
                  size="sm"
                  onClick={() => toast("Message archived", { action: { label: "Undo", onAction: () => toast("Restored") } })}
                >
                  Action
                </GlassButton>
                <GlassButton
                  size="sm"
                  onClick={() => toast.promise(sleep(1500), { loading: "Saving…", success: "Saved", error: "Could not save" })}
                >
                  Promise
                </GlassButton>
              </div>
            </Tile>

            {/* 19 — Sweep */}
            <Tile n={19} name="Sweep" verb="turn" blurb="A wave of colour crosses the screen, and the next page is there behind it.">
              <div className="flex flex-col items-center gap-3">
                <GlassButton
                  material="tinted"
                  className="bg-[var(--fg-accent)] text-white"
                  icon={<Arrow />}
                  onClick={(e) =>
                    sweepPage({
                      ...sweepFrom(e.currentTarget as HTMLElement),
                      work: sleep(500),
                      change: () => setTurned((t) => t + 1),
                    })
                  }
                >
                  Turn the page
                </GlassButton>
                <span className="text-[13px] tabular-nums" style={MUTED}>Turned {turned}×</span>
              </div>
            </Tile>

            {/* 20 — Container: just the bare empty surface, caption floating underneath. */}
            <div className="flex flex-col">
              <div className="fg-surface rounded-[22px]" style={{ minHeight: 240 }} />
              <div className="px-1 pt-3.5">
                <div className="flex items-baseline gap-2">
                  <span className="text-[11px] font-semibold tabular-nums" style={MUTED}>20</span>
                  <h3 className="text-[15px] font-semibold" style={{ color: "var(--agent-text-primary)" }}>Container</h3>
                  <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--fg-accent)]">frame</span>
                </div>
                <p className="mt-0.5 text-[13px] leading-snug" style={SECONDARY}>
                  The standard surface every tile here sits in: a standalone component (Tile.tsx) skinned with our --agent tokens,
                  so it follows this toggle. Bespoke to this showroom, not a card-lab surface.
                </p>
              </div>
            </div>

            {/* 21 — Hero surface: the focal, more-lifted variant. */}
            <div className="flex flex-col">
              <div className="fg-surface-hero rounded-[22px]" style={{ minHeight: 240 }} />
              <div className="px-1 pt-3.5">
                <div className="flex items-baseline gap-2">
                  <span className="text-[11px] font-semibold tabular-nums" style={MUTED}>21</span>
                  <h3 className="text-[15px] font-semibold" style={{ color: "var(--agent-text-primary)" }}>Container</h3>
                  <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--fg-accent)]">hero</span>
                </div>
                <p className="mt-0.5 text-[13px] leading-snug" style={SECONDARY}>
                  Same material, more presence: brighter, a crisp top sheen and a deeper lift. For the focal card on a page.
                </p>
              </div>
            </div>

            {/* 22 — Inset surface: a recessed well nested inside a standard card. */}
            <div className="flex flex-col">
              <div className="fg-surface rounded-[22px]" style={{ minHeight: 240, padding: 18, display: "flex" }}>
                <div className="fg-surface-inset" style={{ flex: 1, borderRadius: 14 }} />
              </div>
              <div className="px-1 pt-3.5">
                <div className="flex items-baseline gap-2">
                  <span className="text-[11px] font-semibold tabular-nums" style={MUTED}>22</span>
                  <h3 className="text-[15px] font-semibold" style={{ color: "var(--agent-text-primary)" }}>Container</h3>
                  <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--fg-accent)]">inset</span>
                </div>
                <p className="mt-0.5 text-[13px] leading-snug" style={SECONDARY}>
                  The inset surface recessed inside a standard card: a sunken well with an inner shadow, the way it's used for
                  nested content or input areas.
                </p>
              </div>
            </div>
          </div>

          {/* Navigation prototype — full-width showcase (after the demos, before the footer). */}
          <NavShowcase />

          {/* Typography & visual hierarchy laboratory. */}
          <TypeLab />

          {/* Spacing, composition & visual rhythm laboratory. */}
          <CompLab />

          {/* Colour, contrast & semantic states laboratory. */}
          <ColourLab />

          {/* Controls, components & micro-interactions laboratory. */}
          <StudioLab />

          <footer className="mt-14 border-t pt-6 text-[13px]" style={{ borderColor: "var(--agent-border-subtle)", color: "var(--agent-text-muted)" }}>
            Vendored verbatim from liquidglass.onemorethink.dev (MIT). Behaviour comes from @ui-sdk/core + @ui-sdk/react; the
            material is the kit's own dependency-free WebGL2 engine.
          </footer>
        </div>
      </main>
    </>
  );
}
