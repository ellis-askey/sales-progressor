"use client";

import { useState, useTransition, useEffect } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { saveAgentFeeAction } from "@/app/actions/transactions";
import { Button } from "@/components/arc/button/button";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import { GlassTabs } from "@/app/dev/futureglass/liquid-glass/glass-tabs";
import { PriceInput } from "@/components/ui/PriceInput";
import { ScrollFade } from "@/components/ui/ScrollFade";
import { LinkArrow } from "@/components/ui/LinkArrow";
import { Popover } from "@/components/ui/Popover";
import { usePortalTheme } from "@/lib/agent/use-portal-theme";
import { SheetBandHeader, SHEET_BAND_STYLE } from "@/components/ui/SheetHeader";

type Props = {
  id: string;
  propertyAddress: string;
  ownerLine: string | null;
  awaitingAssignment?: boolean;
  txBasePath: string;
  futureGlass?: boolean;
  canEdit?: boolean;
  preview?: { save: () => Promise<void>; openFile: () => void };
};

export function MissingFeeRow({ id, propertyAddress, ownerLine, awaitingAssignment = false, txBasePath, futureGlass = false, canEdit = true, preview }: Props) {
  const router = useRouter();
  const feedback = useShellFeedback();
  const { theme, isNight } = usePortalTheme();
  // `open` + the bottom sheet are mobile-only; the desktop popover is owned by
  // the Popover primitive.
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [feeType, setFeeType] = useState<"amount" | "percent">("amount");
  const [amountPence, setAmountPence] = useState<number | null>(null);
  const [percentStr, setPercentStr] = useState("");
  const [vat, setVat] = useState<"exclusive" | "inclusive">("exclusive");
  const [error, setError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setMounted(true);
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  function reset() {
    setFeeType("amount");
    setAmountPence(null);
    setPercentStr("");
    setVat("exclusive");
    setError(null);
  }

  function closeSheet() {
    setOpen(false);
    reset();
  }

  const canSave = feeType === "amount" ? amountPence != null : !!percentStr && !isNaN(parseFloat(percentStr));

  const toggleBtn = (type: "amount" | "percent", label: string) => (
    <button
      onClick={() => setFeeType(type)}
      className={`flex-1 py-1 text-xs rounded border transition-colors ${
        feeType === type
          ? "bg-blue-50 border-blue-300 text-blue-700"
          : "border-white/30 text-slate-900/50 bg-white/30"
      }`}
    >
      {label}
    </button>
  );

  // Shared form — each surface passes how to close itself (desktop Popover's
  // close(), mobile sheet's closeSheet()). Save closes on success.
  function feeForm(onClose: () => void) {
    function handleSave() {
      if (!canSave) return;
      const amount = feeType === "amount" ? amountPence : null;
      const percent = feeType === "percent" ? parseFloat(percentStr) : null;
      setError(null);
      const operation = futureGlass ? feedback.publish({ kind: "pending", title: "Saving fee" }) : null;
      startTransition(async () => {
        try {
          if (preview) await preview.save();
          else await saveAgentFeeAction({
            transactionId: id,
            agentFeeAmount: amount,
            agentFeePercent: percent,
            agentFeeIsVatInclusive: vat === "inclusive",
          });
          onClose();
          setDismissed(true);
          operation?.succeed("Fee saved");
          if (!preview) router.refresh();
        } catch {
          setError("Failed to save. Try again.");
          operation?.fail("Fee could not be saved", "Your entries are still available to retry.");
        }
      });
    }
    return (
      <div className="space-y-2">
        {futureGlass ? <GlassTabs futureGlass size="sm" aria-label="Fee format" value={feeType} onValueChange={setFeeType}
          options={[{ value: "amount", label: "Fixed £" }, { value: "percent", label: "%" }]} /> : <div className="flex gap-1.5">
          {toggleBtn("amount", "Fixed £")}
          {toggleBtn("percent", "%")}
        </div>}

        {feeType === "amount" ? (
          <PriceInput value={amountPence} onChange={setAmountPence} size="sm" placeholder="1,500" />
        ) : (
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              value={percentStr}
              onChange={(e) => setPercentStr(e.target.value)}
              placeholder="e.g. 1.5"
              inputMode="decimal"
              className="glass-input w-full px-2 py-1 text-sm"
            />
            <span className="text-xs text-slate-900/50 flex-shrink-0">%</span>
          </div>
        )}

        <select
          value={vat}
          onChange={(e) => setVat(e.target.value as "exclusive" | "inclusive")}
          className="glass-input w-full px-2 py-1 text-xs"
        >
          <option value="exclusive">+ VAT</option>
          <option value="inclusive">Inc VAT</option>
        </select>

        {error && <p className="text-xs text-red-500">{error}</p>}

        {futureGlass ? <div className="flex gap-2 pt-0.5">
          <Button type="button" size="sm" onClick={handleSave} disabled={isPending || !canSave}>{isPending ? "Saving" : "Save fee"}</Button>
          <Button type="button" size="sm" variant="ghost" onClick={onClose}>Cancel</Button>
        </div> : <div className="flex gap-2 pt-0.5">
          <button
            onClick={handleSave}
            disabled={isPending || !canSave}
            className="flex-1 py-1.5 text-xs font-semibold agent-btn-color-primary rounded-xl transition-colors disabled:opacity-40"
          >
            {isPending ? "…" : "Save"}
          </button>
          <button
            onClick={onClose}
            className="flex-1 py-1.5 text-xs text-slate-900/50 hover:text-slate-900/80 glass-subtle rounded-xl"
          >
            Cancel
          </button>
        </div>}
      </div>
    );
  }

  if (dismissed) return null;

  return (
    <div className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:py-[11px] sm:gap-4">
      {/* Address + owner */}
      <div style={{ minWidth: 0 }}>
        <p style={{ margin: 0, fontSize: 13, fontWeight: 500, color: "var(--agent-text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {propertyAddress}
        </p>
        {ownerLine && (
          <p style={{ margin: "2px 0 0", fontSize: 11, color: awaitingAssignment ? "var(--agent-warning)" : "var(--agent-text-muted)" }}>
            {ownerLine}
          </p>
        )}
      </div>

      {/* Actions */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexShrink: 0 }}>
        {/* Set fee — desktop is a Popover, mobile opens a bottom sheet */}
        {canEdit && (isMobile && !futureGlass ? (
          <button
            onClick={() => { reset(); setOpen(true); }}
            style={{ fontSize: 12, fontWeight: 600, color: "var(--agent-coral-deep)", background: "none", border: "none", cursor: "pointer", padding: "6px 0", minHeight: 36, display: "flex", alignItems: "center" }}
          >
            Set fee <LinkArrow />
          </button>
        ) : (
          <Popover
            preset="popover"
            bare={!futureGlass}
            placement="top-end"
            width={230}
            trigger={
              <button
                onClick={reset}
                style={{ fontSize: 12, fontWeight: 600, color: "var(--agent-coral-deep)", background: "none", border: "none", cursor: "pointer", padding: "6px 0", minHeight: 36, display: "flex", alignItems: "center" }}
              >
                Set fee <LinkArrow />
              </button>
            }
          >
            {(close) => (
              <>
                {futureGlass ? <h3 className="px-3 pt-3 font-semibold">Set agent fee</h3> : <div style={{ ...SHEET_BAND_STYLE, padding: "12px 14px" }}>
                  <SheetBandHeader kicker="Fee" title="Set agent fee" />
                </div>}
                <div style={{ padding: 14 }}>
                  {feeForm(close)}
                </div>
              </>
            )}
          </Popover>
        ))}

        {/* View file — secondary */}
        {preview ? <Button type="button" variant="ghost" size="sm" onClick={preview.openFile}>View file</Button> : <Link
          href={`${txBasePath}/${id}`}
          style={{ fontSize: 12, color: "var(--agent-text-muted)", textDecoration: "none", padding: "6px 0", minHeight: 36, display: "flex", alignItems: "center" }}
        >
          View file <LinkArrow />
        </Link>}
      </div>

      {/* Mobile bottom sheet */}
      {mounted && open && isMobile && createPortal(
        <div
          data-theme={theme} data-night={isNight ? "" : undefined}
          style={{ position: "fixed", inset: 0, zIndex: 50, background: "rgba(0,0,0,0.40)" }}
          onClick={closeSheet}
        >
          <div
            style={{
              position: "absolute", bottom: 0, left: 0, right: 0,
              background: "white", borderRadius: "20px 20px 0 0",
              maxHeight: "80vh", overflow: "hidden", display: "flex", flexDirection: "column",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ ...SHEET_BAND_STYLE, padding: "12px 24px 14px" }}>
              <div style={{ width: 40, height: 4, borderRadius: 2, background: "rgba(255,255,255,0.6)", margin: "0 auto 12px" }} />
              <SheetBandHeader kicker="Fee" title="Set agent fee" subtitle={propertyAddress} />
            </div>
            <ScrollFade style={{ padding: "16px 24px 36px", flex: 1, minHeight: 0 }}>
              {feeForm(closeSheet)}
            </ScrollFade>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
