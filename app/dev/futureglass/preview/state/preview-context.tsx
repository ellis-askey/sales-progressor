"use client";

// preview-context.tsx — the single in-memory store the whole combined preview
// runs on. It is the §12 isolation boundary: every "action" here mutates local
// React state ONLY. There is no server action, no fetch, no mutation endpoint,
// no email/SMS/push, no integration — the preview CANNOT fall through to
// production. The real app's behaviours (complete a milestone → it leaves the
// reminder queue and lands in activity; send an update → an activity entry +
// top-bar confirmation; snooze → it leaves the outstanding list; add a sale →
// it appears in All Files) are reproduced faithfully against fixtures.
//
// It also owns the shared review PREFERENCES (theme/density/accent/glass/motion/
// viewport/compare) and the shared contextual top-bar activity engine, so the
// shell, the review panel and every page read one coherent source of truth.

import { createContext, useCallback, useContext, useMemo, useReducer, useState, type ReactNode } from "react";
import { useTopBar, type TopBarApi } from "../../topbar/topbar-state";
import { useMotionLevel, type MotionLevel } from "../../studio/motion";
import {
  AGENTS, CHAINS, displayAddress,
  type PropertyFile, type Reminder, type ActivityItem, type Enquiry, type Doc, type Chain,
} from "../data/fixtures";
import { buildReminders, buildActivity, buildEnquiries, buildDocs } from "../data/streams";
import { makeScenario, type ScenarioId } from "../data/scenarios";

export type PagePreviewId =
  | "hub" | "files" | "file" | "reminders" | "enquiries" | "completions"
  | "todo" | "comms" | "autoemails" | "chains" | "analytics" | "settings" | "newsale"
  | "whatsnew" | "partners";

export type Route = { page: PagePreviewId; fileId?: string };

type Theme = "light" | "dark";
type Density = "compact" | "balanced" | "comfortable";
type Accent = "ink" | "coral" | "deep";
type Glass = "full" | "reduced";

type DataState = {
  files: PropertyFile[];
  reminders: Reminder[];
  activity: ActivityItem[];
  enquiries: Enquiry[];
  docs: Doc[];
  chains: Chain[];
};

function freshData(id: ScenarioId): DataState {
  const sc = makeScenario(id);
  return {
    files: sc.files,
    reminders: buildReminders(sc.files),
    activity: buildActivity(sc.files),
    enquiries: buildEnquiries(sc.files),
    docs: buildDocs(sc.files),
    chains: id === "new_agency" ? [] : CHAINS,
  };
}

type DataAction =
  | { type: "replace"; data: DataState }
  | { type: "completeMilestone"; fileId: string; code: string }
  | { type: "snooze"; id: string; untilDays: number }
  | { type: "wake"; id: string }
  | { type: "chase"; id: string }
  | { type: "completeReminder"; id: string }
  | { type: "sendUpdate"; fileId: string; body: string }
  | { type: "addNote"; fileId: string; text: string }
  | { type: "addSale"; file: PropertyFile };

const DAY = 86400000;
const nowIso = () => new Date(Date.parse("2026-12-07T09:00:00.000Z")).toISOString();
const inDays = (d: number) => new Date(Date.parse("2026-12-07T09:00:00.000Z") + d * DAY).toISOString();
let uid = 0;
const newId = (p: string) => `${p}-live-${++uid}`;

