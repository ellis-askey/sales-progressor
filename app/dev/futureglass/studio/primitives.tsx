"use client";

// primitives.tsx — the REAL, reusable proposed TSP controls. Not HTML mocks:
// each is a working component with the full interaction lifecycle, driven by
// motion/react (the codebase standard) and the shared motion vocabulary. They
// consolidate the three competing button systems, the fragmented switches/
// segmented controls, etc. into one coherent family, scoped to .sx. An approved
// version could become the canonical production component with little rework.
//
// Where production already has an excellent primitive (Popover/useAnchoredPosition,
// GlassDrawer, LabelInput, LiquidToggle, AgentToaster), the register recommends
// RETAINING it — these lab components demonstrate the proposed interaction
// standard those primitives should converge on, not a replacement to adopt wholesale.

import { createContext, useContext, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AnimatePresence, motion, LayoutGroup } from "motion/react";
import { Check, CircleNotch, Warning, CaretDown, Eye, EyeSlash } from "@phosphor-icons/react";
import { DUR, EASE, SPRING, press as pressT, type MotionLevel } from "./motion";

/* ── lab context: the global controls flow to every primitive ─────────────── */
export type StudioState = { motion: MotionLevel; forced: string | null };
export const StudioCtx = createContext<StudioState>({ motion: "full", forced: null });
export const useStudio = () => useContext(StudioCtx);

/* A forced-state preview: the global control can pin every applicable component
   into one state (hover/focus/pressed/…) so specimens can be screenshotted. */
function forcedProps(state: string | null, applies: string[]) {
  if (!state || !applies.includes(state)) return {};
  return { "data-force": state } as Record<string, string>;
}

/* ═══════════════════════════ Button ════════════════════════════════════════
   One button, every treatment and the full lifecycle. The press is a width-aware
   inward scale (bigger buttons move less) so it feels physical, never bouncy.
   Loading holds the resting width and morphs label → spinner → success/error in
   place; a second click while pending is swallowed (no duplicate submit). */
type Variant = "primary" | "secondary" | "tertiary" | "text" | "danger" | "glass";
type Size = "sm" | "md" | "lg";
type RunState = "idle" | "loading" | "success" | "error";

