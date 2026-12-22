"use client";

// states.tsx — the reusable card states. PositiveEmpty is a new canonical variant of
// the empty state: it keeps the empty-state structure (icon tile + heading + line) but
// communicates a quiet sense of accomplishment (restrained green, a subtle pop-in) —
// distinct from a STANDARD empty (no data yet), FILTERED empty, ERROR and LOADING. A
// failed/incomplete request shows the ERROR state, never PositiveEmpty. The skeleton
// mirrors the real row anatomy and reveals with the blur-cascade.

import type { ReactNode } from "react";
import { CheckCircle, WarningCircle } from "@phosphor-icons/react";

export const EMPTY_COPY = {
  reminders: { t: "You're all caught up", s: "Nothing needs your attention right now." },
  surveys: { t: "All up to date", s: "No surveys need confirming." },
  enquiries: { t: "All up to date", s: "No enquiries need chasing." },
  unassigned: { t: "All files assigned", s: "No files are waiting to be assigned." },
} as const;

export function PositiveEmptyIcon() {
  return <span className="hw-pempty-ic" aria-hidden="true"><CheckCircle size={22} weight="fill" /></span>;
}

function CardEmpty({ heading, text, icon }: { heading: string; text: string; icon?: ReactNode }) {
  return (
    <div className="hw-pempty" role="status">
      {icon ? <span className="hw-pempty-ic" data-neutral aria-hidden="true">{icon}</span> : <PositiveEmptyIcon />}
      <div className="hw-pempty-t">{heading}</div>
      <div className="hw-pempty-s">{text}</div>
    </div>
  );
}

export function PositiveEmpty({ heading, text }: { heading: string; text: string }) {
  return <CardEmpty heading={heading} text={text} />;
}

export function NeutralCardEmpty({ heading, text, icon }: { heading: string; text: string; icon: ReactNode }) {
  return <CardEmpty heading={heading} text={text} icon={icon} />;
}

export function NeutralEmpty({ text, heading, icon }: { text: string; heading?: string; icon?: ReactNode }) {
  if (heading) return <CompactEmpty tone="neutral" icon={icon} heading={heading} text={text} />;
  return <div className="hw-empty"><span className="hw-empty-dot" /> {text}</div>;
}

// CompactEmpty — the small canonical empty for secondary cards that must stay present
// when empty without creating a large void (e.g. the four secondary Reminders buckets).
// Same anatomy as PositiveEmpty (subtle-material icon tile + heading + line) at reduced
// size. Neutral by default; `tone="positive"` for a quiet sense of accomplishment. A
// failed/partial load uses ErrorState, never this.
export function CompactEmpty({ icon, heading, text, tone = "neutral" }: { icon: ReactNode; heading: string; text: string; tone?: "neutral" | "positive" }) {
  return (
    <div className="hw-cempty" role="status">
      <span className="hw-cempty-ic" data-neutral={tone === "neutral" || undefined}>{icon}</span>
      <div className="hw-cempty-t">{heading}</div>
      <div className="hw-cempty-s">{text}</div>
    </div>
  );
}

// PromptEmpty — the canonical empty state that invites an action (e.g. "no location
// set yet — add one"). Same anatomy as the other empties (neutral icon tile + heading
// + line) with a canonical quiet action beneath. Distinct from PositiveEmpty (success)
// and never shown on a load failure.
export function PromptEmpty({ icon, heading, text, actionLabel, onAction }: { icon: ReactNode; heading: string; text: string; actionLabel: string; onAction: () => void }) {
  return (
    <div className="hw-pempty" role="status">
      <span className="hw-pempty-ic" data-neutral>{icon}</span>
      <div className="hw-pempty-t">{heading}</div>
      <div className="hw-pempty-s">{text}</div>
      <button type="button" className="hw-quiet" data-t="coral" style={{ marginTop: 8 }} onClick={onAction}>{actionLabel}</button>
    </div>
  );
}

export function ErrorState({ onRetry }: { onRetry?: () => void }) {
  return (
    <div className="hw-error hw-reveal" role="alert">
      <span className="hw-error-ic"><WarningCircle size={22} weight="fill" /></span>
      <div className="hw-error-t">We couldn&rsquo;t load this</div>
      <div className="hw-error-s">Something went wrong fetching the latest.{onRetry ? "" : " Try again shortly."}</div>
      {onRetry && <button className="hw-quiet" style={{ marginTop: 6 }} onClick={onRetry}>Retry</button>}
    </div>
  );
}

// Skeleton mirrors the revised row anatomy: property (address + town) · requirement
// (outstanding line + urgency beneath) · action. Same grid, so it reveals into place.
export function RowSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="hw-rows">
      {Array.from({ length: rows }).map((_, i) => (
        <div className="hw-row hw-skel" data-first={i === 0 || undefined} key={i}>
          <div className="hw-row-main">
            <span className="hw-prop"><span className="hw-sk hw-sk-l1" /><span className="hw-sk hw-sk-town" /></span>
            <span className="hw-req"><span className="hw-sk hw-sk-why" /><span className="hw-sk hw-sk-status" style={{ marginTop: 4 }} /></span>
            <span className="hw-sk hw-sk-act" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function DiaryRowSkeleton({ rows = 2 }: { rows?: number }) {
  return (
    <div className="hw-rows" role="status" aria-label="Loading today’s diary">
      {Array.from({ length: rows }, (_, i) => (
        <div className="hw-row hw-skel" data-first={i === 0 || undefined} key={i} aria-hidden>
          <div className="hw-row-main">
            <span className="hw-prop">
              <span className="hw-sk hw-sk-photo" />
              <span className="hw-sk-addr"><span className="hw-sk hw-sk-l1" /><span className="hw-sk hw-sk-town" /></span>
            </span>
            <span className="hw-diary-status hw-sk hw-sk-status" />
            <span className="hw-actions"><span className="hw-sk hw-sk-act" /><span className="hw-sk hw-sk-menu" /></span>
          </div>
        </div>
      ))}
    </div>
  );
}
