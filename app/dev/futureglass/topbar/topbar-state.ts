"use client";

// topbar-state.ts — the contextual top bar's activity intelligence.
//
// A single reducer owns every transient/ongoing activity; a priority function
// decides which one the centre island shows; a lifecycle hook (useTopBar)
// orchestrates realistic sequences (save→saved, send→sent, import progress,
// error→retry, undo windows, selection mode) with fully-cleaned-up timers.
// All simulated — no production side effects. Designed so real app events could
// later call the same push/patch/resolve API without per-page bar logic.

import { useCallback, useEffect, useReducer, useRef } from "react";

export type ActivityKind = "saving" | "sending" | "milestone" | "chain" | "incoming" | "background" | "error";
export type ActivityStatus = "active" | "success" | "error";
export type ActButton = { label: string; tone: "primary" | "ghost"; run: () => void };

export type Activity = {
  id: string;
  seq: number;
  kind: ActivityKind;
  status: ActivityStatus;
  title: string;
  detail?: string;
  /** seconds for the progress visual (sending / background) */
  duration?: number;
  actions?: ActButton[];
};

type S = { items: Activity[]; selection: number; bgExpanded: boolean };
type A =
  | { type: "push"; item: Activity }
  | { type: "patch"; id: string; patch: Partial<Activity> }
  | { type: "remove"; id: string }
  | { type: "clear" }
  | { type: "selection"; count: number }
  | { type: "bgExpand"; v: boolean };

function reducer(s: S, a: A): S {
  switch (a.type) {
    case "push":
      return { ...s, items: [...s.items.filter((i) => i.kind !== a.item.kind || i.kind === "incoming"), a.item] };
    case "patch":
      return { ...s, items: s.items.map((i) => (i.id === a.id ? { ...i, ...a.patch } : i)) };
    case "remove":
      return { ...s, items: s.items.filter((i) => i.id !== a.id) };
    case "clear":
      return { items: [], selection: 0, bgExpanded: false };
    case "selection":
      return { ...s, selection: a.count };
    case "bgExpand":
      return { ...s, bgExpanded: a.v };
    default:
      return s;
  }
}

const PRIORITY: Record<ActivityKind, number> = {
  error: 100,
  incoming: 80,
  chain: 65,
  milestone: 62,
  sending: 60,
  saving: 58,
  background: 30,
};

function rank(i: Activity): number {
  return PRIORITY[i.kind] + (i.status === "error" ? 40 : 0);
}

/** The single activity the island should show (highest priority, newest wins ties). */
export function displayActivity(items: Activity[]): Activity | null {
  if (!items.length) return null;
  return [...items].sort((a, b) => rank(b) - rank(a) || b.seq - a.seq)[0];
}

