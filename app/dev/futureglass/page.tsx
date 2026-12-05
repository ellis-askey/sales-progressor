"use client";

// /dev/futureglass — a throwaway showroom for the "Liquid Glass" UI kit
// (liquidglass.onemorethink.dev), vendored VERBATIM into ./liquid-glass per the
// kit's one rule ("copy the files verbatim"). Every one of the 19 components the
// docs page shows is mounted here, live, in the way the docs demo each.
//
// This is a /dev prototype (Law 22): throwaway, logged for deletion. It is the
// ONLY place this kit lives; it is distinct from the repo's own components/liquid/.
// Delete trigger: once we decide whether to adopt the kit (or not), remove this
// folder and the two @ui-sdk/* deps.

import { useState } from "react";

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

// ---- tile frame -------------------------------------------------------------
function Tile({
  n,
  name,
  verb,
  blurb,
  children,
  className = "",
}: {
  n: number;
  name: string;
  verb: string;
  blurb: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className="flex flex-col overflow-hidden rounded-[22px] border border-black/[0.07] bg-white/50 shadow-[0_1px_3px_rgba(0,0,0,0.04)] backdrop-blur-sm dark:border-white/10 dark:bg-white/[0.03]">
      <div className={`relative grid min-h-[220px] flex-1 place-items-center p-7 ${className}`}>{children}</div>
      <footer className="border-t border-black/[0.06] px-5 py-3.5 dark:border-white/10">
        <div className="flex items-baseline gap-2">
          <span className="text-[11px] font-semibold tabular-nums text-neutral-400 dark:text-neutral-500">{String(n).padStart(2, "0")}</span>
          <h3 className="text-[15px] font-semibold text-neutral-900 dark:text-white">{name}</h3>
          <span className="text-[11px] font-medium uppercase tracking-wide text-[#3291FF]">{verb}</span>
        </div>
        <p className="mt-0.5 text-[13px] leading-snug text-neutral-500 dark:text-neutral-400">{blurb}</p>
      </footer>
    </section>
  );
}

// ---------------------------------------------------------------------------
export default function FutureGlassPage() {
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

  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  return (
    <>
      {/* The kit's stylesheet (first-paint + no-WebGL2 fallback look) and the toast region. */}
      <GlassStyles />
      <GlassToaster title="Notifications" />

      <main className="min-h-screen bg-[#f5f5f7] text-neutral-900 dark:bg-[#0a0a0a] dark:text-white">
        {/* a soft, colourful field so the glass has something to bend */}
        <div
          aria-hidden
          className="pointer-events-none fixed inset-0 -z-0 opacity-70"
          style={{
            background:
              "radial-gradient(60rem 40rem at 12% 8%, #ffd9a8 0%, transparent 55%), radial-gradient(55rem 42rem at 88% 20%, #b7c6ff 0%, transparent 55%), radial-gradient(60rem 50rem at 70% 95%, #ffc4e6 0%, transparent 55%), radial-gradient(50rem 44rem at 20% 90%, #bff0d8 0%, transparent 55%)",
          }}
        />

        <div className="relative mx-auto max-w-[1200px] px-6 py-16">
          <header className="mb-12">
            <p className="text-[13px] font-semibold uppercase tracking-[0.14em] text-[#3291FF]">/dev · futureglass</p>
            <h1 className="mt-2 text-4xl font-bold tracking-tight">Liquid Glass</h1>
            <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-neutral-600 dark:text-neutral-300">
              Every component from liquidglass.onemorethink.dev, vendored verbatim and mounted live. One WebGL2 engine draws
              every glass surface. Point, press, drag and open them. Without WebGL2 each keeps a plain frosted CSS look.
            </p>
          </header>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {/* 01 — Button */}
            <Tile n={1} name="Button" verb="press" blurb="Swells under the pointer, bends the page behind it.">
              <div className="flex flex-col items-center gap-4">
                <GlassButton material="tinted" className="bg-[#0071e3] text-white" icon={<Arrow />}>
                  Deploy to production
                </GlassButton>
                <GlassButton icon={<Arrow />}>Get started</GlassButton>
              </div>
            </Tile>

            {/* 02 — Action Button */}
            <Tile n={2} name="Action Button" verb="merge" blurb="The arrow is a droplet: press it and it melts in for good.">
              <GlassActionButton
                material="tinted"
                className="bg-neutral-900 text-white"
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
                  <div className="text-[13px] text-neutral-500 dark:text-neutral-400">Distance this {range}</div>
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
                <GlassBadge className="absolute -right-2 -top-2 bg-[#0071e3] text-white">New</GlassBadge>
              </div>
            </Tile>

            {/* 05 — Slide to Confirm */}
            <Tile n={5} name="Slide to Confirm" verb="drag" blurb="Drag the glass thumb to the end to confirm.">
              <div className="flex w-full max-w-[260px] flex-col items-center gap-4">
                <div className="text-center">
                  <div className="flex items-center justify-center gap-1.5 text-[13px] text-neutral-500 dark:text-neutral-400">
                    Time to wake up
                  </div>
                  <div className="text-5xl font-bold tracking-tight tabular-nums">17:19</div>
                </div>
                <GlassButton material="tinted" className="w-full justify-center bg-[#ff9500] text-white">
                  Snooze
                </GlassButton>
                <GlassSlideToConfirm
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
                    <div className="text-[13px] font-medium text-neutral-500 dark:text-neutral-300">Istanbul</div>
                    <div className="mt-1 text-5xl font-semibold tracking-tight">16°</div>
                  </div>
                  <svg viewBox="0 0 24 24" className="size-9 text-neutral-400" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17.5 19a4.5 4.5 0 0 0 0-9 6 6 0 0 0-11.3-2A4.5 4.5 0 0 0 6.5 19Z" />
                  </svg>
                </div>
                <div className="mt-3 text-[13px] text-neutral-500 dark:text-neutral-300">Cloudy · H:19° L:13°</div>
              </GlassCard>
            </Tile>

            {/* 07 — Slider */}
            <Tile n={7} name="Slider" verb="slide" blurb="The thumb opens into a wide lens that bends and stretches the track.">
              <div className="w-full max-w-[260px]">
                <RangeSlider value={brightness} onChange={setBrightness} label="Brightness" showValue min={0} max={100} />
              </div>
            </Tile>

            {/* 08 — Switch */}
            <Tile n={8} name="Switch" verb="flip" blurb="The knob swells into clear glass as it crosses, then settles white.">
              <Switch checked={notifications} onChange={setNotifications} label="Notifications" description="Banners and sounds" />
            </Tile>

            {/* 09 — Checkbox */}
            <Tile n={9} name="Checkbox" verb="tick" blurb="The mark draws itself beneath a clear cap that swells when pressed.">
              <div className="flex flex-col gap-4">
                <Checkbox checked={remember} onChange={setRemember} label="Remember this device" />
                <Checkbox checked={circle} onChange={setCircle} shape="circle" label="Subscribe to updates" />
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
                  className="bg-neutral-900 text-white"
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
                <span className="text-[13px] tabular-nums text-neutral-500 dark:text-neutral-400">Turned {turned}×</span>
              </div>
            </Tile>
          </div>

          <footer className="mt-14 border-t border-black/[0.08] pt-6 text-[13px] text-neutral-500 dark:border-white/10 dark:text-neutral-400">
            Vendored verbatim from liquidglass.onemorethink.dev (MIT). Behaviour comes from @ui-sdk/core + @ui-sdk/react; the
            material is the kit's own dependency-free WebGL2 engine.
          </footer>
        </div>
      </main>
    </>
  );
}
