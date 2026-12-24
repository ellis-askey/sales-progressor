"use client";

// Shell feedback — the reusable application-wide action-feedback mechanism that lives in
// the CENTRE of the Future Glass top navigation. Recovered from the Dynamic-Island
// prototype (app/dev/futureglass/topbar/) and made production-reusable: any Future Glass
// component publishes activity via useShellFeedback(); the island appears, expands to its
// message, morphs to a success/error confirmation, then retracts. It is NOT a toast — it
// is integrated chrome (absolutely centred in the bar, so it never shifts the title,
// breadcrumb or right controls), and it coexists with (does not replace) local inline
// feedback and the toast layer. FG-only: nothing here mounts in Current mode.
//
// Feedback hierarchy (see standards.ts): integrated nav feedback (this) for app-wide
// action confirmation; inline action feedback for in-place confirmation; toasts for
// page-level results that aren't surfaced here; persistent errors stay until dismissed.

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from "react";
import { MotionConfig, motion, AnimatePresence } from "motion/react";
import { motionTokens } from '@/lib/motion-tokens';
import { Check, Warning, X } from "@phosphor-icons/react";
import "./shell-feedback.css";

export type FeedbackKind = "pending" | "success" | "info" | "error";
export type FeedbackAction = { label: string; tone?: "primary" | "ghost"; run: () => void };
export type FeedbackItem = { id: string; seq: number; kind: FeedbackKind; title: string; detail?: string; channel: string; actions?: FeedbackAction[]; onUndoTimeout?: () => void };
export type PublishInput = { kind?: FeedbackKind; title: string; detail?: string; channel?: string; actions?: FeedbackAction[]; onUndoTimeout?: () => void };
export type FeedbackHandle = {
  id: string;
  patch: (p: Partial<Omit<FeedbackItem, "id" | "seq" | "channel">>) => void;
  succeed: (title: string, detail?: string) => void;
  fail: (title: string, detail?: string, actions?: FeedbackAction[]) => void;
  info: (title: string, detail?: string) => void;
  remove: () => void;
};

const DWELL: Record<FeedbackKind, number> = { success: 1900, info: 3200, pending: 0, error: 0 }; // 0 = persist
const PRIORITY: Record<FeedbackKind, number> = { error: 100, pending: 60, info: 50, success: 40 };
function displayItem(items: FeedbackItem[]): FeedbackItem | null {
  if (!items.length) return null;
  return [...items].sort((a, b) => PRIORITY[b.kind] - PRIORITY[a.kind] || a.seq - b.seq)[0];
}

type S = { items: FeedbackItem[] };
type Act =
  | { type: "push"; item: FeedbackItem }
  | { type: "patch"; id: string; patch: Partial<FeedbackItem> }
  | { type: "remove"; id: string };
function reducer(s: S, a: Act): S {
  switch (a.type) {
    case "push":
      return { items: [...s.items, a.item] };
    case "patch":
      return { items: s.items.map((i) => (i.id === a.id ? { ...i, ...a.patch } : i)) };
    case "remove":
      return { items: s.items.filter((i) => i.id !== a.id) };
    default:
      return s;
  }
}

type Ctx = { items: FeedbackItem[]; publish: (input: PublishInput) => FeedbackHandle; notify: (title: string, detail?: string) => FeedbackHandle; error: (title: string, detail?: string, actions?: FeedbackAction[]) => FeedbackHandle };
const NOOP_HANDLE: FeedbackHandle = { id: "", patch: () => {}, succeed: () => {}, fail: () => {}, info: () => {}, remove: () => {} };
const FeedbackContext = createContext<Ctx>({ items: [], publish: () => NOOP_HANDLE, notify: () => NOOP_HANDLE, error: () => NOOP_HANDLE });

