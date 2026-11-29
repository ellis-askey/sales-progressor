"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Copy, Archive, ArchiveRestore, Loader2 } from "lucide-react";
import { CardEmpty } from "@/components/command/ui/primitives";
import { ScenarioEditor } from "./ScenarioEditor";
import { ForecastOutputs } from "./ForecastOutputs";
import { ScenarioComparison } from "./ScenarioComparison";
import {
  createScenarioAction,
  saveScenarioAction,
  duplicateScenarioAction,
  archiveScenarioAction,
  previewForecastAction,
} from "@/app/command/(protected)/forecasting/actions";
import type {
  ScenarioRecord,
  ScenarioPayload,
  ForecastView,
  SeedActuals,
} from "@/lib/command/forecasting/service";
import type { MonthlyAssumptions } from "@/lib/command/forecasting/engine";

const KIND_COLOR: Record<string, string> = {
  conservative: "#f59e0b",
  expected: "#2563eb",
  optimistic: "#10b981",
  custom: "#a855f7",
};

// A zeroed month, built client-side so this component never imports the engine
// (which would pull server-only pricing/prisma into the client bundle). The
// literal is type-checked against MonthlyAssumptions, so a new engine field
// surfaces here as a compile error rather than silently drifting.
function blankMonth(): MonthlyAssumptions {
  return {
    salesAgreed: 0,
    exchanges: 0,
    fallThroughRate: 0,
    avgExchangeFeePence: 0,
    progressionBusinesses: 0,
    progressorSeats: 0,
    perSaleCharges: 0,
    churnRate: 0,
    marketingSpendPence: 0,
    infraSpendPence: 0,
    salariesPence: 0,
    employerCostsPence: 0,
    otherOpexPence: 0,
    oneOffPence: 0,
    financingInPence: 0,
  };
}

function firstOfThisMonthIso(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}

function makeBlankPayload(): ScenarioPayload {
  const horizonMonths = 24;
  return {
    name: "New scenario",
    description: null,
    kind: "expected",
    startMonthIso: firstOfThisMonthIso(),
    horizonMonths,
    openingCashPence: 0,
    assumptions: Array.from({ length: horizonMonths }, blankMonth),
  };
}

function payloadFromRecord(rec: ScenarioRecord): ScenarioPayload {
  return {
    name: rec.name,
    description: rec.description,
    kind: rec.kind,
    startMonthIso: rec.startMonthIso,
    horizonMonths: rec.horizonMonths,
    openingCashPence: rec.openingCashPence,
    assumptions: rec.assumptions.map((m) => ({ ...m })),
  };
}

type Tab = "build" | "compare";

