"use client";

// PageKit — the shared page scaffolding every preview page is built from. Thin
// wrappers over the .pk-* classes (which read the .sx tokens) plus the shared
// formatters. One contract: a page title looks the same on the Hub, the file and
// settings; a status pill means the same everywhere; money and dates format once.

import type { ReactNode, CSSProperties } from "react";
import { motion } from "motion/react";
import { House, CaretRight } from "@phosphor-icons/react";
import type { PropertyFile, RiskLevel, Tone } from "../data/fixtures";
import { AGENTS } from "../data/fixtures";
import { SPRING } from "../../studio/motion";
import { usePreview } from "../state/preview-context";

type BtnVariant = "primary" | "secondary" | "tertiary" | "text" | "danger" | "glass";
const BTN_CLS: Record<BtnVariant, string> = {
  primary: "sx-btn-pri", secondary: "sx-btn-sec", tertiary: "sx-btn-ter", text: "sx-btn-text", danger: "sx-btn-danger", glass: "sx-btn-glass",
};

// PxBtn — a plain-click button with the exact .sx button look + press physics.
// Companion to SxButton (which is reserved for async run-lifecycle actions).
export function PxBtn({ variant = "secondary", size = "md", icon, iconRight, onClick, disabled, full, className = "", children, title, type = "button" }: {
  variant?: BtnVariant; size?: "sm" | "md" | "lg"; icon?: ReactNode; iconRight?: ReactNode;
  onClick?: () => void; disabled?: boolean; full?: boolean; className?: string; children?: ReactNode; title?: string; type?: "button" | "submit";
}) {
  const { motionLevel } = usePreview();
  return (
    <motion.button
      type={type} className={`sx-btn ${BTN_CLS[variant]} ${className}`} data-size={size} data-icon={!children ? "only" : undefined}
      onClick={onClick} disabled={disabled} title={title} aria-disabled={disabled || undefined}
      whileTap={disabled || motionLevel === "reduced" ? undefined : { scale: size === "lg" ? 0.985 : 0.97 }}
      transition={SPRING.press} style={{ width: full ? "100%" : undefined }}
    >
      {icon}{children && <span>{children}</span>}{iconRight}
    </motion.button>
  );
}

export const fmtGBP = (pence: number, max = 0) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: max }).format(pence / 100);

export const fmtGBPk = (pence: number) => {
  const n = pence / 100;
  if (n >= 1_000_000) return `£${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 2)}m`;
  if (n >= 1000) return `£${Math.round(n / 1000)}k`;
  return fmtGBP(pence);
};

