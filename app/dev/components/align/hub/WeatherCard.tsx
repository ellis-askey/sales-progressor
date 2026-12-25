"use client";

// WeatherCard — the Hub weather column: a dominant current-conditions card above a
// compact coming-days card. Pure presentation fed a WeatherViewState (fixtures in the
// dev inspector, the WeatherAPI adapter on the Hub). Location is configured INLINE on
// the card — no settings page, drawer or modal:
//   • Unset → a canonical prompt empty ("Set your weather location" / "Add postcode").
//   • "Add postcode" / the discreet "Change postcode" edit icon → a canonical
//     floating-label postcode input appears in place (Enter saves, Escape cancels,
//     autofocus, UK validation, pending + error, previous location retained on fail).
//   • On save → the canonical loading skeleton, then the genuine weather reveals.
// Icons are restrained Phosphor glyphs with a subtle, reduced-motion-aware animation.

import { useEffect, useRef, useState } from "react";
import { Cloud, MapPinSimple } from "@phosphor-icons/react";
import type { WeatherViewState } from "./weather-types";
import { WeatherDaySwitcher } from "./WeatherDaySwitcher";
import { PromptEmpty } from "./states";
import { Button } from "@/components/arc/button/button";
import { PostcodeInput } from "@/components/ui/PostcodeInput";
import { isLikelyPostcode } from "@/lib/weather/postcode";

export type SaveLocation = (postcode: string | null) => Promise<{ ok: boolean; error?: string }>;

// The post-save / loading skeleton mirrors the unified atmospheric card's anatomy
// (one tall card: top row, hero temp + glyph, meta, day selector) so the reveal
// into real weather lands in place with no layout jump.
function WeatherSkeleton() {
  return (
    <div className="wxs wxs-skeleton" aria-hidden data-paused="true">
      <div className="wxs-body">
        <div className="wxs-top"><span className="hw-sk hw-sk-town" /></div>
        <div className="wxs-hero" style={{ marginTop: 14 }}>
          <span className="hw-sk" style={{ width: 96, height: 52 }} />
          <span className="hw-sk" style={{ width: 56, height: 56, borderRadius: 14 }} />
        </div>
        <span className="hw-sk hw-sk-why" style={{ marginTop: 10 }} />
        <div className="wxs-meta"><span className="hw-sk hw-sk-status" /><span className="hw-sk hw-sk-status" /><span className="hw-sk hw-sk-status" /></div>
      </div>
      <div className="wxs-tabs" style={{ background: "rgba(255,255,255,0.14)" }}>
        {[0, 1, 2].map((i) => <span key={i} className="hw-sk" style={{ flex: 1, height: 46, borderRadius: 12 }} />)}
      </div>
    </div>
  );
}

function WeatherNote({ icon, title, body, onRetry }: { icon: React.ReactNode; title: string; body: string; onRetry?: () => void }) {
  return (
    <section className="hw-card fg-surface hw-wx-note hw-reveal" role="note">
      <span className="hw-wx-note-ic">{icon}</span>
      <div className="hw-wx-note-t">{title}</div>
      <div className="hw-wx-note-s">{body}</div>
      {onRetry && <button type="button" className="hw-more" onClick={onRetry}>Retry weather</button>}
    </section>
  );
}

