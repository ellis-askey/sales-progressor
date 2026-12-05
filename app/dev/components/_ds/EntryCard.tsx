"use client";
// A single canonical component entry. This is ARCHITECTURE, not content: it
// renders whatever a reviewed ComponentEntry carries (live preview, variants,
// states, discovered sources, and the collapsed "Existing Behaviour &
// Exceptions" record). No entries exist yet, so this renders nothing in the
// workspace today — it's the shape waiting to be filled, one component at a
// time, by review.

import { useState } from "react";
import type { ComponentEntry, EntryVariant, EntryState } from "./registry";
import { STATUS_META, CONFORMANCE_META } from "./registry";

export function StatusBadge({ status }: { status: ComponentEntry["status"] }) {
  const meta = STATUS_META[status];
  return <span className="ds-badge" data-tone={meta.tone}>{meta.label}</span>;
}

/** Conformance chip — a FILLED chip, deliberately distinct from the outline
 *  status chip, so "Canonical" never reads as "Approved". The two axes sit side
 *  by side and are read independently. */
export function ConformanceBadge({ conformance }: { conformance: NonNullable<ComponentEntry["conformance"]> }) {
  const meta = CONFORMANCE_META[conformance];
  return <span className="ds-badge ds-conf" data-tone={meta.tone}>{meta.label}</span>;
}

/** A variant / state chip that surfaces its OWN status + conformance when it
 *  carries them (a discovered alternative beneath an entry), so it never looks
 *  approved just because its parent is. Intrinsic variants (no status) stay plain. */
function VariantChip({ item, step, active, onClick }: { item: EntryVariant | EntryState; step: boolean; active: boolean; onClick: () => void }) {
  const tags = (item.status || item.conformance) ? (
    <span className="ds-chip-tags">
      {item.status && <span className="ds-chip-tag" data-tone={STATUS_META[item.status].tone} title="Review status">{STATUS_META[item.status].label}</span>}
      {item.conformance && <span className="ds-chip-tag ds-chip-tag-conf" data-tone={CONFORMANCE_META[item.conformance].tone} title="Conformance">{CONFORMANCE_META[item.conformance].label}</span>}
    </span>
  ) : null;
  const inner = <>{item.label}{tags}</>;
  return step
    ? <button type="button" className="ds-chip" data-step data-active={active} onClick={onClick}>{inner}</button>
    : <span className="ds-chip">{inner}</span>;
}

function ExceptionsSection({ entry }: { entry: ComponentEntry }) {
  const [open, setOpen] = useState(false);
  const items = entry.exceptions ?? [];
  if (items.length === 0) return null;
  return (
    <div className="ds-exceptions" data-open={open}>
      <button type="button" className="ds-exceptions-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="ds-chevron" aria-hidden="true">›</span>
        Existing behaviour &amp; exceptions
        <span className="ds-exceptions-count">{items.length}</span>
      </button>
      {open && (
        <ul className="ds-exceptions-body">
          {items.map((ex, i) => (
            <li key={i}>
              <div className="ds-exceptions-title">
                {ex.title}
                {ex.scope && <span className="ds-exceptions-scope" data-scope={ex.scope}>{ex.scope}</span>}
              </div>
              <p className="ds-exceptions-detail">{ex.detail}</p>
              {ex.source && <code className="ds-exceptions-source">{ex.source}</code>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function EntryCard({ entry, theme }: { entry: ComponentEntry; theme: "light" | "dark" }) {
  // Stepping: any variant OR state that carries its own render becomes a clickable
  // step that drives the preview. Variants and states step INDEPENDENTLY — both
  // lines stay interactive at once (giving one a render no longer disables the
  // other). Composite keys (`v:`/`s:`) keep a variant id from clashing with a
  // state id. Chips without a render stay descriptive labels (no dead controls).
  const stepItems = [
    ...(entry.variants ?? []).filter((v) => v.render).map((v) => ({ key: `v:${v.id}`, render: v.render! })),
    ...(entry.states ?? []).filter((s) => s.render).map((s) => ({ key: `s:${s.id}`, render: s.render! })),
  ];
  const [activeKey, setActiveKey] = useState<string | null>(stepItems[0]?.key ?? null);

  const activeRender = stepItems.find((i) => i.key === activeKey)?.render;
  const preview = activeRender ? activeRender({ theme }) : entry.render ? entry.render({ theme }) : null;

  return (
    <article className="ds-entry">
      <header className="ds-entry-head">
        <div className="ds-entry-id">
          <h3>{entry.name}</h3>
          <StatusBadge status={entry.status} />
          {entry.conformance && <ConformanceBadge conformance={entry.conformance} />}
        </div>
        {entry.summary && <p className="ds-entry-summary">{entry.summary}</p>}
      </header>

      <div className="ds-entry-preview">
        {preview ?? <span className="ds-preview-pending">Canonical preview added on approval</span>}
      </div>

      {(entry.variants?.length || entry.states?.length) ? (
        <div className="ds-entry-meta">
          {entry.variants?.length ? (
            <div className="ds-chipline">
              <span className="ds-chipline-label">Variants</span>
              {entry.variants.map((v) => (
                <VariantChip key={v.id} item={v} step={!!v.render} active={activeKey === `v:${v.id}`} onClick={() => setActiveKey(`v:${v.id}`)} />
              ))}
            </div>
          ) : null}
          {entry.states?.length ? (
            <div className="ds-chipline">
              <span className="ds-chipline-label">States</span>
              {entry.states.map((s) => (
                <VariantChip key={s.id} item={s} step={!!s.render} active={activeKey === `s:${s.id}`} onClick={() => setActiveKey(`s:${s.id}`)} />
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {entry.sources?.length ? (
        <div className="ds-entry-sources">
          <span className="ds-chipline-label">Found in</span>
          <ul>{entry.sources.map((s, i) => <li key={i}><code>{s.path}</code>{s.note && <span> — {s.note}</span>}</li>)}</ul>
        </div>
      ) : null}

      <ExceptionsSection entry={entry} />
    </article>
  );
}