const T0 = Date.parse("2026-12-07T09:00:00.000Z");
export function fmtDate(iso?: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
export function fmtRelative(iso?: string | null) {
  if (!iso) return "—";
  const diff = Math.round((Date.parse(iso) - T0) / 86400000);
  if (diff === 0) return "today";
  if (diff === 1) return "tomorrow";
  if (diff === -1) return "yesterday";
  if (diff < 0) return `${-diff} days ago`;
  return `in ${diff} days`;
}

export const riskTone = (r: RiskLevel): Tone =>
  r === "at_risk" ? "risk" : r === "gone_quiet" ? "risk" : r === "watch" ? "warn" : "ok";
export const riskLabel = (r: RiskLevel) =>
  r === "at_risk" ? "At risk" : r === "gone_quiet" ? "Gone quiet" : r === "watch" ? "Watch" : "On track";

export const agentById = (id?: string | null) => AGENTS.find((a) => a.id === id);

export function PkPageHead({ eyebrow, title, sub, actions }: { eyebrow?: string; title: string; sub?: string; actions?: ReactNode }) {
  return (
    <div className="pk-head">
      <div style={{ minWidth: 0 }}>
        {eyebrow && <div className="pk-eyebrow">{eyebrow}</div>}
        <h1 className="pk-h1">{title}</h1>
        {sub && <p className="pk-sub">{sub}</p>}
      </div>
      {actions && <div className="pk-head-actions">{actions}</div>}
    </div>
  );
}

export function PkSection({ title, note, action, children }: { title?: string; note?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="pk-section">
      {(title || action) && (
        <div className="pk-section-head">
          <div style={{ display: "flex", alignItems: "baseline", gap: 10, minWidth: 0 }}>
            {title && <h2 className="pk-section-title">{title}</h2>}
            {note && <span className="pk-section-note">{note}</span>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function PkCard({ pad, soft, className = "", style, children }: { pad?: boolean; soft?: boolean; className?: string; style?: CSSProperties; children: ReactNode }) {
  return <div className={`pk-card${pad ? " pad" : ""}${soft ? " soft" : ""}${className ? " " + className : ""}`} style={style}>{children}</div>;
}

export function PkCardHead({ title, action }: { title: ReactNode; action?: ReactNode }) {
  return <div className="pk-card-head"><div className="pk-card-title">{title}</div>{action}</div>;
}

export function PkStat({ value, label, delta }: { value: ReactNode; label: string; delta?: { dir: "up" | "down"; text: string } }) {
  return (
    <div className="pk-stat">
      <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
        <span className="pk-stat-num">{value}</span>
        {delta && <span className="pk-delta" data-dir={delta.dir}>{delta.dir === "up" ? "▲" : "▼"} {delta.text}</span>}
      </div>
      <span className="pk-stat-label">{label}</span>
    </div>
  );
}

export type PillTone = Tone | "attn";
export function PkPill({ tone, children }: { tone: PillTone; children: ReactNode }) {
  return <span className="pk-pill" data-tone={tone}>{children}</span>;
}

export function PkThumb({ hue, size = 46 }: { hue: number; size?: number }) {
  return (
    <span className="pk-thumb" style={{ width: size, height: size, ["--h" as string]: hue } as CSSProperties}>
      <House size={size * 0.42} weight="fill" />
    </span>
  );
}

export function PkJourney({ progress }: { progress: number }) {
  const segs = 6;
  const filled = Math.round((progress / 100) * segs);
  return (
    <div className="pk-journey" aria-label={`${progress}% complete`}>
      {Array.from({ length: segs }).map((_, i) => (
        <i key={i} data-on={i < filled} data-cur={i === filled - 1} />
      ))}
    </div>
  );
}

export function PkAvatar({ id, size = 26 }: { id?: string | null; size?: number }) {
  const a = agentById(id);
  if (!a) return null;
  return <span className="pk-av" title={a.name} style={{ width: size, height: size, background: a.colour, fontSize: size * 0.4 }}>{a.initials}</span>;
}

export function PkAvatars({ ids }: { ids: (string | null | undefined)[] }) {
  const list = ids.filter(Boolean) as string[];
  return <span className="pk-avs">{list.map((id) => <PkAvatar key={id} id={id} />)}</span>;
}

export function PkEmpty({ icon, title, desc, action }: { icon: ReactNode; title: string; desc?: string; action?: ReactNode }) {
  return (
    <div className="pk-empty">
      <div className="pk-empty-ic">{icon}</div>
      <div className="pk-empty-t">{title}</div>
      {desc && <p className="pk-empty-d">{desc}</p>}
      {action}
    </div>
  );
}

export function PkCrumb({ parts }: { parts: string[] }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--sx-text-2)", fontSize: 12.5, flexWrap: "wrap" }}>
      {parts.map((p, i) => (
        <span key={i} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          {i > 0 && <CaretRight size={11} style={{ opacity: 0.5 }} />}
          <span style={{ color: i === parts.length - 1 ? "var(--sx-text)" : undefined, fontWeight: i === parts.length - 1 ? 540 : 440 }}>{p}</span>
        </span>
      ))}
    </div>
  );
}

export function addressOf(f: PropertyFile) {
  return { line1: f.line1, meta: `${f.town} ${f.postcode}` };
}
