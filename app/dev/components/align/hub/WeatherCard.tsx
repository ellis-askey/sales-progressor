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
import { Sun, Moon, CloudSun, CloudMoon, Cloud, CloudFog, CloudRain, CloudSnow, CloudLightning, Drop, Wind, ArrowUp, ArrowDown, MapPinSimple, PencilSimple } from "@phosphor-icons/react";
import type { WeatherKind, WeatherViewState, CurrentWeather, ForecastDay } from "./weather-types";
import { WEATHER_ATTRIBUTION } from "./weather-types";
import { PromptEmpty } from "./states";
import { LabelInput } from "@/components/ui/LabelInput";
import { isLikelyPostcode } from "@/lib/weather/postcode";

export type SaveLocation = (postcode: string | null) => Promise<{ ok: boolean; error?: string }>;

function GlyphFor({ kind, isDay = true, size = 24 }: { kind: WeatherKind; isDay?: boolean; size?: number }) {
  const common = { size, weight: "fill" as const, "aria-hidden": true };
  switch (kind) {
    case "clear": return isDay ? <Sun {...common} /> : <Moon {...common} />;
    case "partly": return isDay ? <CloudSun {...common} /> : <CloudMoon {...common} />;
    case "cloudy": return <Cloud {...common} />;
    case "fog": return <CloudFog {...common} />;
    case "rain": return <CloudRain {...common} />;
    case "snow": return <CloudSnow {...common} />;
    case "thunder": return <CloudLightning {...common} />;
  }
}

export function WeatherIcon({ kind, isDay = true, size = 24 }: { kind: WeatherKind; isDay?: boolean; size?: number }) {
  return <span className="hw-wx-ic" data-kind={kind} aria-hidden><GlyphFor kind={kind} isDay={isDay} size={size} /></span>;
}

const roundC = (n: number) => `${Math.round(n)}°`;

function CurrentWeatherCard({ c, locationLabel, stale, since, onEdit }: { c: CurrentWeather; locationLabel: string; stale?: boolean; since?: string; onEdit?: () => void }) {
  return (
    <section className="hw-card fg-surface hw-wx-current" aria-label={`Current weather in ${locationLabel}`}>
      <div className="hw-wx-top">
        <span className="hw-wx-loc"><MapPinSimple size={13} weight="fill" aria-hidden /> {locationLabel}</span>
        <span className="hw-wx-top-r">
          {stale && <span className="hw-wx-stale" title={`Last updated ${since ?? "a while ago"}`}>Last known</span>}
          {onEdit && <button type="button" className="hw-icbtn hw-icbtn-sm" aria-label="Change postcode" title="Change postcode" onClick={onEdit}><PencilSimple size={14} /></button>}
        </span>
      </div>
      <div className="hw-wx-hero">
        <WeatherIcon kind={c.kind} isDay={c.isDay} size={46} />
        <div className="hw-wx-temp">{roundC(c.tempC)}</div>
      </div>
      <div className="hw-wx-cond">{c.conditionText}</div>
      <div className="hw-wx-meta">
        <span className="hw-wx-m hw-wx-hi"><ArrowUp size={12} weight="bold" aria-hidden />{roundC(c.highC)}<span className="sr-only"> high</span></span>
        <span className="hw-wx-m hw-wx-lo"><ArrowDown size={12} weight="bold" aria-hidden />{roundC(c.lowC)}<span className="sr-only"> low</span></span>
        <span className="hw-wx-m hw-wx-rain"><Drop size={13} weight="fill" aria-hidden />{c.rainChance}%<span className="sr-only"> chance of rain</span></span>
        <span className="hw-wx-m"><Wind size={13} aria-hidden />{Math.round(c.windMph)} mph</span>
      </div>
    </section>
  );
}

function ForecastCard({ days }: { days: ForecastDay[] }) {
  return (
    <section className="hw-card fg-surface hw-wx-fc" aria-label="Coming days">
      <div className="hw-wx-fc-rows">
        {days.map((d) => (
          <div className="hw-wx-fc-row" key={d.dateISO}>
            <span className="hw-wx-fc-day">{d.label}</span>
            <WeatherIcon kind={d.kind} size={18} />
            <span className="hw-wx-fc-cond">{d.conditionText}</span>
            <span className="hw-wx-fc-temps"><b>{roundC(d.maxC)}</b><span className="hw-wx-fc-min">{roundC(d.minC)}</span></span>
          </div>
        ))}
      </div>
      <a className="hw-wx-attr" href={WEATHER_ATTRIBUTION.href} target="_blank" rel="noreferrer noopener">{WEATHER_ATTRIBUTION.label}</a>
    </section>
  );
}

