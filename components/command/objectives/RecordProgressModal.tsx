"use client";

import { useState, useTransition } from "react";
import type { ObjectiveView } from "@/lib/command/objectives/service";
import { recordProgressAction } from "@/app/command/(protected)/objectives/actions";
import { Modal, inputCls, labelCls, btnPrimary, btnSecondary } from "./parts";

// Manual measurement entry. Currency objectives are stored in PENCE, so the
// user types pounds and we convert on save. The value is APPENDED to history —
// it never overwrites a past measurement.

export function RecordProgressModal({
  objective,
  onClose,
  onSaved,
}: {
  objective: ObjectiveView;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const isCurrency = objective.unitKind === "currency_pence";
  const [value, setValue] = useState(
    String(isCurrency ? objective.current / 100 : objective.current),
  );
  const [note, setNote] = useState("");

  function submit() {
    setError(null);
    const num = Number(value);
    if (!Number.isFinite(num)) return setError("Enter a valid number.");
    const stored = isCurrency ? Math.round(num * 100) : num;
    start(async () => {
      const res = await recordProgressAction(objective.id, stored, note.trim() || null);
      if (res.ok) onSaved();
      else setError(res.error);
    });
  }

  return (
    <Modal
      title="Record progress"
      subtitle={objective.name}
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-lg border border-[#262626] bg-[#0d0d0d] px-3 py-2 text-[12px]">
          <span className="text-neutral-500">
            Current: <span className="text-neutral-200">{objective.currentFormatted}</span>
          </span>
          <span className="text-neutral-500">
            Target: <span className="text-neutral-200">{objective.targetFormatted}</span>
          </span>
        </div>

        <div>
          <label className={labelCls}>
            New value{isCurrency ? " (£)" : objective.unit ? ` (${objective.unit})` : ""}
          </label>
          <input
            type="number"
            className={inputCls}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            autoFocus
          />
        </div>

        <div>
          <label className={labelCls}>Note (optional)</label>
          <textarea
            className={inputCls}
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Context for this measurement"
          />
        </div>

        {error && <p className="text-[12px] text-red-400">{error}</p>}

        <div className="flex items-center justify-end gap-2">
          <button type="button" className={btnSecondary} onClick={onClose} disabled={pending}>
            Cancel
          </button>
          <button type="button" className={btnPrimary} onClick={submit} disabled={pending}>
            {pending ? "Saving…" : "Record"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