function dataReducer(s: DataState, a: DataAction): DataState {
  switch (a.type) {
    case "replace":
      return a.data;
    case "completeMilestone": {
      const files = s.files.map((f) => {
        if (f.id !== a.fileId) return f;
        let advanced = false;
        const milestones = f.milestones.map((m) => {
          if (m.code === a.code) return { ...m, state: "done" as const, date: nowIso() };
          return m;
        });
        for (const m of milestones) { if (m.state === "todo" && !advanced) { m.state = "current"; advanced = true; } }
        const doneCount = milestones.filter((m) => m.state === "done").length;
        return { ...f, milestones, progress: Math.min(100, Math.round((doneCount / milestones.length) * 100)), health: { ...f.health, lastActivityAt: nowIso(), lastActivityLabel: "Just now" } };
      });
      const done = s.files.find((f) => f.id === a.fileId)?.milestones.find((m) => m.code === a.code);
      const activity: ActivityItem[] = [{ id: newId("act"), fileId: a.fileId, kind: "milestone", who: "system", side: done?.side ?? null, title: `${done?.name ?? "Milestone"} completed`, at: nowIso() }, ...s.activity];
      const reminders = s.reminders.filter((r) => !(r.fileId === a.fileId && r.milestoneCode === a.code));
      return { ...s, files, activity, reminders };
    }
    case "snooze":
      return { ...s, reminders: s.reminders.map((r) => (r.id === a.id ? { ...r, snoozedUntil: inDays(a.untilDays), state: "upcoming" } : r)) };
    case "wake":
      return { ...s, reminders: s.reminders.map((r) => (r.id === a.id ? { ...r, snoozedUntil: null, state: "due_today" } : r)) };
    case "chase": {
      const rem = s.reminders.find((r) => r.id === a.id);
      const reminders = s.reminders.map((r) => (r.id === a.id ? { ...r, chased: r.chased + 1, state: "upcoming" as const } : r));
      const activity: ActivityItem[] = rem
        ? [{ id: newId("act"), fileId: rem.fileId, kind: "update", who: "agent", side: rem.side, title: "Chased the other side", body: `Reminder: ${rem.name}`, at: nowIso(), visibleToClient: false }, ...s.activity]
        : s.activity;
      return { ...s, reminders, activity };
    }
    case "completeReminder": {
      const rem = s.reminders.find((r) => r.id === a.id);
      const reminders = s.reminders.filter((r) => r.id !== a.id);
      const activity: ActivityItem[] = rem
        ? [{ id: newId("act"), fileId: rem.fileId, kind: "milestone", who: "system", side: rem.side, title: `${rem.name} marked done`, at: nowIso() }, ...s.activity]
        : s.activity;
      return { ...s, reminders, activity };
    }
    case "sendUpdate":
      return { ...s, activity: [{ id: newId("act"), fileId: a.fileId, kind: "update", who: "agent", side: "purchaser", title: "Update sent", body: a.body, at: nowIso(), visibleToClient: true }, ...s.activity] };
    case "addNote": {
      const files = s.files.map((f) => (f.id === a.fileId ? { ...f, notes: [...f.notes, { id: newId("note"), text: a.text, colour: "#CDE7FF" }] } : f));
      return { ...s, files, activity: [{ id: newId("act"), fileId: a.fileId, kind: "note", who: "agent", side: null, title: "Internal note", body: a.text, at: nowIso() }, ...s.activity] };
    }
    case "addSale":
      return { ...s, files: [a.file, ...s.files], activity: [{ id: newId("act"), fileId: a.file.id, kind: "audit", who: "system", side: null, title: "Sale created", body: displayAddress(a.file), at: nowIso() }, ...s.activity] };
    default:
      return s;
  }
}

type Ctx = {
  // preferences (driven by the review panel; read by the shell scopes)
  theme: Theme; setTheme: (t: Theme) => void;
  density: Density; setDensity: (d: Density) => void;
  accent: Accent; setAccent: (a: Accent) => void;
  glass: Glass; setGlass: (g: Glass) => void;
  reducedMotion: boolean; setReducedMotion: (v: boolean) => void;
  viewport: "desktop" | "mobile"; setViewport: (v: "desktop" | "mobile") => void;
  compare: boolean; setCompare: (v: boolean) => void;
  motionLevel: MotionLevel;
  // scenario + data
  scenario: ScenarioId; setScenario: (id: ScenarioId) => void;
  resetData: () => void;
  loading: boolean;
  files: PropertyFile[]; reminders: Reminder[]; activity: ActivityItem[]; enquiries: Enquiry[]; docs: Doc[]; chains: Chain[];
  agents: typeof AGENTS;
  // routing
  route: Route; navigate: (page: PagePreviewId, fileId?: string) => void;
  // selection (All Files bulk)
  selected: string[]; toggleSelect: (id: string) => void; clearSelect: () => void; selectMany: (ids: string[]) => void;
  // mutations (in-memory only)
  completeMilestone: (fileId: string, code: string) => void;
  snoozeReminder: (id: string, untilDays?: number) => void;
  wakeReminder: (id: string) => void;
  markChased: (id: string) => void;
  completeReminder: (id: string) => void;
  sendUpdate: (fileId: string, body: string) => Promise<boolean>;
  addNote: (fileId: string, text: string) => void;
  addSale: (file: PropertyFile) => void;
  fileById: (id?: string) => PropertyFile | undefined;
  // contextual top bar
  bar: TopBarApi;
};