function WeatherSkeleton() {
  return (
    <>
      <section className="hw-card fg-surface hw-wx-current" aria-hidden>
        <div className="hw-wx-top"><span className="hw-sk hw-sk-town" /></div>
        <div className="hw-wx-hero"><span className="hw-sk" style={{ width: 46, height: 46, borderRadius: 12 }} /><span className="hw-sk" style={{ width: 86, height: 40 }} /></div>
        <span className="hw-sk hw-sk-why" style={{ marginTop: 8 }} />
        <div className="hw-wx-meta"><span className="hw-sk hw-sk-status" /><span className="hw-sk hw-sk-status" /><span className="hw-sk hw-sk-status" /></div>
      </section>
      <section className="hw-card fg-surface hw-wx-fc" aria-hidden>
        <div className="hw-wx-fc-rows">{[0, 1, 2].map((i) => <div className="hw-wx-fc-row" key={i}><span className="hw-sk hw-sk-town" /><span className="hw-sk hw-sk-temps" /></div>)}</div>
      </section>
    </>
  );
}

function WeatherNote({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <section className="hw-card fg-surface hw-wx-note" role="note">
      <span className="hw-wx-note-ic">{icon}</span>
      <div className="hw-wx-note-t">{title}</div>
      <div className="hw-wx-note-s">{body}</div>
    </section>
  );
}

// Inline postcode editor — canonical floating-label input. Enter saves, Escape cancels.
function LocationEditor({ initial, onSave, onCancel, canClear }: { initial: string; onSave: SaveLocation; onCancel: () => void; canClear: boolean }) {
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
          if (e.key === "Enter") { e.preventDefault(); if (valid && !busy) commit(trimmed); }
          if (e.key === "Escape") { e.preventDefault(); onCancel(); }
        }}
      >
        <LabelInput field="Postcode" label="Postcode" value={value} onChange={(e) => { setValue(e.target.value); setError(null); }} fullWidth autoFocus inputMode="text" autoCapitalize="characters" maxLength={8} />
        {error && <p className="hw-wx-edit-err" role="alert">{error}</p>}
        <div className="hw-wx-edit-foot">
          <button type="button" className="hw-btn hw-btn-ghost" disabled={busy} onClick={onCancel}>Cancel</button>
          {canClear && <button type="button" className="hw-btn hw-btn-ghost" disabled={busy} onClick={() => commit(null)}>Clear</button>}
          <button type="button" className="hw-btn hw-btn-primary" disabled={!valid || busy} onClick={() => commit(trimmed)}>{busy ? "Saving…" : "Save"}</button>
        </div>
      </div>
    </section>
  );
}

export function WeatherColumn({ state, onSaveLocation, currentPostcode }: { state: WeatherViewState; onSaveLocation?: SaveLocation; currentPostcode?: string | null }) {
  const [editing, setEditing] = useState(false);
  const [awaiting, setAwaiting] = useState(false);
  const settled = state.status === "ok" || state.status === "stale" || state.status === "error" || state.status === "not-configured";
  // clear the post-save skeleton once real data (or a definitive state) arrives
  useEffect(() => { if (settled) setAwaiting(false); }, [settled, state.status]);

  const save: SaveLocation = async (pc) => {
    const r = onSaveLocation ? await onSaveLocation(pc) : { ok: false, error: "Saving isn't available here." };
    if (r.ok) { setEditing(false); setAwaiting(true); }
    return r;
  };

  return (
    <div className="hw-wx-col">
      {editing && onSaveLocation ? (
        <LocationEditor initial={currentPostcode ?? ""} onSave={save} onCancel={() => setEditing(false)} canClear={!!currentPostcode} />
      ) : awaiting || state.status === "loading" ? (
        <WeatherSkeleton />
      ) : state.status === "error" ? (
        <WeatherNote icon={<Cloud size={22} weight="fill" aria-hidden />} title="Weather unavailable" body="We couldn't reach the weather service. We'll try again shortly." />
      ) : state.status === "not-configured" ? (
        <WeatherNote icon={<Cloud size={22} weight="fill" aria-hidden />} title="Weather coming soon" body="The weather service isn't connected yet." />
      ) : state.status === "no-location" ? (
        <section className="hw-card fg-surface">
          <PromptEmpty icon={<MapPinSimple size={22} weight="fill" aria-hidden />} heading="Set your weather location" text="See the forecast for your area." actionLabel="Add postcode" onAction={() => onSaveLocation && setEditing(true)} />
        </section>
      ) : (
        <>
          <CurrentWeatherCard c={state.data.current} locationLabel={state.data.locationLabel} stale={state.status === "stale"} since={state.status === "stale" ? state.since : undefined} onEdit={onSaveLocation ? () => setEditing(true) : undefined} />
          <ForecastCard days={state.data.forecast} />
        </>
      )}
    </div>
  );
}