export function ForecastWorkspace({
  scenarios: scenariosProp,
  initialSelectedId,
  initialView,
  seed,
}: {
  scenarios: ScenarioRecord[];
  initialSelectedId: string | null;
  initialView: ForecastView | null;
  seed: SeedActuals;
}) {
  const router = useRouter();
  const [scenarios, setScenarios] = useState<ScenarioRecord[]>(scenariosProp);
  const [tab, setTab] = useState<Tab>("build");

  const initialRec = initialSelectedId
    ? scenariosProp.find((s) => s.id === initialSelectedId) ?? null
    : null;

  // selectedId null = an unsaved new scenario in the editor.
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId);
  const [draft, setDraft] = useState<ScenarioPayload | null>(
    initialRec ? payloadFromRecord(initialRec) : null,
  );
  const [view, setView] = useState<ForecastView | null>(initialView);
  const [error, setError] = useState<string | null>(null);

  const [saving, startSaving] = useTransition();
  const [listPending, startList] = useTransition();
  const [previewing, startPreview] = useTransition();

  // Keep the local list in step with server refreshes.
  useEffect(() => {
    setScenarios(scenariosProp);
  }, [scenariosProp]);

  const draftKey = useMemo(() => (draft ? JSON.stringify(draft) : ""), [draft]);

  const savedRec = selectedId ? scenarios.find((s) => s.id === selectedId) ?? null : null;
  const savedKey = savedRec ? JSON.stringify(payloadFromRecord(savedRec)) : null;
  const dirty = draft ? savedKey == null || savedKey !== draftKey : false;

  // Live recompute (debounced) whenever the draft changes.
  useEffect(() => {
    if (!draft) {
      setView(null);
      return;
    }
    const payload = draft;
    const t = setTimeout(() => {
      startPreview(async () => {
        const res = await previewForecastAction({
          startMonthIso: payload.startMonthIso,
          horizonMonths: payload.horizonMonths,
          openingCashPence: payload.openingCashPence,
          assumptions: payload.assumptions,
        });
        if (res.ok) {
          setView(res.view);
          setError(null);
        } else {
          setError(res.error);
        }
      });
    }, 450);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);

  function selectScenario(rec: ScenarioRecord) {
    setError(null);
    setSelectedId(rec.id);
    setDraft(payloadFromRecord(rec));
  }

  function newScenario() {
    setError(null);
    setSelectedId(null);
    setDraft(makeBlankPayload());
  }

  function handleSave() {
    if (!draft) return;
    startSaving(async () => {
      const res = selectedId
        ? await saveScenarioAction(selectedId, draft)
        : await createScenarioAction(draft);
      if (res.ok) {
        setSelectedId(res.id);
        setError(null);
        router.refresh();
      } else {
        setError(res.error);
      }
    });
  }

  function handleDuplicate(id: string) {
    startList(async () => {
      const res = await duplicateScenarioAction(id);
      if (res.ok) {
        setSelectedId(res.id);
        router.refresh();
      } else {
        setError(res.error);
      }
    });
  }

  function handleArchive(rec: ScenarioRecord) {
    startList(async () => {
      const res = await archiveScenarioAction(rec.id, !rec.archived);
      if (res.ok) {
        // Optimistic: reflect the flag locally until the refresh lands.
        setScenarios((cur) =>
          cur.map((s) => (s.id === rec.id ? { ...s, archived: !rec.archived } : s)),
        );
        router.refresh();
      } else {
        setError(res.error);
      }
    });
  }

  const sorted = [...scenarios].sort((a, b) => Number(a.archived) - Number(b.archived));

  return (
    <div className="space-y-5">
      {/* Tabs */}
      <div className="flex gap-1.5">
        {([
          { key: "build", label: "Build" },
          { key: "compare", label: "Compare" },
        ] as const).map((t) => {
          const on = t.key === tab;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`px-3 py-1.5 rounded-md text-[12px] font-medium border transition-colors ${
                on
                  ? "bg-blue-600/20 text-blue-300 border-blue-600/40"
                  : "bg-neutral-900 text-neutral-500 border-neutral-800 hover:text-neutral-300 hover:border-neutral-700"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-lg border border-red-900/60 bg-red-950/20 px-3.5 py-2.5 text-[13px] text-red-300">
          {error}
        </div>
      )}

      {tab === "compare" ? (
        <ScenarioComparison scenarios={scenarios} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
          {/* Scenario list */}
          <aside className="space-y-2">
            <button
              type="button"
              onClick={newScenario}
              className="w-full inline-flex items-center justify-center gap-1.5 bg-[#2563eb] hover:bg-[#1d4ed8] text-white rounded-md px-3 py-2 text-[13px] font-medium transition-colors"
            >
              <Plus size={14} /> New scenario
            </button>

            {sorted.length === 0 && selectedId === null && draft === null && (
              <CardEmpty>No scenarios yet. Create your first one.</CardEmpty>
            )}

            <div className="space-y-1.5">
              {selectedId === null && draft !== null && (
                <div className="rounded-lg border border-blue-600/40 bg-blue-600/10 px-3 py-2 text-[13px] text-blue-200">
                  {draft.name} <span className="text-[11px] text-blue-300/70">· unsaved</span>
                </div>
              )}
              {sorted.map((s) => {
                const on = s.id === selectedId;
                return (
                  <div
                    key={s.id}
                    className={`group rounded-lg border px-3 py-2 transition-colors ${
                      on
                        ? "border-blue-600/50 bg-blue-600/10"
                        : "border-[#262626] bg-[#111111] hover:border-[#383838]"
                    } ${s.archived ? "opacity-60" : ""}`}
                  >
                    <button
                      type="button"
                      onClick={() => selectScenario(s)}
                      className="flex w-full items-center gap-2 text-left"
                    >
                      <span
                        className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm"
                        style={{ background: KIND_COLOR[s.kind] ?? "#2563eb" }}
                      />
                      <span className="flex-1 truncate text-[13px] text-neutral-200">{s.name}</span>
                    </button>
                    <div className="mt-1.5 flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-wide text-neutral-600">
                        {s.kind} · {s.horizonMonths}m{s.archived ? " · archived" : ""}
                      </span>
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          title="Duplicate"
                          onClick={() => handleDuplicate(s.id)}
                          disabled={listPending}
                          className="rounded p-1 text-neutral-500 hover:text-neutral-200 hover:bg-[#1f1f1f] disabled:opacity-40"
                        >
                          <Copy size={13} />
                        </button>
                        <button
                          type="button"
                          title={s.archived ? "Unarchive" : "Archive"}
                          onClick={() => handleArchive(s)}
                          disabled={listPending}
                          className="rounded p-1 text-neutral-500 hover:text-neutral-200 hover:bg-[#1f1f1f] disabled:opacity-40"
                        >
                          {s.archived ? <ArchiveRestore size={13} /> : <Archive size={13} />}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>

          {/* Editor + outputs */}
          <div className="space-y-6">
            {draft ? (
              <>
                <ScenarioEditor
                  value={draft}
                  onChange={setDraft}
                  seed={seed}
                  saving={saving}
                  dirty={dirty}
                  onSave={handleSave}
                />
                <div className="flex items-center gap-2 text-[11px] text-neutral-600">
                  {previewing && <Loader2 size={12} className="animate-spin" />}
                  {previewing ? "Recalculating forecast…" : "Forecast updates live as you edit."}
                </div>
                {view ? (
                  <ForecastOutputs view={view} seed={seed} />
                ) : (
                  <CardEmpty>Enter some assumptions to see the forecast.</CardEmpty>
                )}
              </>
            ) : (
              <CardEmpty>Select a scenario on the left, or create a new one.</CardEmpty>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
