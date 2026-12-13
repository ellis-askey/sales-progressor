"use client";

// Research intake view (Business OS Batch 3A) — Prospects → Research.
// The research UNIVERSE: Dot's structured output lands here for screening and
// campaign preparation. Nothing in this view touches the active pipeline —
// a researched agency only becomes a prospect on first confirmed outreach or
// an explicit manual promotion. CC dark utilitarian styling (Law 9).

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Preview = {
  contentHash: string;
  alreadyImported: boolean;
  totals: {
    rows: number; valid: number; invalid: number;
    duplicatesInFile: number; duplicatesExisting: number;
    customerMatches: number; archivedMatches: number; suppressedMatches: number;
    eligible: number; ineligible: number; unknownEligibility: number;
  };
  errors: Array<{ rowIndex: number; error: string }>;
};

type Overview = {
  totals: { contacts: number; eligible: number; ineligible: number; unknown: number; promoted: number; excluded: number };
  batches: Array<{ id: string; fileName: string; createdAt: string | Date; totalRows: number; importedRows: number; skippedRows: number }>;
};

export function ResearchIntake({ overview }: { overview: Overview }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState<"preview" | "commit" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ imported: number; skipped: number; resumed: boolean; alreadyImported: boolean } | null>(null);

  // Vercel caps request bodies at 4.5MB (§7): split big files CLIENT-SIDE into
  // row-complete parts (~3MB each, header repeated). Each part is its own
  // idempotent batch; duplicates across parts resolve server-side at commit.
  const PART_BYTES = 3_000_000;
  function splitIntoParts(content: string): string[] {
    if (new Blob([content]).size <= PART_BYTES) return [content];
    const lines = content.split(/\r?\n/);
    const header = lines[0];
    const parts: string[] = [];
    let current: string[] = [header];
    let size = header.length + 1;
    for (let i = 1; i < lines.length; i++) {
      const l = lines[i];
      if (size + l.length + 1 > PART_BYTES && current.length > 1) {
        parts.push(current.join("\n"));
        current = [header];
        size = header.length + 1;
      }
      current.push(l);
      size += l.length + 1;
    }
    if (current.length > 1) parts.push(current.join("\n"));
    return parts;
  }

  const [parts, setParts] = useState<string[]>([]);
  const [progress, setProgress] = useState<string | null>(null);

  async function post(mode: "preview" | "commit", name: string, content: string) {
    const res = await fetch("/api/command/research-import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode, fileName: name, text: content }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? `${mode} failed (${res.status})`);
    return res.json();
  }

  function addTotals(a: Preview["totals"], b: Preview["totals"]): Preview["totals"] {
    const out = { ...a };
    (Object.keys(out) as Array<keyof Preview["totals"]>).forEach((k) => { out[k] = a[k] + b[k]; });
    return out;
  }

  async function onFile(f: File | null) {
    setError(null); setPreview(null); setDone(null); setProgress(null);
    if (!f) return;
    setFileName(f.name);
    const content = await f.text();
    const split = splitIntoParts(content);
    setParts(split);
    setText(content);
    setBusy("preview");
    try {
      let agg: Preview | null = null;
      for (let i = 0; i < split.length; i++) {
        if (split.length > 1) setProgress(`Validating part ${i + 1} of ${split.length}…`);
        const p: Preview = await post("preview", f.name, split[i]);
        agg = agg
          ? { ...p, totals: addTotals(agg.totals, p.totals), errors: [...agg.errors, ...p.errors].slice(0, 100), alreadyImported: agg.alreadyImported && p.alreadyImported }
          : p;
      }
      setPreview(agg);
      if (split.length > 1) setProgress(`${split.length} parts ready (duplicates across parts resolve at import).`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Preview failed");
    } finally {
      setBusy(null);
    }
  }

  async function commit() {
    if (!text || !fileName) return;
    setBusy("commit"); setError(null);
    try {
      let imported = 0, skipped = 0, resumed = false, alreadyImported = true;
      for (let i = 0; i < parts.length; i++) {
        if (parts.length > 1) setProgress(`Importing part ${i + 1} of ${parts.length}…`);
        const name = parts.length > 1 ? `${fileName} (part ${i + 1}/${parts.length})` : fileName;
        const r = await post("commit", name, parts[i]);
        imported += r.imported; skipped += r.skipped;
        resumed = resumed || r.resumed;
        alreadyImported = alreadyImported && r.alreadyImported;
      }
      setDone({ imported, skipped, resumed, alreadyImported });
      setProgress(null);
      setPreview(null); setText(null); setFileName(null); setParts([]);
      if (fileRef.current) fileRef.current.value = "";
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import failed — re-selecting the same file safely resumes (nothing duplicates)");
    } finally {
      setBusy(null);
    }
  }

  const t = preview?.totals;

  return (
    <div className="space-y-6">
      <div className="border border-neutral-800 rounded-xl bg-neutral-900 p-5 space-y-3">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h2 className="text-sm font-medium text-neutral-200">Research universe</h2>
            <p className="text-[12px] text-neutral-500 mt-0.5 max-w-xl leading-relaxed">
              Structured research (Dot&rsquo;s list) lands here for screening — it is NOT the active pipeline.
              An agency only becomes a prospect when first contacted or manually promoted, so these counts
              never touch acquisition metrics.
            </p>
          </div>
          <a
            href="/api/command/research-import?template=1"
            className="text-[12px] px-3 py-1.5 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800 whitespace-nowrap"
          >
            Download CSV template
          </a>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
          {([
            ["Researched", overview.totals.contacts],
            ["Eligible", overview.totals.eligible],
            ["Ineligible", overview.totals.ineligible],
            ["Unknown", overview.totals.unknown],
            ["Promoted", overview.totals.promoted],
            ["Excluded", overview.totals.excluded],
          ] as const).map(([label, value]) => (
            <div key={label} className="bg-neutral-950/60 border border-neutral-800 rounded-lg px-3 py-2">
              <div className="text-[10px] uppercase tracking-wider text-neutral-500">{label}</div>
              <div className="text-lg text-neutral-200 tabular-nums">{value}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="border border-neutral-800 rounded-xl bg-neutral-900 p-5 space-y-4">
        <h2 className="text-sm font-medium text-neutral-200">Import a research file</h2>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,text/csv"
          disabled={busy !== null}
          onChange={(e) => onFile(e.target.files?.[0] ?? null)}
          className="block text-[12px] text-neutral-400 file:mr-3 file:px-3 file:py-1.5 file:rounded-lg file:border file:border-neutral-700 file:bg-neutral-800 file:text-neutral-200 file:text-[12px] file:cursor-pointer hover:file:bg-neutral-700"
          aria-label="Select research CSV file"
        />
        {busy === "preview" && <p className="text-[12px] text-neutral-500">{progress ?? "Validating and screening…"}</p>}
        {busy === "commit" && progress && <p className="text-[12px] text-neutral-500">{progress}</p>}
        {!busy && progress && <p className="text-[12px] text-neutral-500">{progress}</p>}
        {error && (
          <p className="text-[12px] text-red-400 border border-red-900 bg-red-950/30 rounded-lg px-3 py-2">{error}</p>
        )}

        {preview && t && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-[12px]">
              <PreviewStat label="Rows" value={t.rows} />
              <PreviewStat label="Valid" value={t.valid} good />
              <PreviewStat label="Invalid" value={t.invalid} bad={t.invalid > 0} />
              <PreviewStat label="Duplicates (file)" value={t.duplicatesInFile} />
              <PreviewStat label="Already researched" value={t.duplicatesExisting} />
              <PreviewStat label="Existing customers" value={t.customerMatches} bad={t.customerMatches > 0} />
              <PreviewStat label="Archived matches" value={t.archivedMatches} />
              <PreviewStat label="Suppressed" value={t.suppressedMatches} bad={t.suppressedMatches > 0} />
              <PreviewStat label="Eligible" value={t.eligible} good />
              <PreviewStat label="Ineligible" value={t.ineligible} />
              <PreviewStat label="Eligibility unknown" value={t.unknownEligibility} />
            </div>
            {preview.alreadyImported && (
              <p className="text-[12px] text-amber-400">
                This exact file was imported before — confirming again is safe (it completes any missing rows, never duplicates).
              </p>
            )}
            {preview.errors.length > 0 && (
              <div className="border border-neutral-800 rounded-lg overflow-hidden">
                <div className="px-3 py-2 bg-neutral-950/60 text-[11px] uppercase tracking-wider text-neutral-500">
                  Row errors (first {preview.errors.length})
                </div>
                <ul className="divide-y divide-neutral-800 max-h-48 overflow-y-auto">
                  {preview.errors.map((e, i) => (
                    <li key={i} className="px-3 py-1.5 text-[12px] text-neutral-400">
                      <span className="font-mono text-neutral-500">row {e.rowIndex}</span> — {e.error}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex items-center gap-3">
              <button
                onClick={commit}
                disabled={busy !== null}
                className="text-[12px] px-4 py-2 rounded-lg bg-[#2563eb] text-white hover:bg-[#1d4ed8] disabled:opacity-50"
              >
                {busy === "commit" ? "Importing…" : `Confirm import (${t.valid + t.duplicatesExisting} rows)`}
              </button>
              <p className="text-[11px] text-neutral-600">
                Importing stores research only — no prospects created, no campaigns, no emails.
              </p>
            </div>
          </div>
        )}

        {done && (
          <div className="border border-emerald-900 bg-emerald-950/20 rounded-lg px-3 py-2 text-[12px] text-emerald-400">
            {done.alreadyImported
              ? "Already fully imported — nothing new to add."
              : `Imported ${done.imported} row${done.imported === 1 ? "" : "s"}${done.resumed ? " (completed an earlier partial import)" : ""}; ${done.skipped} skipped (invalid or duplicate).`}
          </div>
        )}
      </div>

      <div className="border border-neutral-800 rounded-xl bg-neutral-900 overflow-hidden">
        <div className="px-5 py-3 border-b border-neutral-800">
          <h2 className="text-sm font-medium text-neutral-200">Import history</h2>
        </div>
        {overview.batches.length === 0 ? (
          <p className="px-5 py-4 text-[12px] text-neutral-600">No research imported yet. Download the template, hand it to Dot, and import the result here.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[12px] min-w-[520px]">
              <thead>
                <tr className="bg-neutral-950/60 text-[10px] uppercase tracking-wider text-neutral-500">
                  <th className="text-left px-5 py-2">File</th>
                  <th className="text-right px-4 py-2">Rows</th>
                  <th className="text-right px-4 py-2">Imported</th>
                  <th className="text-right px-4 py-2">Skipped</th>
                  <th className="text-right px-5 py-2">When</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800">
                {overview.batches.map((b) => (
                  <tr key={b.id}>
                    <td className="px-5 py-2 text-neutral-300 truncate max-w-[220px]">{b.fileName}</td>
                    <td className="px-4 py-2 text-right text-neutral-400 tabular-nums">{b.totalRows}</td>
                    <td className="px-4 py-2 text-right text-neutral-400 tabular-nums">{b.importedRows}</td>
                    <td className="px-4 py-2 text-right text-neutral-500 tabular-nums">{b.skippedRows}</td>
                    <td className="px-5 py-2 text-right text-neutral-500 whitespace-nowrap">
                      {new Date(b.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function PreviewStat({ label, value, good, bad }: { label: string; value: number; good?: boolean; bad?: boolean }) {
  return (
    <div className={`border rounded-lg px-3 py-1.5 ${bad ? "border-red-900 bg-red-950/20" : good ? "border-emerald-900 bg-emerald-950/20" : "border-neutral-800 bg-neutral-950/60"}`}>
      <div className="text-[10px] uppercase tracking-wider text-neutral-500">{label}</div>
      <div className={`tabular-nums ${bad ? "text-red-400" : good ? "text-emerald-400" : "text-neutral-300"}`}>{value}</div>
    </div>
  );
}
