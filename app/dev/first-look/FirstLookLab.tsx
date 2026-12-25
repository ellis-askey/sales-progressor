"use client";
import { ExampleTabs } from "@/components/agent/first-look/ExampleTabs";

import "@/app/agent/styles/themes.css";
import "@/app/agent/styles/agent-system.css";
import "@/components/focus/client-care/care.css";
import "@/app/agent/styles/shell-futureglass.css";
import {
  FutureGlassTopBar,
  TopBarRefreshButton,
  TopBarActionButton,
} from "@/components/layout/futureglass/FutureGlassTopBar";
import {
  ShellFeedbackProvider,
  ShellFeedbackIsland,
} from "@/components/layout/futureglass/shell-feedback";
import {
  SidebarSimple,
  SlidersHorizontal,
  Target,
  UsersThree,
} from "@phosphor-icons/react";
import "@/components/agent/first-look/lab.css";
import "./lab.css";
import { useEffect, useRef, useState } from "react";
import {
  Bell,
  CaretLeft,
  CaretRight,
  Desktop,
  ListChecks,
  Moon,
  Plus,
  DeviceMobile as Smartphone,
  Sun,
  DeviceTablet as Tablet,
} from "@phosphor-icons/react";
import { extra } from "@/components/agent/first-look/Panels";
import { Specimen, variants } from "./Specimen";
import {
  homes,
  Main,
  useNotice,
  NoticeScope,
} from "@/components/agent/first-look/shared";

