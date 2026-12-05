"use client";

// Icon reference catalogue for the /dev/components workspace (critique #254):
// every library icon used across the app, each with a short plain-English note of
// where it's found. The data is NOT re-derived here — it reuses the audited
// INVENTORY from the Icon Lab (app/dev/icon-lab/data), which already records each
// icon's semantic category plus file/usage counts and a sample of the files it
// appears in. Glyphs are rendered from the Lab's generated name→component maps
// (PH / LU), so this stays a thin, honest view over the existing audit rather
// than a parallel source of truth.

import { useMemo, useState } from "react";
import { INVENTORY, AUDIT_META, type IconCategory } from "@/app/dev/icon-lab/data/inventory.generated";
import { PH, LU } from "@/app/dev/icon-lab/data/glyphMap.generated";

// Category order + a one-line, plain-English sense of where each group lives.
const CATEGORY_ORDER: { id: IconCategory; label: string; blurb: string }[] = [
  { id: "navigation",     label: "Navigation",     blurb: "Carets, arrows and chevrons: menus, tabs, back links and disclosure across the app." },
  { id: "actions",        label: "Actions",        blurb: "Buttons and controls: close, add, edit, copy, confirm and the like." },
  { id: "statuses",       label: "Statuses",       blurb: "State and feedback: ticks, warnings, info and progress indicators." },
  { id: "communications", label: "Communications", blurb: "Email, WhatsApp, calls and notes, across the comms log, compose and chase surfaces." },
  { id: "people",         label: "People",         blurb: "Clients, agents and teams: avatars, contacts and roster screens." },
  { id: "property",       label: "Property",       blurb: "Houses, keys and locations, across files, chains and the map surfaces." },
  { id: "milestones",     label: "Milestones",     blurb: "Steps and the transaction timeline, in the milestone engine UI." },
  { id: "documents",      label: "Documents",      blurb: "Files, packs and forms: contract packs, uploads and paperwork." },
  { id: "money",          label: "Money",          blurb: "Fees, billing and payments: invoices, deposits and the money surfaces." },
  { id: "tasks",          label: "Tasks",          blurb: "To-dos, reminders and the work queue." },
  { id: "settings",       label: "Settings",       blurb: "Configuration, toggles and account, across settings and preferences screens." },
];

function palette(theme: "light" | "dark") {
  return theme === "dark"
    ? { text: "#e5e7eb", muted: "#9ca3af", faint: "#6b7280", border: "rgba(255,255,255,0.10)", tile: "rgba(255,255,255,0.03)", tileHover: "rgba(255,255,255,0.06)", accent: "#FF6B4A" }
    : { text: "#1f2937", muted: "#6b7280", faint: "#9ca3af", border: "rgba(0,0,0,0.08)", tile: "rgba(0,0,0,0.015)", tileHover: "rgba(0,0,0,0.04)", accent: "#FF6B4A" };
}

export function IconCatalog({ theme }: { theme: "light" | "dark" }) {
  const c = palette(theme);
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState<string | null>(null);

  const q = query.trim().toLowerCase();
  const groups = useMemo(() => {
    return CATEGORY_ORDER.map((cat) => {
      const icons = INVENTORY
        .filter((ic) => ic.category === cat.id)
        .filter((ic) => !q || ic.name.toLowerCase().includes(q) || cat.label.toLowerCase().includes(q))
        .sort((a, b) => b.usages - a.usages);
      return { ...cat, icons };
    }).filter((g) => g.icons.length > 0);
  }, [q]);

  const shown = groups.reduce((n, g) => n + g.icons.length, 0);

  function copyName(name: string) {
    try {
      navigator.clipboard?.writeText(name);
      setCopied(name);
      window.setTimeout(() => setCopied((cur) => (cur === name ? null : cur)), 1200);
    } catch { /* clipboard blocked — ignore */ }
  }

  return (
    <div style={{ color: c.text, fontSize: 13 }}>
      <style>{`
        .icat-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; }
        .icat-tile { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; padding: 12px; border-radius: 10px; border: 1px solid ${c.border}; background: ${c.tile}; cursor: pointer; transition: background-color .14s ease, border-color .14s ease, transform .14s ease; text-align: left; }
        .icat-tile:hover { background: ${c.tileHover}; border-color: ${c.accent}; transform: translateY(-1px); }
        .icat-name { font-size: 12px; font-weight: 600; word-break: break-word; line-height: 1.25; }
        .icat-meta { font-size: 10.5px; color: ${c.faint}; }
      `}</style>

      {/* Intro + audit provenance */}
      <p style={{ margin: "0 0 4px", color: c.muted, lineHeight: 1.5 }}>
        Every library icon used across the app, grouped by where it lives. {AUDIT_META.uniqueLibraryIcons} icons
        ({AUDIT_META.phosphor} Phosphor, {AUDIT_META.lucide} Lucide) across ~{AUDIT_META.approxUsages} usages.
      </p>
      <p style={{ margin: "0 0 14px", color: c.faint, fontSize: 11 }}>
        Audited snapshot of {AUDIT_META.filesScanned} files (agent app + shared components). Hover a tile for the
        files it appears in; click to copy its name.
      </p>

      {/* Search */}
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search icons by name or area…"
        style={{
          width: "100%", maxWidth: 360, marginBottom: 18, padding: "8px 12px", fontSize: 13,
          borderRadius: 8, border: `1px solid ${c.border}`, background: c.tile, color: c.text, outline: "none",
        }}
      />
      {q && <span style={{ marginLeft: 10, color: c.muted, fontSize: 12 }}>{shown} match{shown === 1 ? "" : "es"}</span>}

      {groups.map((g) => (
        <section key={g.id} style={{ marginBottom: 26 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 2 }}>
            <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>{g.label}</h3>
            <span style={{ color: c.faint, fontSize: 11 }}>{g.icons.length}</span>
          </div>
          <p style={{ margin: "0 0 10px", color: c.muted, fontSize: 11.5, lineHeight: 1.45 }}>{g.blurb}</p>
          <div className="icat-grid">
            {g.icons.map((ic) => {
              const Glyph = ic.lib === "lucide" ? LU[ic.name] : PH[ic.name];
              const where = `${ic.fileCount} file${ic.fileCount === 1 ? "" : "s"} · ${ic.usages} use${ic.usages === 1 ? "" : "s"}`;
              const title = `${ic.name} · ${g.label}\nUsed in ${where}:\n${ic.files.slice(0, 8).join("\n")}${ic.files.length > 8 ? "\n…" : ""}`;
              return (
                <button key={`${ic.lib}:${ic.name}`} className="icat-tile" title={title} onClick={() => copyName(ic.name)}>
                  <span style={{ color: c.text, display: "flex", height: 24, alignItems: "center" }}>
                    {Glyph ? <Glyph size={22} /> : <span style={{ fontSize: 11, color: c.faint }}>?</span>}
                  </span>
                  <span className="icat-name">{copied === ic.name ? "Copied" : ic.name}</span>
                  <span className="icat-meta">{where}{ic.lib === "lucide" ? " · Lucide" : ""}</span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