export function ShellFeedbackProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, { items: [] });
  const display = displayItem(state.items);
  const seq = useRef(0);

  const visibleId = display?.id;
  const visibleKind = display?.kind;
  const onUndoTimeout = display?.onUndoTimeout;
  useEffect(() => {
    if (!visibleId || !visibleKind || !DWELL[visibleKind]) return;
    // Only count time while the undo action is actually visible.
    const timer = onUndoTimeout ? setTimeout(onUndoTimeout, 5000)
      : setTimeout(() => dispatch({ type: "remove", id: visibleId }), DWELL[visibleKind]);
    return () => clearTimeout(timer);
  }, [visibleId, visibleKind, onUndoTimeout]);

  const makeHandle = useCallback((id: string): FeedbackHandle => ({
    id,
    patch: (p) => { dispatch({ type: "patch", id, patch: p }); },
    succeed: (title, detail) => { dispatch({ type: "patch", id, patch: { kind: "success", title, detail, actions: undefined } }); },
    fail: (title, detail, actions) => { dispatch({ type: "patch", id, patch: { kind: "error", title, detail, actions: actions ?? [{ label: "Dismiss", tone: "ghost", run: () => { dispatch({ type: "remove", id }); } }] } }); },
    info: (title, detail) => { dispatch({ type: "patch", id, patch: { kind: "info", title, detail } }); },
    remove: () => { dispatch({ type: "remove", id }); },
  }), []);

  const publish = useCallback((input: PublishInput): FeedbackHandle => {
    const kind = input.kind ?? "pending";
    const id = `fb-${++seq.current}`;
    const channel = input.channel ?? kind;
    dispatch({ type: "push", item: { id, seq: seq.current, kind, title: input.title, detail: input.detail, channel, actions: input.actions, onUndoTimeout: input.onUndoTimeout } });

    return makeHandle(id);
  }, [makeHandle]);

  const notify = useCallback((title: string, detail?: string) => publish({ kind: "success", title, detail, channel: `notify-${seq.current + 1}` }), [publish]);
  const error = useCallback((title: string, detail?: string, actions?: FeedbackAction[]) => {
    const h = publish({ kind: "error", title, detail, channel: `error-${seq.current + 1}` });
    if (actions) h.patch({ actions }); else h.patch({ actions: [{ label: "Dismiss", tone: "ghost", run: h.remove }] });
    return h;
  }, [publish]);

  const value = useMemo<Ctx>(() => ({ items: state.items, publish, notify, error }), [state.items, publish, notify, error]);
  return (
    <FeedbackContext.Provider value={value}>
      {children}
      {/* Announce message changes independently of the interactive feedback controls. */}
      <div className="sfb-live" aria-live="polite" role="status">{display && display.kind !== "error" ? `${display.title}${display.detail ? `, ${display.detail}` : ""}` : ""}</div>
      <div className="sfb-live" aria-live="assertive" role="alert">{display && display.kind === "error" ? `${display.title}${display.detail ? `, ${display.detail}` : ""}` : ""}</div>
    </FeedbackContext.Provider>
  );
}

export function useShellFeedback() { return useContext(FeedbackContext); }

const ENTER_SPRING = motionTokens.spring.morph;

function Leading({ kind }: { kind: FeedbackKind }) {
  if (kind === "success") return <span className="sfb-ic sfb-ok"><Check size={11} weight="bold" /></span>;
  if (kind === "error") return <span className="sfb-ic sfb-err"><Warning size={11} weight="bold" /></span>;
  if (kind === "info") return <span className="sfb-dot" aria-hidden />;
  return <span className="sfb-spin" aria-hidden />;
}

// The island itself — place it in the centre of the Future Glass top bar (clip-safe,
// absolutely centred). Renders nothing when idle, so it never occupies layout space.
export function ShellFeedbackIsland({ reduced = false }: { reduced?: boolean }) {
  const { items } = useShellFeedback();
  const display = displayItem(items);
  const extra = items.length - 1;
  return (
    <MotionConfig transition={ENTER_SPRING} reducedMotion={reduced ? "always" : "user"}>
      <div className="sfb">
        <AnimatePresence>
          {display && (
            <motion.div key="pill" className="sfb-pill" title={[display.title, display.detail].filter(Boolean).join(" — ")} data-kind={display.kind} layout
              initial={{ opacity: 0, scaleX: 0.6, scaleY: 0.75 }} animate={{ opacity: 1, scaleX: 1, scaleY: 1 }} exit={{ opacity: 0, scaleX: 0.6, scaleY: 0.75 }}
              transition={ENTER_SPRING} style={{ transformOrigin: "center" }}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div key={display.id + display.kind} layout className="sfb-content" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: motionTokens.duration.fast }}>
                  <Leading kind={display.kind} />
                  <span className="sfb-text">
                    <span className="sfb-t">{display.title}</span>
                    {display.detail && <span className="sfb-d">{display.detail}</span>}
                  </span>
                  {display.actions?.map((b) => (
                    <button key={b.label} type="button" className={`sfb-btn${b.tone === "primary" ? " primary" : ""}`} onClick={b.run} aria-label={b.label}>
                      {b.label === "Dismiss" ? <X size={11} weight="bold" /> : b.label}
                    </button>
                  ))}
                </motion.div>
              </AnimatePresence>
              {extra > 0 && <span className="sfb-extra">+{extra}</span>}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