const PreviewContext = createContext<Ctx | null>(null);
export const usePreview = () => {
  const c = useContext(PreviewContext);
  if (!c) throw new Error("usePreview must be used within PreviewProvider");
  return c;
};

export function PreviewProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>("light");
  const [density, setDensity] = useState<Density>("balanced");
  const [accent, setAccent] = useState<Accent>("ink");
  const [glass, setGlass] = useState<Glass>("full");
  const [reducedMotion, setReducedMotion] = useState(false);
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [compare, setCompare] = useState(false);
  const motionLevel = useMotionLevel(reducedMotion);

  const [scenario, setScenarioRaw] = useState<ScenarioId>("busy");
  const [data, dispatch] = useReducer(dataReducer, "busy", freshData);
  const [loading, setLoading] = useState(false);
  const [route, setRoute] = useState<Route>({ page: "hub" });
  const [selected, setSelected] = useState<string[]>([]);
  const bar = useTopBar();

  const setScenario = useCallback((id: ScenarioId) => {
    setScenarioRaw(id);
    setSelected([]);
    setRoute({ page: "hub" });
    bar.reset();
    const sc = makeScenario(id);
    dispatch({ type: "replace", data: freshData(id) });
    if (sc.flags.loading) {
      setLoading(true);
      window.setTimeout(() => setLoading(false), 1400);
    } else {
      setLoading(false);
    }
    if (sc.flags.autoConcurrent) window.setTimeout(() => bar.triggers.concurrent(), 600);
  }, [bar]);

  const resetData = useCallback(() => {
    setSelected([]);
    bar.reset();
    dispatch({ type: "replace", data: freshData(scenario) });
  }, [scenario, bar]);

  const navigate = useCallback((page: PagePreviewId, fileId?: string) => {
    setRoute({ page, fileId });
    if (page !== "files") setSelected([]);
  }, []);

  const toggleSelect = useCallback((id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id])), []);
  const clearSelect = useCallback(() => setSelected([]), []);
  const selectMany = useCallback((ids: string[]) => setSelected(ids), []);

  const completeMilestone = useCallback((fileId: string, code: string) => {
    dispatch({ type: "completeMilestone", fileId, code });
    bar.triggers.milestone();
  }, [bar]);
  const snoozeReminder = useCallback((id: string, untilDays = 3) => dispatch({ type: "snooze", id, untilDays }), []);
  const wakeReminder = useCallback((id: string) => dispatch({ type: "wake", id }), []);
  const markChased = useCallback((id: string) => dispatch({ type: "chase", id }), []);
  const completeReminder = useCallback((id: string) => dispatch({ type: "completeReminder", id }), []);
  const sendUpdate = useCallback(async (fileId: string, body: string) => {
    bar.triggers.send();
    await new Promise((r) => window.setTimeout(r, 900));
    dispatch({ type: "sendUpdate", fileId, body });
    return true;
  }, [bar]);
  const addNote = useCallback((fileId: string, text: string) => dispatch({ type: "addNote", fileId, text }), []);
  const addSale = useCallback((file: PropertyFile) => { dispatch({ type: "addSale", file }); bar.triggers.chain(); }, [bar]);
  const fileById = useCallback((id?: string) => data.files.find((f) => f.id === id), [data.files]);

  const value = useMemo<Ctx>(() => ({
    theme, setTheme, density, setDensity, accent, setAccent, glass, setGlass,
    reducedMotion, setReducedMotion, viewport, setViewport, compare, setCompare, motionLevel,
    scenario, setScenario, resetData, loading,
    files: data.files, reminders: data.reminders, activity: data.activity, enquiries: data.enquiries, docs: data.docs, chains: data.chains,
    agents: AGENTS,
    route, navigate, selected, toggleSelect, clearSelect, selectMany,
    completeMilestone, snoozeReminder, wakeReminder, markChased, completeReminder, sendUpdate, addNote, addSale, fileById, bar,
  }), [theme, density, accent, glass, reducedMotion, viewport, compare, motionLevel, scenario, setScenario, resetData, loading, data, route, navigate, selected, toggleSelect, clearSelect, selectMany, completeMilestone, snoozeReminder, wakeReminder, markChased, completeReminder, sendUpdate, addNote, addSale, fileById, bar]);

  return <PreviewContext.Provider value={value}>{children}</PreviewContext.Provider>;
}