const pages = [
  "Reminders",
  "To Do",
  "Client care",
  ...extra.map((e) => e.name),
  "Clients",
];
const icons = [Bell, ListChecks, Target, ...extra.map((e) => e.icon), UsersThree];
const order = [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
const recommended = (_page: number) => 1;
const modes = ["Previous", "Latest"],
  sizes = ["Phone", "Tablet", "Desktop"];
function Setup() {
  const [address, change] = useState(""),
    [added, show] = useState(false);
  const notify = useNotice();
  if (added)
    return (
      <div className="fl-stack">
        <strong>{address}</strong>
        <div className="fl-tray">
          <small>First reminder</small>Check buyer’s solicitor details
        </div>
        <button
          onClick={() => {
            show(false);
            notify();
          }}
        >
          Edit example
        </button>
      </div>
    );
  return (
    <form
      className="fl-stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (address.trim()) {
          show(true);
          notify("Example sale added", () => show(false));
        }
      }}
    >
      <label>
        Property address
        <input
          autoFocus
          maxLength={140}
          required
          value={address}
          onChange={(e) => change(e.target.value)}
          placeholder="Enter a sample address"
        />
      </label>
      <button
        type="button"
        className="fl-tray fl-row"
        onClick={() => change(homes[0][0])}
      >
        Use {homes[0][0]}
        <CaretRight />
      </button>
      <Main disabled={!address.trim()}>Add example sale</Main>
    </form>
  );
}
export default function FirstLookLab() {
  return (
    <ShellFeedbackProvider>
      <NoticeScope>
        <Stage />
      </NoticeScope>
    </ShellFeedbackProvider>
  );
}
function Stage() {
  const [open, toggle] = useState(false);
  const [tools, controls] = useState(false);
  const feedback = useNotice();
  const [adding, showSale] = useState(false);
  function addSale() {
    feedback();
    showSale(true);
    top.current?.scrollIntoView();
  }
  const [page, setPage] = useState(3);
  const [mode, setMode] = useState(1);
  const [state, scenario] = useState(0);
  const [dark, theme] = useState(false);
  const [size, resize] = useState(2);
  const [reset, replay] = useState(0);
  const [ready, init] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const old = document.documentElement.getAttribute("data-theme");
    const read = () => {
      const [p, m, s] = location.hash.slice(1).split("-").map(Number);
      const target = location.hash && pages[p] ? p : 3;
      setPage(target);
      setMode(m === 0 ? 0 : 1);
      scenario(variants[target][s] ? s : 0);
      showSale(false);
      controls(false);
      toggle(false);
    };
    read();
    init(true);
    window.addEventListener("hashchange", read);
    return () => {
      window.removeEventListener("hashchange", read);
      if (old === null) document.documentElement.removeAttribute("data-theme");
      else document.documentElement.dataset.theme = old;
    };
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  const position = order.indexOf(page);
  function go(p: number, m = recommended(p), v = p === page ? state : 0) {
    scenario(v);
    showSale(false);
    toggle(false);
    controls(false);
    setPage(p);
    setMode(m);
    feedback();
    history.replaceState(null, "", "#" + p + "-" + m + "-" + v);
    top.current?.scrollIntoView({ block: "start" });
  }

  return (
    <div
      ref={top}
      className="agent-shell-root agx-root fgsh-root fl-lab fl-review"
      data-fg-rail={open ? "expanded" : "collapsed"}
      data-appearance="futureglass"
      data-theme="custom"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          showSale(false);
          toggle(false);
          controls(false);
        }
      }}
    >
      <div className="fgsh-topbar-wrap">
        <FutureGlassTopBar
          crumbs={[{ label: pages[page] }]}
          onOpenNav={() => toggle(true)}
          navOpen={open}
          centerSlot={<ShellFeedbackIsland />}
          refreshControl={
            <TopBarRefreshButton
              onRefresh={() => {
                showSale(false);
                replay((n) => n + 1);
                feedback("Example reset");
              }}
              title="Reset example"
            />
          }
          rightControls={
            <>
              <button
                className="agent-icon-btn agent-icon-btn-md fgsh-tbx-refresh"
                aria-label={dark ? "Light mode" : "Dark mode"}
                onClick={() => theme(!dark)}
              >
                {dark ? <Sun /> : <Moon />}
              </button>
              <TopBarActionButton
                label={page === 1 ? "Add task" : "New sale"}
                Icon={Plus}
                onAction={() => {
                  if (page !== 1) return addSale();
                  const b = top.current?.querySelector<HTMLButtonElement>(
                    ".fgtd .est-hero .agent-btn-primary, .fgtd [aria-label='Add task']",
                  );
                  if (b) b.click();
                  else
                    top.current
                      ?.querySelector<HTMLInputElement>(".fgtd-form input")
                      ?.focus();
                }}
              />
            </>
          }
        />
      </div>
      {open && (
        <button
          aria-label="Close navigation"
          className="fl-scrim"
          onClick={() => toggle(false)}
        />
      )}
      <aside className="fgsh-rail" data-open={open}>
        <div className="fl-rail">
          <button aria-label="Toggle navigation" onClick={() => toggle(!open)}>
            <SidebarSimple />
            {open && "First looks"}
          </button>
          {order.map((i) => {
            const Icon = icons[i];
            return (
              <button
                key={i}
                title={pages[i]}
                aria-label={pages[i]}
                aria-pressed={i === page}
                onClick={() => go(i)}
              >
                <Icon weight={i === page ? "fill" : "regular"} />
                {open && pages[i]}
              </button>
            );
          })}
          <button
            className="fl-tail"
            aria-label="Toggle theme"
            onClick={() => theme(!dark)}
          >
            {dark ? <Sun /> : <Moon />}
            {open && "Switch theme"}
          </button>
        </div>
      </aside>
      <main className="agent-main-content fgsh-main">
        <div className="fl-wrap" style={{maxWidth:"none"}}>
          <div
            className="fl-width"
            style={{ maxWidth: [390, 760, "100%"][size] }}
          >
            {adding && (
              <div className="fl-panel ex-dialog fl-in">
                <div className="fl-between">
                  <strong>Add an example sale</strong>
                  <button
                    onClick={() => {
                      showSale(false);
                      feedback();
                    }}
                  >
                    Close
                  </button>
                </div>
                <Setup />
                <small>Sample only. No property file will be created.</small>
              </div>
            )}
            <div hidden={adding}>
              {ready && (
                <Specimen
                  key={[page, state, mode, reset].join("-")}
                  page={page}
                  updated={!!mode}
                  state={state}
                  review={go}
                  addSale={addSale}
                />
              )}
            </div>
          </div>
        </div>
      </main>

      <div className="fl-dock" data-expanded={tools}>
        <div className="fl-between">
          <button
            aria-label="Controls"
            aria-expanded={tools}
            onClick={() => controls(!tools)}
          >
            <SlidersHorizontal />
            Controls
            <CaretRight />
          </button>
          <small>{tools ? "Sample only" : variants[page][state]}</small>
          <div className="ex-count">
            <button
              aria-label="Previous page"
              onClick={() =>
                go(order[(position + order.length - 1) % order.length])
              }
            >
              <CaretLeft />
            </button>
            <small>
              {position + 1} of {order.length}
            </small>
            <button
              aria-label="Next page"
              onClick={() => go(order[(position + 1) % order.length])}
            >
              <CaretRight />
            </button>
          </div>
        </div>
        {tools && (
          <div className="fl-in fl-controls">
            <div className="fl-tools">
              {[Smartphone, Tablet, Desktop].map((Icon, i) => (
                <button
                  className="fl-size"
                  key={i}
                  aria-label={sizes[i]}
                  aria-pressed={size === i}
                  onClick={() => resize(i)}
                >
                  <Icon />
                </button>
              ))}
            </div>
            <div className="ex-menu" role="group" aria-label="Page">
              {order.map((i) => {
                const Icon = icons[i];
                return (
                  <button
                    key={i}
                    aria-pressed={page === i}
                    onClick={() => go(i)}
                  >
                    <Icon />
                    {pages[i]}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {tools && variants[page].length > 1 && (
          <label className="fl-state">
            State
            <select
              value={state}
              onChange={(e) => go(page, mode, Number(e.target.value))}
            >
              {(page===3 && !mode ? variants[page].slice(0,3) : variants[page]).map((s, i) => (
                <option key={s} value={i}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        )}
        {tools && page !== 13 && (
          <ExampleTabs
            name="Design"
            labels={modes}
            value={mode}
            on={(i) => go(page, i, page === 3 && !i && state > 2 ? 0 : state)}
          />
        )}
      </div>
    </div>
  );
}