export function useTopBar() {
  const [state, dispatch] = useReducer(reducer, { items: [], selection: 0, bgExpanded: false });
  const timers = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const seq = useRef(0);

  const after = useCallback((ms: number, fn: () => void) => {
    const t = setTimeout(() => {
      timers.current.delete(t);
      fn();
    }, ms);
    timers.current.add(t);
    return t;
  }, []);

  const clearTimers = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const nextId = useCallback((k: ActivityKind) => `${k}-${++seq.current}`, []);
  const push = useCallback((item: Omit<Activity, "seq">) => {
    dispatch({ type: "push", item: { ...item, seq: ++seq.current } });
  }, []);
  const patch = useCallback((id: string, p: Partial<Activity>) => dispatch({ type: "patch", id, patch: p }), []);
  const remove = useCallback((id: string) => dispatch({ type: "remove", id }), []);

  // ── Scenario triggers ─────────────────────────────────────────────────────
  const save = useCallback(() => {
    const id = nextId("saving");
    push({ id, kind: "saving", status: "active", title: "Saving changes" });
    after(950, () => {
      patch(id, { status: "success", title: "All changes saved" });
      after(1500, () => remove(id));
    });
  }, [after, nextId, patch, push, remove]);

  const send = useCallback(() => {
    const id = nextId("sending");
    push({ id, kind: "sending", status: "active", title: "Sending update", detail: "Sarah Mitchell · 14 Maple Court", duration: 1.6 });
    after(1700, () => {
      patch(id, { status: "success", title: "Update sent", detail: undefined, duration: undefined });
      after(1600, () => remove(id));
    });
  }, [after, nextId, patch, push, remove]);

  const milestone = useCallback(() => {
    const id = nextId("milestone");
    const undo = () => remove(id);
    push({
      id,
      kind: "milestone",
      status: "success",
      title: "Milestone completed",
      detail: "Contracts exchanged",
      actions: [{ label: "Undo", tone: "ghost", run: undo }],
    });
    after(5200, () => remove(id));
  }, [after, nextId, push, remove]);

  const chain = useCallback(() => {
    const id = nextId("chain");
    push({ id, kind: "chain", status: "active", title: "Linking property", detail: "Finding the onward chain" });
    after(1200, () => {
      patch(id, { status: "success", title: "Chain updated", detail: "3 properties linked" });
      after(2000, () => remove(id));
    });
  }, [after, nextId, patch, push, remove]);

  const incoming = useCallback(() => {
    const id = nextId("incoming");
    push({
      id,
      kind: "incoming",
      status: "active",
      title: "Oakfield Legal replied",
      detail: "Re: enquiries on 14 Maple Court",
      actions: [
        { label: "View", tone: "primary", run: () => remove(id) },
        { label: "Dismiss", tone: "ghost", run: () => remove(id) },
      ],
    });
    after(9000, () => remove(id));
  }, [after, nextId, push, remove]);

  const background = useCallback(() => {
    const id = nextId("background");
    push({ id, kind: "background", status: "active", title: "Importing sales", detail: "0 of 20", duration: 6 });
    // staged progress labels
    after(1800, () => patch(id, { detail: "6 of 20" }));
    after(3600, () => patch(id, { detail: "13 of 20" }));
    after(6000, () => {
      patch(id, { status: "success", title: "Import complete", detail: "20 sales imported", duration: undefined });
      after(2200, () => remove(id));
    });
  }, [after, nextId, patch, push, remove]);

  const selection = useCallback((n = 3) => dispatch({ type: "selection", count: n }), []);
  const exitSelection = useCallback(() => dispatch({ type: "selection", count: 0 }), []);
  const toggleBgExpand = useCallback((v: boolean) => dispatch({ type: "bgExpand", v }), []);

  const error = useCallback(() => {
    const id = nextId("error");
    const retry = () => {
      patch(id, { kind: "sending", status: "active", title: "Retrying", detail: "Sending update", duration: 1.4, actions: undefined });
      after(1500, () => {
        patch(id, { status: "success", title: "Update sent", detail: undefined, duration: undefined });
        after(1500, () => remove(id));
      });
    };
    push({
      id,
      kind: "error",
      status: "error",
      title: "Couldn't send update",
      detail: "Connection lost",
      actions: [
        { label: "Retry", tone: "primary", run: retry },
        { label: "Dismiss", tone: "ghost", run: () => remove(id) },
      ],
    });
  }, [after, nextId, patch, push, remove]);

  const concurrent = useCallback(() => {
    background();
    after(900, () => incoming());
    after(1500, () => save());
  }, [after, background, incoming, save]);

  const stress = useCallback(() => {
    save();
    after(180, () => chain());
    after(360, () => milestone());
    after(560, () => incoming());
    after(820, () => error());
    after(1100, () => send());
  }, [after, save, chain, milestone, incoming, error, send]);

  const reset = useCallback(() => {
    clearTimers();
    dispatch({ type: "clear" });
  }, [clearTimers]);

  return {
    state,
    triggers: { save, send, milestone, chain, incoming, background, selection, error, concurrent, stress },
    remove,
    exitSelection,
    toggleBgExpand,
    reset,
  };
}

export type TopBarApi = ReturnType<typeof useTopBar>;
