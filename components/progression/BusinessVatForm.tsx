"use client";

// components/progression/BusinessVatForm.tsx
//
// The "VAT" card on the owner's Business settings tab (audit C2b). Controls VAT on
// the invoices the business sends ITS clients: when registered, VAT is added on top
// of the rate-card fee and the VAT number prints on the invoice. Independent of what
// the business pays TSP. Owner-gated server-side by updateBusinessVatAction.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Receipt } from "@/components/icons/ph";
import { AccountCard } from "@/components/account/chrome/AccountCard";
import { useClientToast } from "./ClientFeedback";
import { updateBusinessVatAction } from "@/app/actions/progression-clients";

import { ClientSetting, SettingSwitch, useSettingSave } from "./ClientSetting";
import { useBusinessGlass } from "./ClientFeedback";
import {LabelInput} from "@/components/ui/LabelInput";
export function BusinessVatForm({demo=false,
  initialRegistered,
  initialVatNumber,
  initialRatePercent,
}: {demo?:boolean;
  initialRegistered: boolean;
  initialVatNumber: string;
  initialRatePercent: string; // e.g. "20"
}) {
  const glass=useBusinessGlass();
  const settings=useSettingSave(demo);
  const { toast } = useClientToast();
  const router = useRouter();
  const [registered, setRegistered] = useState(initialRegistered);
  const [vatNumber, setVatNumber] = useState(initialVatNumber);
  const [ratePercent, setRatePercent] = useState(initialRatePercent || "20");
  const [saving, setSaving] = useState(false);

  const dirty =
    registered !== initialRegistered ||
    vatNumber.trim() !== initialVatNumber.trim() ||
    (registered && ratePercent.trim() !== initialRatePercent.trim());
  const invalid = registered && (vatNumber.trim().length === 0 || !Number.isFinite(parseFloat(ratePercent)));
  const disabledSave = saving || !dirty || invalid;

  if(glass||demo)return <ClientSetting title="VAT settings" busy={saving} disabled={disabledSave || (registered && (!/^\d+(?:\.\d{1,2})?$/.test(ratePercent)||Number(ratePercent)>100||vatNumber.trim().length>30))} submit={async()=>{
    if(saving)return;
    setSaving(true);
    const ok=await settings.save(()=>updateBusinessVatAction(registered, vatNumber, ratePercent),"VAT settings saved");
    setSaving(false);
    if(ok&&!demo)router.refresh();
  }}>
    <SettingSwitch label="VAT registered" detail="Add VAT to client invoices and show your VAT number." checked={registered} disabled={saving} onChange={setRegistered}/>
    {registered&&<>
      <LabelInput fullWidth size="app" density="compact" label="VAT number" value={vatNumber} maxLength={30} locked={saving} onChange={e=>setVatNumber(e.target.value)}/>
      <LabelInput fullWidth size="app" density="compact" label="VAT rate (%)" inputMode="decimal" value={ratePercent} locked={saving} onChange={e=>setRatePercent(e.target.value)}/>
      {(!/^\d+(?:\.\d{1,2})?$/.test(ratePercent)||Number(ratePercent)>100)&&<p role="alert">Enter 0 to 100 with up to two decimal places.</p>}
    </>}
    {settings.notice}
  </ClientSetting>;

  async function handleSave() {
    if (invalid) return;
    setSaving(true);
    const res = await updateBusinessVatAction(registered, vatNumber, ratePercent);
    setSaving(false);
    if (res.ok) { toast.success("VAT settings saved"); router.refresh(); }
    else { toast.error(res.error); }
  }

  const fieldStyle: React.CSSProperties = {
    width: "100%", padding: "10px 12px", fontSize: 13.5, color: "#111827",
    background: "#fff", border: "0.5px solid rgba(0,0,0,0.16)", borderRadius: 8, outline: "none",
  };
  const labelStyle: React.CSSProperties = {
    display: "block", fontSize: 10, color: "#6b7280", textTransform: "uppercase",
    letterSpacing: 0.7, fontWeight: 500, marginBottom: 5,
  };

  const saveButton = (cls: string) => (
    <button
      type="button"
      onClick={handleSave}
      disabled={disabledSave}
      className={`account-btn-primary ${cls}`}
      style={{ padding: "9px 18px", fontSize: 13, fontWeight: 500, cursor: disabledSave ? "default" : "pointer" }}
    >
      {saving ? "Saving…" : "Save changes"}
    </button>
  );

  return (
    <AccountCard
      icon={<Receipt size={20} weight="bold" />}
      title="VAT"
      subtitle="If your business is VAT registered, we'll add VAT to the invoices you send clients and show your VAT number."
      headerAction={saveButton("bizvat-save-desktop")}
    >
      <div style={{ display: "flex", flexDirection: "column" }}>
        <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }}>
          <input
            type="checkbox"
            checked={registered}
            onChange={(e) => setRegistered(e.target.checked)}
            style={{ width: 16, height: 16, accentColor: "#FF6B4A", cursor: "pointer" }}
          />
          <span style={{ fontSize: 13.5, color: "#111827", fontWeight: 500 }}>My business is VAT registered</span>
        </label>

        {/* VAT number + rate reveal: smooth grid-rows height + fade. Inputs stay
            mounted (values preserved); spacing lives inside the collapse so there's
            no leftover gap when it's closed. */}
        <div className="bizvat-reveal" data-open={registered ? "1" : "0"}>
          <div className="bizvat-reveal-inner">
            <div style={{ paddingTop: 18 }}>
              <div className="bizvat-grid">
                <div>
                  <label style={labelStyle}>VAT number</label>
                  <input
                    type="text"
                    value={vatNumber}
                    maxLength={30}
                    onChange={(e) => setVatNumber(e.target.value)}
                    placeholder="e.g. GB123456789"
                    className="account-input"
                    style={fieldStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>VAT rate</label>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <input
                      type="number"
                      value={ratePercent}
                      min="0"
                      max="100"
                      step="0.5"
                      inputMode="decimal"
                      onChange={(e) => setRatePercent(e.target.value)}
                      className="account-input"
                      style={{ ...fieldStyle, maxWidth: 110 }}
                    />
                    <span style={{ fontSize: 15, fontWeight: 600, color: "#9ca3af" }}>%</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <p style={{ margin: "18px 0 0", fontSize: 11.5, color: "#9ca3af", lineHeight: 1.5 }}>
          {registered
            ? "VAT is added to your rate-card fee for each sale and shown separately on the invoice."
            : "Leave this off if you're not VAT registered. Your invoices will show the fee as the total, with no separate VAT line."}
        </p>

        {/* Mobile-only Save (desktop Save lives in the card header). */}
        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 18 }}>
          {saveButton("bizvat-save-mobile")}
        </div>
      </div>

      <style>{`
        .bizvat-grid { display: grid; gap: 12px; grid-template-columns: 1fr 1fr; }
        @media (max-width: 640px) { .bizvat-grid { grid-template-columns: 1fr; } }
        /* VAT fields reveal — smooth height (grid-rows 0fr→1fr) + fade. */
        .bizvat-reveal { display: grid; grid-template-rows: 0fr; opacity: 0;
          transition: grid-template-rows .28s cubic-bezier(.4,.8,.3,1), opacity .22s ease; }
        .bizvat-reveal[data-open="1"] { grid-template-rows: 1fr; opacity: 1; }
        .bizvat-reveal-inner { overflow: hidden; min-height: 0; }
        @media (prefers-reduced-motion: reduce) { .bizvat-reveal { transition: none; } }
        .bizvat-save-mobile { display: none; }
        @media (max-width: 640px) {
          .bizvat-save-desktop { display: none !important; }
          .bizvat-save-mobile { display: inline-flex !important; }
        }
      `}</style>
    </AccountCard>
  );
}
