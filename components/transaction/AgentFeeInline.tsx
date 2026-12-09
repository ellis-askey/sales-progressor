"use client";

// Inline agent-fee editor for the Fees card. Shows the fee as a normal row with
// a pencil on hover; click opens the editor in place (Fixed £ / Percentage %,
// the amount, and + VAT / Inc VAT), matching the old drawer. Saves via
// saveAgentFeeAction (which logs the change server-side). The other fees on the
// card stay read-only — they derive from the chosen partner + Partners config.

import { useState } from "react";
import { NumericFormat } from "react-number-format";
import { PencilSimple } from "@phosphor-icons/react";
import { PriceInput } from "@/components/ui/PriceInput";
import { SegmentedSwitch } from "@/components/ui/SegmentedSwitch";
import { Button } from "@/components/ui/Button";
import { formatFee } from "@/lib/services/fees";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import { saveAgentFeeAction } from "@/app/actions/transactions";

export type FeeEdit = {
  transactionId: string;
  agentFeeAmount: number | null;
  agentFeePercent: number | null;
  agentFeeIsVatInclusive: boolean;
};

export function AgentFeeInline({
  transactionId,
  agentFeeAmount,
  agentFeePercent,
  agentFeeIsVatInclusive,
  purchasePrice,
  defaultEditing = false,
  onDone,
  previewSave,
  completionFeedback,
  label = "Agent fee",
}: {
  transactionId: string;
  agentFeeAmount: number | null;
  agentFeePercent: number | null;
  agentFeeIsVatInclusive: boolean | null;
  purchasePrice: number | null;
  // Start open (skip the display row) and call onDone on save/cancel — used when
  // the editor is hosted in a popup (e.g. the Completions "Add fee" modal).
  defaultEditing?: boolean;
  onDone?: () => void;
  previewSave?: (input: FeeEdit) => void;
  completionFeedback?: boolean;
  // Row/editor caption. Internal staff see "Agent fee" (default); agencies see
  // "Your commission" (the Completions panel passes this).
  label?: string;
}) {
  const feedback = useShellFeedback();
  const [editing, setEditing] = useState(defaultEditing);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [feeType, setFeeType] = useState<"amount" | "percent">(agentFeePercent ? "percent" : "amount");
  const [amount, setAmount] = useState<number | null>(agentFeeAmount);
  const [percent, setPercent] = useState(agentFeePercent ? String(Number(agentFeePercent).toFixed(2)) : "");
  const [vat, setVat] = useState<"inclusive" | "exclusive">(agentFeeIsVatInclusive ? "inclusive" : "exclusive");

  const displayValue = agentFeeAmount
    ? `${formatFee(agentFeeAmount)}${agentFeeIsVatInclusive === false ? " + VAT" : agentFeeIsVatInclusive === true ? " inc VAT" : ""}`
    : agentFeePercent
      ? `${Number(agentFeePercent).toFixed(2)}%${agentFeeIsVatInclusive === false ? " + VAT" : ""}${purchasePrice ? ` = ${formatFee(Math.round(purchasePrice * Number(agentFeePercent) / 100))}` : ""}`
      : "Not set";

  function open() {
    setFeeType(agentFeePercent ? "percent" : "amount");
    setAmount(agentFeeAmount);
    setPercent(agentFeePercent ? String(Number(agentFeePercent).toFixed(2)) : "");
    setVat(agentFeeIsVatInclusive ? "inclusive" : "exclusive");
    setError(null);
    setEditing(true);
  }

  async function save() {
    if (saving) return;
    setSaving(true);
    const operation = completionFeedback ? feedback.publish({ title: "Saving fee" }) : undefined;
    setError(null);
    const nextAmount = feeType === "amount" ? amount : null;
    const nextPercent = feeType === "percent" ? (parseFloat(percent || "0") || null) : null;
    try {
      const update: FeeEdit = {
        transactionId,
        agentFeeAmount: nextAmount,
        agentFeePercent: nextPercent,
        agentFeeIsVatInclusive: vat === "inclusive",
      };
      if (previewSave) previewSave(update);
      else await saveAgentFeeAction(update);
      operation?.succeed("Fee saved");
      setEditing(false);
      onDone?.();
      // Phase 4 (2026-09-18, PERF-03): no client refresh — the action
      // revalidates the file page; its response carries the re-render.
    } catch (err) {
      operation?.fail("Could not save fee", "Check the fee details and try again.");
      setError(err instanceof Error ? err.message : "Couldn't save the fee");
    } finally {
      setSaving(false);
    }
  }

  if (!editing) {
    return (
      <button
        type="button"
        onClick={open}
        className="group"
        style={{
          display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12,
          padding: "4px 0", width: "100%", background: "none", border: "none", cursor: "pointer",
          textAlign: "left", font: "inherit",
        }}
      >
        <span style={{ fontSize: 12, color: "var(--agent-text-muted)" }}>{label}</span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
          <PencilSimple size={11} weight="regular" className="opacity-0 group-hover:opacity-100 transition-opacity" style={{ color: "var(--agent-text-muted)", flexShrink: 0 }} />
          <span style={{ fontSize: 12, fontWeight: 600, color: "var(--agent-text-primary)", fontVariantNumeric: "tabular-nums" }}>{displayValue}</span>
        </span>
      </button>
    );
  }

  return (
    <div style={{ padding: "1px 0" }}>
      <p style={{ fontSize: 12, color: "var(--agent-text-muted)", marginBottom: 6 }}>{label}</p>
      <div style={{ marginBottom: 6 }}>
        <SegmentedSwitch
          size="sm"
          fullWidth
          ariaLabel="Fee type"
          value={feeType}
          onChange={setFeeType}
          options={[{ id: "amount", label: "Fixed £" }, { id: "percent", label: "Percentage %" }]}
        />
      </div>
      {/* Both branches use the same NumericFormat + glass-input sizing so the
          field height never jumps between Fixed (£ prefix) and Percentage
          (% suffix); placeholders read as £1,500 / 1.5%. */}
      {feeType === "amount" ? (
        <PriceInput value={amount} onChange={setAmount} size="sm" className="w-full agent-focus" placeholder="1,500" disabled={saving} />
      ) : (
        <NumericFormat
          value={percent}
          onValueChange={({ value }) => setPercent(value)}
          suffix="%"
          decimalScale={2}
          allowNegative={false}
          placeholder="1.5%"
          inputMode="decimal"
          disabled={saving}
          className="glass-input px-2 py-1 text-sm w-full agent-focus"
        />
      )}
      <div style={{ marginTop: 6 }}>
        <SegmentedSwitch
          size="sm"
          fullWidth
          ariaLabel="VAT treatment"
          value={vat}
          onChange={setVat}
          options={[{ id: "exclusive", label: "+ VAT" }, { id: "inclusive", label: "Inc. VAT" }]}
        />
      </div>
      {/* Cancel left, Save right — matches the step-confirm button order.
          Cancel is the canonical secondary Button; Save keeps the
          agent-btn-color-primary escape hatch (this editor is also hosted in
          the Completions "Add fee" modal, where that class defeats cascade
          pollution). */}
      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
        <Button variant="secondary" size="sm" onClick={() => { setEditing(false); onDone?.(); }} disabled={saving} className="flex-1">
          Cancel
        </Button>
        <button onClick={save} disabled={saving} className="flex-1 py-2 rounded-xl agent-btn-color-primary text-xs font-semibold transition-colors disabled:opacity-40">
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
      {error && <p className="text-xs text-red-500 mt-2">{error}</p>}
    </div>
  );
}