// Inline postcode editor — canonical floating-label input. Enter saves, Escape cancels.
function LocationEditor({ initial, onSave, onCancel, canClear, setup = false }: { setup?: boolean; initial: string; onSave: SaveLocation; onCancel: () => void; canClear: boolean }) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const trimmed = value.trim();
  const valid = isLikelyPostcode(trimmed);

  async function commit(pc: string | null) {
    setError(null); setBusy(true);
    const r = await onSave(pc);
    setBusy(false);
    if (!r.ok) setError(r.error ?? "Couldn't save. Try again.");
  }

  return (
    <section className="hw-card fg-surface hw-wx-edit" aria-label="Set weather location">
      <div
        className="hw-wx-edit-body"
        onKeyDown={(e) => {
          if (e.key === "Enter" && e.target instanceof HTMLInputElement) { e.preventDefault(); if (valid && !busy) commit(trimmed); }
          if (!setup && e.key === "Escape" && !busy) { e.preventDefault(); onCancel(); }
        }}
      >
        {setup && <h3 className="hw-card-title">Local weather</h3>}
        <PostcodeInput value={value} onValueChange={(v) => { setValue(v); setError(null); }} fullWidth autoFocus={!setup} />
        {error && <p className="hw-wx-edit-err" role="alert">{error}</p>}
        <div className="hw-wx-edit-foot">
          {!setup && <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={onCancel}>Cancel</Button>}
          {canClear && <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => commit(null)}>Clear</Button>}
          <Button type="button" size="sm" disabled={!valid || busy} onClick={() => commit(trimmed)}>{busy ? "Saving…" : setup ? "Show forecast" : "Save"}</Button>
        </div>
      </div>
    </section>
  );
}

export function WeatherColumn({ state, onSaveLocation, currentPostcode, onRetry, inlineSetup = false }: { inlineSetup?: boolean; state: WeatherViewState; onSaveLocation?: SaveLocation; currentPostcode?: string | null; onRetry?: () => void }) {
  const [editing, setEditing] = useState(false);
  const column = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef(false);
  function closeEditor() {
    restoreFocus.current = true;
    setEditing(false);
  }
  const [awaiting, setAwaiting] = useState(false);
  const settled = state.status === "no-location" || state.status === "ok" || state.status === "stale" || state.status === "error" || state.status === "not-configured";
  // Clear the post-save skeleton once a fresh state ARRIVES. Depend on the state
  // object (not just status) so re-saving a postcode while already populated
  // (ok -> ok, new data) still clears it instead of hanging on the skeleton.
  useEffect(() => { if (settled) setAwaiting(false); }, [state, settled]);

  useEffect(() => {
    if (editing || awaiting || !restoreFocus.current) return;
    restoreFocus.current = false;
    const target = column.current?.querySelector<HTMLElement>("button[aria-label=\"Change postcode\"], .hw-pempty button, .hw-wx-note button");
    (target ?? column.current)?.focus();
  }, [editing, awaiting, state]);

  const save: SaveLocation = async (pc) => {
    const r = onSaveLocation ? await onSaveLocation(pc) : { ok: false, error: "Saving isn't available here." };
    if (r.ok) { closeEditor(); setAwaiting(true); }
    return r;
  };

  return (
    <div className="hw-wx-col" ref={column} tabIndex={-1}>
      {editing && onSaveLocation ? (
        <LocationEditor initial={currentPostcode ?? ""} onSave={save} onCancel={closeEditor} canClear={!!currentPostcode} />
      ) : awaiting || state.status === "loading" ? (
        <WeatherSkeleton />
      ) : state.status === "error" ? (
        <WeatherNote icon={<Cloud size={22} weight="fill" aria-hidden />} title="Weather unavailable" onRetry={onRetry} body="We couldn't reach the weather service. We'll try again shortly." />
      ) : state.status === "not-configured" ? (
        <WeatherNote icon={<Cloud size={22} weight="fill" aria-hidden />} title="Weather coming soon" body="The weather service isn't connected yet." />
      ) : state.status === "no-location" && inlineSetup && onSaveLocation ? (
        <LocationEditor setup initial="" onSave={save} onCancel={() => {}} canClear={false} />
      ) : state.status === "no-location" ? (
        <section className="hw-card fg-surface">
          <PromptEmpty icon={<MapPinSimple size={22} weight="fill" aria-hidden />} heading="Set your weather location" text="See the forecast for your area." actionLabel="Add postcode" onAction={() => onSaveLocation && setEditing(true)} />
        </section>
      ) : (
        <WeatherDaySwitcher
          data={state.data}
          stale={state.status === "stale"}
          since={state.status === "stale" ? state.since : undefined}
          onEdit={onSaveLocation ? () => setEditing(true) : undefined}
        />
      )}
    </div>
  );
}