export function SxButton({
  children, variant = "primary", size = "md", icon, iconRight, treatment, disabled, full,
  onRun, successLabel = "Done", errorLabel = "Try again", className = "", style,
}: {
  children: ReactNode; variant?: Variant; size?: Size; icon?: ReactNode; iconRight?: ReactNode;
  treatment?: string; disabled?: boolean; full?: boolean;
  onRun?: () => Promise<boolean>; successLabel?: string; errorLabel?: string;
  className?: string; style?: CSSProperties;
}) {
  const { motion: ml } = useStudio();
  const [run, setRun] = useState<RunState>("idle");
  const ref = useRef<HTMLButtonElement | null>(null);
  const [minW, setMinW] = useState<number | undefined>(undefined);

  // a treatment demo gets ONLY its sx-t-* class; otherwise the variant class
  // (primary → the in-identity sx-btn-pri hover).
  const variantCls = treatment ? "" :
    variant === "secondary" ? "sx-btn-sec" : variant === "tertiary" ? "sx-btn-ter" :
    variant === "text" ? "sx-btn-text" : variant === "danger" ? "sx-btn-danger" :
    variant === "glass" ? "sx-btn-glass" : "sx-btn-pri";
  const treatCls = treatment ? `sx-t-${treatment}` : "";

  async function handleClick() {
    // block duplicate submits WHILE pending, but allow a click in the error
    // state — that is the retry. Success briefly locks until it settles.
    if (!onRun || run === "loading" || run === "success") return;
    setMinW(ref.current?.offsetWidth);            // freeze width before morphing
    setRun("loading");
    const ok = await onRun().catch(() => false);
    setRun(ok ? "success" : "error");
    if (ok) setTimeout(() => { setRun("idle"); setMinW(undefined); }, 1200);
    // on failure we stay in the actionable "error/retry" state until clicked
  }

  const dim = run === "loading";                  // only loading suppresses interaction
  const label =
    run === "loading" ? <CircleNotch size={16} className="sx-spin" /> :
    run === "success" ? <><Check size={16} weight="bold" /> {successLabel}</> :
    run === "error" ? <><Warning size={15} weight="fill" /> {errorLabel}</> :
    <>{icon}<span>{children}</span>{iconRight}</>;

  return (
    <motion.button
      ref={ref}
      className={`sx-btn ${variantCls} ${treatCls} ${className}`}
      data-size={size}
      data-run={run !== "idle" ? run : undefined}
      aria-busy={run === "loading"}
      aria-disabled={disabled || undefined}
      disabled={disabled}
      title={run === "error" ? "Failed — click to retry" : undefined}
      onClick={onRun ? handleClick : undefined}
      whileHover={disabled || dim ? undefined : { filter: "brightness(1.04)" }}
      whileTap={disabled || dim ? undefined : pressT(ml, size === "lg" ? 0.985 : 0.97)}
      transition={ml === "reduced" ? { duration: 0.08 } : SPRING.press}
      style={{ minWidth: minW, width: full ? "100%" : undefined, ...style }}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={run}
          className="sx-btn-inner"
          initial={ml === "reduced" ? false : { opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={ml === "reduced" ? { opacity: 0 } : { opacity: 0, y: -4 }}
          transition={{ duration: DUR.fast, ease: EASE.standard as number[] }}
          style={{ display: "inline-flex", alignItems: "center", gap: 7 }}
        >
          {label}
        </motion.span>
      </AnimatePresence>
    </motion.button>
  );
}

export function SxIconButton({ children, size = "md", variant = "secondary", label, onClick, disabled }:
  { children: ReactNode; size?: Size; variant?: Variant; label: string; onClick?: () => void; disabled?: boolean }) {
  const { motion: ml } = useStudio();
  const cls = variant === "tertiary" ? "sx-btn-ter" : variant === "primary" ? "sx-btn-pri" : "sx-btn-sec";
  return (
    <motion.button className={`sx-btn ${cls}`} data-size={size} data-icon="only" aria-label={label} title={label}
      onClick={onClick} disabled={disabled}
      whileTap={disabled ? undefined : pressT(ml, 0.9)} transition={SPRING.press}>
      {children}
    </motion.button>
  );
}

/* ═══════════════════════════ Switch ════════════════════════════════════════ */
export function SxSwitch({ checked, onChange, label, disabled }:
  { checked: boolean; onChange: (v: boolean) => void; label?: string; disabled?: boolean }) {
  const { motion: ml } = useStudio();
  return (
    <label style={{ display: "inline-flex", alignItems: "center", gap: 9, cursor: disabled ? "not-allowed" : "pointer" }}>
      <button role="switch" aria-checked={checked} aria-label={label} disabled={disabled}
        className="sx-switch sx-focusable" data-on={checked} onClick={() => !disabled && onChange(!checked)}>
        <motion.span
          style={{ position: "absolute", top: 3, left: 3, width: 16, height: 16, borderRadius: 999, background: "#fff", boxShadow: "0 1px 2px rgba(0,0,0,0.3)" }}
          animate={{ x: checked ? 16 : 0 }}
          transition={ml === "reduced" ? { duration: 0.1 } : SPRING.snappy} />
      </button>
      {label && <span className="sx-body">{label}</span>}
    </label>
  );
}

/* ═══════════════════════════ Checkbox / Radio ══════════════════════════════ */
export function SxCheckbox({ checked, indeterminate, onChange, label, disabled }:
  { checked: boolean; indeterminate?: boolean; onChange: (v: boolean) => void; label?: ReactNode; disabled?: boolean }) {
  const { motion: ml } = useStudio();
  const state = indeterminate ? "mixed" : checked ? "true" : "false";
  return (
    <label style={{ display: "inline-flex", alignItems: "center", gap: 9, cursor: disabled ? "not-allowed" : "pointer" }}>
      <button role="checkbox" aria-checked={indeterminate ? "mixed" : checked} aria-label={typeof label === "string" ? label : undefined}
        className="sx-check sx-focusable" data-on={state} disabled={disabled} onClick={() => !disabled && onChange(!checked)}>
        <AnimatePresence initial={false}>
          {indeterminate ? (
            <motion.span key="m" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} exit={{ scaleX: 0 }} transition={{ duration: DUR.fast }}
              style={{ width: 9, height: 2, borderRadius: 2, background: "currentColor" }} />
          ) : checked ? (
            <motion.span key="c" initial={ml === "reduced" ? false : { scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }} transition={SPRING.snappy}>
              <Check size={13} weight="bold" />
            </motion.span>
          ) : null}
        </AnimatePresence>
      </button>
      {label && <span className="sx-body">{label}</span>}
    </label>
  );
}

export function SxRadio({ selected, onSelect, label, disabled }:
  { selected: boolean; onSelect: () => void; label?: ReactNode; disabled?: boolean }) {
  const { motion: ml } = useStudio();
  return (
    <label style={{ display: "inline-flex", alignItems: "center", gap: 9, cursor: disabled ? "not-allowed" : "pointer" }}>
      <button role="radio" aria-checked={selected} className="sx-radio sx-focusable" data-on={selected} disabled={disabled} onClick={() => !disabled && onSelect()}>
        <AnimatePresence>{selected && (
          <motion.span initial={ml === "reduced" ? false : { scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={SPRING.snappy}
            style={{ width: 8, height: 8, borderRadius: 999, background: "var(--sx-primary-bg)" }} />
        )}</AnimatePresence>
      </button>
      {label && <span className="sx-body">{label}</span>}
    </label>
  );
}

/* ═══════════════════════════ Segmented (traveling indicator) ════════════════
   The indicator is a single shared element (LayoutGroup + layoutId), so the
   selection TRAVELS between options and retargets mid-flight instead of fading
   out and in — object constancy. Reduced motion makes it jump. */
export function SxSegmented<T extends string>({ options, value, onChange, size }:
  { options: { value: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; size?: "sm" }) {
  const { motion: ml } = useStudio();
  const gid = useId();
  return (
    <LayoutGroup id={gid}>
      <div className="sx-seg" role="tablist" aria-orientation="horizontal">
        {options.map((o) => {
          const on = o.value === value;
          return (
            <button key={o.value} role="tab" aria-selected={on} className="sx-seg-opt sx-focusable" data-on={on}
              style={size === "sm" ? { height: 24, padding: "0 10px", fontSize: 12 } : undefined}
              onClick={() => onChange(o.value)}>
              {on && <motion.span layoutId="sx-seg-ind" className="sx-seg-ind" style={{ left: 3, right: 3 }}
                transition={ml === "reduced" ? { duration: 0 } : SPRING.indicator} />}
              <span style={{ position: "relative", zIndex: 1 }}>{o.label}</span>
            </button>
          );
        })}
      </div>
    </LayoutGroup>
  );
}

/* ═══════════════════════════ Chip (filter) ═════════════════════════════════ */
export function SxChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  const { motion: ml } = useStudio();
  return (
    <motion.button className="sx-chip" data-on={active} onClick={onClick}
      whileTap={pressT(ml, 0.95)} transition={SPRING.press}>{children}</motion.button>
  );
}

/* ═══════════════════════════ Menu (emerges from trigger) ════════════════════
   The surface scales up (0.96→1) from the transform-origin nearest the trigger,
   so it reads as growing OUT of the control. Escape + outside-click + roving
   focus + focus-return-to-trigger. This mirrors the production Popover's locked
   recipe; the register recommends consolidating onto Popover, not this. */
export function SxMenu({ trigger, items }: { trigger: (p: { open: boolean }) => ReactNode; items: { label: string; onSelect?: () => void; danger?: boolean; sep?: boolean }[] }) {
  const { motion: ml } = useStudio();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const real = items.filter((i) => !i.sep);
  function onKey(e: React.KeyboardEvent) {
    if (e.key === "Escape") { setOpen(false); triggerRef.current?.focus(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(real.length - 1, a + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === "Enter") { real[active]?.onSelect?.(); setOpen(false); triggerRef.current?.focus(); }
  }

  return (
    <div ref={wrapRef} style={{ position: "relative", display: "inline-block" }} onKeyDown={onKey}>
      <button ref={triggerRef} className="sx-focusable" style={{ all: "unset", cursor: "pointer" }}
        aria-haspopup="menu" aria-expanded={open} onClick={() => { setOpen((o) => !o); setActive(0); }}>
        {trigger({ open })}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div role="menu" className="sx-menu" style={{ position: "absolute", top: "calc(100% + 6px)", left: 0, transformOrigin: "top left", zIndex: 50 }}
            initial={ml === "reduced" ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={ml === "reduced" ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: -3 }}
            transition={ml === "reduced" ? { duration: 0.1 } : { ...SPRING.surface, opacity: { duration: DUR.fast } }}>
            {items.map((it, i) => it.sep
              ? <div key={i} className="sx-menu-sep" />
              : <button key={i} role="menuitem" className="sx-menu-item" data-danger={it.danger} data-active={real.indexOf(it) === active}
                  onMouseEnter={() => setActive(real.indexOf(it))}
                  onClick={() => { it.onSelect?.(); setOpen(false); triggerRef.current?.focus(); }}>{it.label}</button>)}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ═══════════════════════════ Tooltip (delay + singleton) ════════════════════
   One open tooltip at a time (frequency dampening): moving between adjacent
   controls doesn't replay the entrance, it just re-points. Appears after a short
   intent delay, no exit delay. */
let activeClose: (() => void) | null = null;
export function SxTooltip({ label, children, delay = 350 }: { label: string; children: ReactNode; delay?: number }) {
  const { motion: ml } = useStudio();
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function show() {
    if (activeClose && activeClose !== close) { activeClose(); }
    const immediate = !!activeClose;                 // neighbour already open → no delay
    timer.current = setTimeout(() => { setOpen(true); activeClose = close; }, immediate ? 0 : delay);
  }
  function close() { if (timer.current) clearTimeout(timer.current); setOpen(false); if (activeClose === close) activeClose = null; }
  return (
    <span style={{ position: "relative", display: "inline-flex" }}
      onMouseEnter={show} onMouseLeave={close} onFocus={show} onBlur={close}>
      {children}
      <AnimatePresence>
        {open && (
          <motion.span role="tooltip" className="sx-tooltip" style={{ position: "absolute", bottom: "calc(100% + 7px)", left: "50%", whiteSpace: "nowrap", zIndex: 60, pointerEvents: "none" }}
            initial={ml === "reduced" ? { opacity: 0, x: "-50%" } : { opacity: 0, y: 3, x: "-50%" }}
            animate={{ opacity: 1, y: 0, x: "-50%" }} exit={{ opacity: 0, y: 2, x: "-50%" }}
            transition={{ duration: DUR.fast, ease: EASE.standard as number[] }}>{label}</motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}

/* ═══════════════════════════ Input / Field ═════════════════════════════════
   Label + value + placeholder + helper + validation, with NO layout shift:
   the message row reserves its line and the error crossfades in. */
export function SxField({ label, required, optional, help, error, children }:
  { label?: string; required?: boolean; optional?: boolean; help?: string; error?: string | null; children: ReactNode }) {
  return (
    <div className="sx-field">
      {label && <span className="sx-label">{label}{required && <span className="sx-req">Required</span>}{optional && <span className="sx-opt">Optional</span>}</span>}
      {children}
      <div style={{ minHeight: 16 }}>
        <AnimatePresence mode="wait" initial={false}>
          {error
            ? <motion.span key="e" className="sx-err-msg" initial={{ opacity: 0, y: -2 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: DUR.fast }}><Warning size={12} weight="fill" /> {error}</motion.span>
            : help ? <motion.span key="h" className="sx-help" initial={false}>{help}</motion.span> : null}
        </AnimatePresence>
      </div>
    </div>
  );
}

export function SxInput({ value, onChange, placeholder, invalid, disabled, readOnly, type = "text", leftIcon, prefix }:
  { value: string; onChange?: (v: string) => void; placeholder?: string; invalid?: boolean; disabled?: boolean; readOnly?: boolean; type?: string; leftIcon?: ReactNode; prefix?: string }) {
  const input = (
    <input className="sx-input" value={value} type={type} placeholder={placeholder} disabled={disabled} readOnly={readOnly}
      data-invalid={invalid || undefined} onChange={(e) => onChange?.(e.target.value)} />
  );
  if (leftIcon) return <span className="sx-adorn"><span className="sx-adorn-l">{leftIcon}</span>{input}</span>;
  if (prefix) return <span className="sx-adorn"><span className="sx-adorn-pfx">{prefix}</span>{input}</span>;
  return input;
}

/* ═══════════════════════════ Floating-label field ══════════════════════════
   The approved LabelInput behaviour (components/ui/LabelInput), adapted to .sx:
   the label starts in the placeholder position and lifts onto the top border on
   focus or when filled. A real <label htmlFor> keeps the accessible name even
   though it's visually inside. Required is a quiet neutral marker (not red);
   optional is a muted suffix. Crisp border focus, no halo. */
export function SxFloatField({
  label, value, onChange, type = "text", required, optional, help, error, prefix, multiline, disabled, readOnly, rows = 3,
}: {
  label: string; value: string; onChange?: (v: string) => void; type?: string;
  required?: boolean; optional?: boolean; help?: string; error?: string | null;
  prefix?: string; multiline?: boolean; disabled?: boolean; readOnly?: boolean; rows?: number;
}) {
  const id = useId();
  const [focused, setFocused] = useState(false);
  const [reveal, setReveal] = useState(false);
  const isPw = type === "password";
  // date/time inputs show their own format text, so keep the label lifted to
  // avoid it overlapping the native placeholder.
  const lifted = focused || (value ?? "").length > 0 || !!prefix || type === "date" || type === "time";
  const common = {
    id, value, disabled, readOnly, required,
    "data-invalid": error ? true : undefined,
    onFocus: () => setFocused(true), onBlur: () => setFocused(false),
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange?.(e.target.value),
  };
  return (
    <div className="sx-field">
      <div className="sx-ff" data-lifted={lifted} data-focused={focused} data-invalid={!!error} data-disabled={disabled} data-prefix={!!prefix} data-ta={multiline || undefined}>
        {prefix && <span className="sx-ff-prefix">{prefix}</span>}
        {multiline
          ? <textarea {...common} className="sx-input sx-ta" rows={rows} />
          : <input {...common} className="sx-input" type={isPw ? (reveal ? "text" : "password") : type} style={isPw ? { paddingRight: 36 } : undefined} />}
        <label htmlFor={id} className="sx-ff-label">
          {label}
          {required && <span className="sx-ff-req" aria-hidden>*</span>}
          {optional && !lifted ? null : optional && <span className="sx-ff-opt">optional</span>}
        </label>
        {isPw && (
          <button type="button" className="sx-ff-ricon sx-focusable" aria-label={reveal ? "Hide password" : "Show password"} onClick={() => setReveal((r) => !r)}>
            {reveal ? <EyeSlash size={16} /> : <Eye size={16} />}
          </button>
        )}
      </div>
      <div className="sx-msg-row">
        <AnimatePresence mode="wait" initial={false}>
          {error
            ? <motion.span key="e" className="sx-err-msg" initial={{ opacity: 0, y: -2 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: DUR.fast }}><Warning size={12} weight="fill" /> {error}</motion.span>
            : help ? <span className="sx-help">{help}</span> : null}
        </AnimatePresence>
      </div>
    </div>
  );
}

/* A tiny toast surface used by the feedback section + playgrounds. */
export function SxToast({ kind, title, desc }: { kind: "success" | "error" | "info"; title: string; desc?: string }) {
  const color = kind === "success" ? "var(--sx-ok)" : kind === "error" ? "var(--sx-err)" : "var(--sx-info)";
  const Icon = kind === "success" ? Check : kind === "error" ? Warning : CaretDown;
  return (
    <motion.div className="sx-soft" style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "11px 13px", minWidth: 260, maxWidth: 340 }}
      initial={{ opacity: 0, y: 10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6, scale: 0.98 }} transition={SPRING.surface} layout>
      <span style={{ color, marginTop: 1 }}><Icon size={16} weight={kind === "info" ? "regular" : "fill"} /></span>
      <div style={{ minWidth: 0 }}>
        <div className="sx-body" style={{ fontWeight: 540 }}>{title}</div>
        {desc && <div className="sx-meta" style={{ marginTop: 1 }}>{desc}</div>}
      </div>
    </motion.div>
  );
}
