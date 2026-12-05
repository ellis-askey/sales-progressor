"use client";

// /dev prototype — the full billing & invoice suite for a sales-progression
// business, rebuilt to production grade on the real account primitives
// (AccountPageHeader / AccountCard / SegmentedSwitch / LiquidToggle / LabelInput
// / arc Button). Three areas: Invoices (dashboard + master-detail with a live
// invoice/client preview toggle), Invoice designer (two-pane editor), and
// Schedule & payments. Sample data; actions are local/mock; nothing is wired.

import { useMemo, useState } from "react";
import { AccountCard } from "@/components/account/chrome/AccountCard";
import { SegmentedSwitch } from "@/components/ui/SegmentedSwitch";
import { LiquidToggle } from "@/components/ui/LiquidToggle";
import { Button } from "@/components/arc/button/button";
import { extractFirstName } from "@/lib/contacts/displayName";
import { InvoiceDoc } from "./InvoiceDoc";
import { InvoiceDesigner } from "./InvoiceDesigner";
import {
  BUSINESS, INVOICES, clientById, invoiceTotals, money, fmtDate, STATUS_META,
  DEFAULT_DESIGN, type Invoice, type InvoiceStatus, type InvoiceDesign, type ScheduleMode,
} from "./data";

type Tab = "invoices" | "designer" | "settings";
type PreviewMode = "invoice" | "client";

export function BillingSuite() {
  const [tab, setTab] = useState<Tab>("invoices");
  const [design, setDesign] = useState<InvoiceDesign>(DEFAULT_DESIGN);

  const [vatRegistered, setVatRegistered] = useState(BUSINESS.vatRegistered);
  const [schedule, setSchedule] = useState<ScheduleMode>(BUSINESS.schedule);
  const [remindDayBefore, setRemindDayBefore] = useState(BUSINESS.remindDayBeforeCompletion);
  const [clickToPay, setClickToPay] = useState(BUSINESS.clickToPay);
  const business = useMemo(() => ({ ...BUSINESS, vatRegistered }), [vatRegistered]);

  const [invoices, setInvoices] = useState<Invoice[]>(INVOICES);
  const [selectedId, setSelectedId] = useState(INVOICES[0].id);
  const selected = invoices.find((i) => i.id === selectedId) ?? invoices[0];
  const [previewMode, setPreviewMode] = useState<PreviewMode>("invoice");
  const [flash, setFlash] = useState<string | null>(null);

  function act(msg: string) { setFlash(msg); window.clearTimeout((act as unknown as { _t?: number })._t); (act as unknown as { _t?: number })._t = window.setTimeout(() => setFlash(null), 2600); }
  function setStatus(id: string, status: InvoiceStatus, extra?: Partial<Invoice>) {
    setInvoices((cur) => cur.map((i) => (i.id === id ? { ...i, status, ...extra } : i)));
  }

  const stats = useMemo(() => {
    let outstanding = 0, overdue = 0, overdueN = 0, paidThisMonth = 0;
    for (const inv of invoices) {
      const { total } = invoiceTotals(inv, business);
      if (inv.status === "sent" || inv.status === "overdue") outstanding += total;
      if (inv.status === "overdue") { overdue += total; overdueN += 1; }
      if (inv.status === "paid" && inv.paidOn?.startsWith("2026-11")) paidThisMonth += total;
    }
    return { outstanding, overdue, overdueN, paidThisMonth };
  }, [invoices, business]);

  const nextInvoiceLabel = schedule === "monthly" ? "1 Dec 2026" : schedule === "exchange" ? "On each exchange" : "On each completion";

  return (
    <div className="pbx">
      <div className="pbx-head">
        <div>
          <h1 className="pbx-title">Billing</h1>
          <p className="pbx-subtitle">Invoice your client agencies for the sales you progress — branded, scheduled, and paid.</p>
        </div>
        <span className="pbx-proto">Prototype · sample data</span>
      </div>

      <nav className="pbx-tabs">
        {([["invoices", "Invoices"], ["designer", "Invoice designer"], ["settings", "Schedule & payments"]] as [Tab, string][]).map(([k, label]) => (
          <button key={k} type="button" className="pbx-tab" data-on={tab === k} onClick={() => setTab(k)}>{label}</button>
        ))}
      </nav>

      {tab === "invoices" && (
        <>
          <div className="pbx-stats">
            <Stat label="Outstanding" value={money(stats.outstanding)} sub={`${invoices.filter((i) => i.status === "sent" || i.status === "overdue").length} invoices`} />
            <Stat label="Overdue" value={money(stats.overdue)} sub={`${stats.overdueN} invoice${stats.overdueN === 1 ? "" : "s"}`} tone={stats.overdue > 0 ? "danger" : undefined} />
            <Stat label="Paid this month" value={money(stats.paidThisMonth)} sub="November 2026" tone="success" />
            <Stat label="Next invoice run" value={nextInvoiceLabel} sub={schedule === "monthly" ? "Monthly schedule" : "Per-sale schedule"} />
          </div>

          <div className="pbx-md">
            <div className="pbx-list">
              <div className="pbx-list-head">All invoices</div>
              {invoices.map((inv) => {
                const c = clientById(inv.clientId);
                const { total } = invoiceTotals(inv, business);
                const sm = STATUS_META[inv.status];
                return (
                  <button key={inv.id} type="button" className="pbx-row" data-on={inv.id === selectedId} onClick={() => setSelectedId(inv.id)}>
                    <div style={{ minWidth: 0 }}>
                      <div className="pbx-row-top">
                        <span className="pbx-row-client">{c.name}</span>
                        <StatusChip tone={sm.tone} label={sm.label} />
                      </div>
                      <div className="pbx-row-meta">{inv.number} · {inv.periodLabel} · {inv.sales.length} sale{inv.sales.length === 1 ? "" : "s"}</div>
                    </div>
                    <div className="pbx-row-amt">{money(total)}</div>
                  </button>
                );
              })}
            </div>

            <div className="pbx-detail">
              <div className="pbx-actions">
                {selected.status === "draft" && <Button variant="primary" size="sm" onClick={() => { setStatus(selected.id, "sent", { issuedOn: "2026-11-27", dueOn: "2026-12-11" }); act(`Invoice emailed to ${clientById(selected.clientId).contactEmail}`); }}>Send invoice</Button>}
                {(selected.status === "sent" || selected.status === "overdue") && <Button variant="primary" size="sm" onClick={() => { setStatus(selected.id, "paid", { paidOn: "2026-11-27" }); act("Marked as paid"); }}>Mark as paid</Button>}
                {selected.status !== "draft" && <Button variant="secondary" size="sm" onClick={() => act(`Reminder emailed to ${clientById(selected.clientId).contactEmail}`)}>Resend</Button>}
                <Button variant="secondary" size="sm" onClick={() => act("PDF generated (mock)")}>Download PDF</Button>
                {clickToPay && <Button variant="secondary" size="sm" onClick={() => { try { navigator.clipboard?.writeText(`https://pay.akemanprogression.co.uk/${selected.number}`); } catch { /* clipboard unavailable */ } act("Pay link copied"); }}>Copy pay link</Button>}
                {flash && <span className="pbx-flash">{flash}</span>}
              </div>

              <div style={{ maxWidth: 260, marginBottom: 14 }}>
                <SegmentedSwitch options={[{ id: "invoice", label: "Invoice" }, { id: "client", label: "As client receives" }]} value={previewMode} onChange={(v) => setPreviewMode(v as PreviewMode)} size="sm" fullWidth ariaLabel="Preview mode" />
              </div>

              {previewMode === "invoice" ? (
                <InvoiceDoc invoice={selected} business={business} client={clientById(selected.clientId)} design={design} showPay={false} />
              ) : (
                <ClientView invoice={selected} business={business} clientId={selected.clientId} design={design} clickToPay={clickToPay} />
              )}
            </div>
          </div>
        </>
      )}

      {tab === "designer" && (
        <InvoiceDesigner design={design} onChange={setDesign} invoice={selected} business={business} client={clientById(selected.clientId)} />
      )}

      {tab === "settings" && (
        <div className="pbx-settings">
          <AccountCard title="Schedule" subtitle="When each client's invoice is raised and sent.">
            <SegmentedSwitch
              options={[{ id: "monthly", label: "Monthly, on the 1st" }, { id: "exchange", label: "On exchange" }, { id: "completion", label: "On completion" }]}
              value={schedule} onChange={(v) => setSchedule(v as ScheduleMode)} fullWidth size="sm" ariaLabel="Invoice schedule"
            />
            <p className="pbx-sched-desc">
              {schedule === "monthly" && "One invoice per client each month, covering every sale that exchanged — like a standing order."}
              {schedule === "exchange" && "Raise a line and send the invoice as soon as a sale exchanges."}
              {schedule === "completion" && "Hold each sale until it completes, then invoice."}
            </p>
            <div className="pbx-row-between" style={{ marginTop: 10 }}>
              <div>
                <div className="pbx-lab">Remind the day before completion</div>
                <div className="pbx-hint">Email the client a payment reminder the day before a sale completes.</div>
              </div>
              <LiquidToggle checked={remindDayBefore} onChange={() => setRemindDayBefore((v) => !v)} width={44} height={24} color={design.brandColor} aria-label="Remind day before completion" />
            </div>
          </AccountCard>

          <AccountCard title="Payments" subtitle="How your clients pay you.">
            <div className="pbx-row-between">
              <div>
                <div className="pbx-lab">Click-to-pay</div>
                <div className="pbx-hint">Add a “Pay now” button to the invoice email and a hosted pay page.</div>
              </div>
              <LiquidToggle checked={clickToPay} onChange={() => setClickToPay((v) => !v)} width={44} height={24} color={design.brandColor} aria-label="Click to pay" />
            </div>
            <div className="pbx-note"><strong>Decision pending.</strong> Taking card payments on your behalf needs a payment-processor setup (so the money reaches you, not us). The pay button and pay page are illustrative only.</div>
          </AccountCard>

          <AccountCard title="Invoice details" subtitle="The business and tax details printed on every invoice.">
            <Field label="Business name" value={BUSINESS.name} />
            <Field label="Address" value={BUSINESS.address.join(", ")} />
            <div className="pbx-row-between" style={{ padding: "11px 0", borderBottom: "0.5px solid var(--agent-border-subtle)" }}>
              <div>
                <div className="pbx-lab">VAT registered</div>
                <div className="pbx-hint">Adds VAT to totals and prints your VAT number.</div>
              </div>
              <LiquidToggle checked={vatRegistered} onChange={() => setVatRegistered((v) => !v)} width={44} height={24} color={design.brandColor} aria-label="VAT registered" />
            </div>
            {vatRegistered && <Field label="VAT number" value={BUSINESS.vatNumber} />}
            <Field label="Payment terms" value={`Due within ${BUSINESS.paymentTermsDays} days`} />
            <Field label="Bank details" value={`${BUSINESS.bank.name} · ${BUSINESS.bank.sortCode} · ${BUSINESS.bank.account}`} last />
          </AccountCard>
        </div>
      )}

      <style>{`
        .pbx { max-width: 1100px; margin: 0 auto; padding: 24px 20px 64px; color: var(--agent-text-primary); }
        .pbx-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
        .pbx-title { margin: 0; font-size: 28px; font-weight: 700; letter-spacing: -0.02em; color: var(--agent-text-primary); }
        .pbx-subtitle { margin: 6px 0 0; font-size: 14px; color: var(--agent-text-secondary); max-width: 54ch; line-height: 1.5; }
        .pbx-proto { flex-shrink: 0; margin-top: 8px; font-size: 11px; font-weight: 700; letter-spacing: 0.3px; color: var(--agent-text-muted); background: var(--agent-surface, rgba(0,0,0,0.04)); border: 1px solid var(--agent-border-subtle); border-radius: 999px; padding: 4px 11px; }
        .pbx-tabs { display: flex; gap: 2px; margin: 18px 0 22px; border-bottom: 1px solid var(--agent-border-subtle); }
        .pbx-tab { appearance: none; background: none; border: none; font: inherit; font-size: 14px; font-weight: 650; color: var(--agent-text-muted); padding: 10px 14px; cursor: pointer; border-bottom: 2px solid transparent; margin-bottom: -1px; transition: color .15s, border-color .15s; }
        .pbx-tab:hover { color: var(--agent-text-primary); }
        .pbx-tab[data-on="true"] { color: var(--agent-coral-deep, #e0562f); border-bottom-color: var(--agent-coral-deep, #e0562f); }
        .pbx-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 20px; }
        .pbx-stat { background: var(--agent-surface-elevated, #fff); border: 1px solid var(--agent-border-subtle); border-radius: 16px; padding: 16px 18px; box-shadow: var(--agent-shadow-sm, 0 1px 2px rgba(16,24,40,0.04)); }
        .pbx-stat-l { font-size: 12px; font-weight: 600; color: var(--agent-text-muted); }
        .pbx-stat-v { font-size: 22px; font-weight: 800; margin-top: 7px; letter-spacing: -0.01em; }
        .pbx-stat-s { font-size: 11.5px; color: var(--agent-text-muted); margin-top: 3px; }
        .pbx-md { display: grid; grid-template-columns: minmax(280px, 358px) 1fr; gap: 20px; align-items: start; }
        .pbx-list { background: var(--agent-surface-elevated, #fff); border: 1px solid var(--agent-border-subtle); border-radius: 16px; padding: 8px; }
        .pbx-list-head { font-size: 11px; font-weight: 700; letter-spacing: 0.4px; text-transform: uppercase; color: var(--agent-text-muted); padding: 8px 10px 6px; }
        .pbx-row { width: 100%; text-align: left; appearance: none; font: inherit; cursor: pointer; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 12px; border-radius: 12px; border: 1px solid transparent; background: transparent; transition: background .15s, border-color .15s; }
        .pbx-row:hover { background: var(--agent-hover-shade, rgba(0,0,0,0.03)); }
        .pbx-row[data-on="true"] { background: var(--agent-hover-shade, rgba(0,0,0,0.04)); border-color: var(--agent-border-default); }
        .pbx-row-top { display: flex; align-items: center; gap: 8px; }
        .pbx-row-client { font-size: 14px; font-weight: 700; }
        .pbx-row-meta { font-size: 11.5px; color: var(--agent-text-muted); margin-top: 3px; }
        .pbx-row-amt { font-size: 14px; font-weight: 700; white-space: nowrap; }
        .pbx-detail { min-width: 0; }
        .pbx-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 14px; }
        .pbx-flash { font-size: 12.5px; font-weight: 600; color: var(--agent-success, #1F8A4A); margin-left: 4px; }
        .pbx-settings { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; align-items: start; }
        .pbx-sched-desc { margin: 12px 0 0; font-size: 12.5px; color: var(--agent-text-secondary); line-height: 1.5; }
        .pbx-note { margin-top: 14px; font-size: 12.5px; color: var(--agent-text-secondary); background: var(--agent-surface, rgba(0,0,0,0.03)); border: 1px solid var(--agent-border-subtle); border-radius: 10px; padding: 10px 12px; line-height: 1.5; }
        .pbx-row-between { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
        .pbx-lab { font-size: 13px; font-weight: 650; color: var(--agent-text-primary); }
        .pbx-hint { font-size: 11.5px; color: var(--agent-text-muted); margin-top: 4px; }
        .pbx-field { display: flex; justify-content: space-between; gap: 16px; padding: 10px 0; border-bottom: 0.5px solid var(--agent-border-subtle); font-size: 13px; }
        .pbx-field-k { color: var(--agent-text-muted); }
        .pbx-field-v { font-weight: 600; text-align: right; }
        .pbx-email { background: var(--agent-surface-elevated, #fff); border: 1px solid var(--agent-border-subtle); border-radius: 14px; overflow: hidden; margin-bottom: 16px; }
        .pbx-email-head { display: flex; gap: 12px; padding: 14px 16px; border-bottom: 1px solid var(--agent-border-subtle); align-items: center; }
        .pbx-email-from { width: 38px; height: 38px; border-radius: 10px; color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 14px; flex-shrink: 0; }
        .pbx-email-sender { font-size: 13.5px; font-weight: 700; }
        .pbx-email-subj { font-size: 12.5px; color: var(--agent-text-secondary); margin-top: 2px; }
        .pbx-email-body { padding: 16px; font-size: 13.5px; color: var(--agent-text-primary); line-height: 1.5; }
        .pbx-paybtn { display: inline-block; color: #fff; border-radius: 11px; padding: 12px 26px; font-weight: 700; font-size: 14px; }
        @media (max-width: 1000px) { .pbx-md { grid-template-columns: 1fr; } }
        @media (max-width: 760px) { .pbx-stats { grid-template-columns: repeat(2, 1fr); } .pbx-settings { grid-template-columns: 1fr; } }
      `}</style>
    </div>
  );
}

function ClientView({ invoice, business, clientId, design, clickToPay }: { invoice: Invoice; business: typeof BUSINESS; clientId: string; design: InvoiceDesign; clickToPay: boolean }) {
  const client = clientById(clientId);
  const { total } = invoiceTotals(invoice, business);
  return (
    <>
      <div className="pbx-email">
        <div className="pbx-email-head">
          <span className="pbx-email-from" style={{ background: design.brandColor }}>{business.initials}</span>
          <div style={{ minWidth: 0 }}>
            <div className="pbx-email-sender">{business.name} <span style={{ color: "var(--agent-text-muted)", fontWeight: 400 }}>&lt;{business.email}&gt;</span></div>
            <div className="pbx-email-subj">Invoice {invoice.number} — {money(total)} due {fmtDate(invoice.dueOn ?? "2026-12-11")}</div>
          </div>
        </div>
        <div className="pbx-email-body">
          <p style={{ margin: 0 }}>Hi {extractFirstName(client.contactName)},</p>
          <p style={{ margin: "10px 0 0" }}>Your invoice for the sales we progressed in {invoice.periodLabel} is ready. The full breakdown is attached and shown below.</p>
          {clickToPay && (
            <div style={{ textAlign: "center", margin: "18px 0 4px" }}>
              <span className="pbx-paybtn" style={{ background: design.brandColor }}>Pay {money(total)} now &rarr;</span>
            </div>
          )}
        </div>
      </div>
      <InvoiceDoc invoice={invoice} business={business} client={client} design={design} showPay={clickToPay} showStatus={false} />
    </>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: "success" | "danger" }) {
  const color = tone === "success" ? "var(--agent-success, #1F8A4A)" : tone === "danger" ? "var(--agent-danger, #C73E3E)" : "var(--agent-text-primary)";
  return (
    <div className="pbx-stat">
      <div className="pbx-stat-l">{label}</div>
      <div className="pbx-stat-v" style={{ color }}>{value}</div>
      <div className="pbx-stat-s">{sub}</div>
    </div>
  );
}

function StatusChip({ tone, label }: { tone: "muted" | "info" | "success" | "danger"; label: string }) {
  const map = {
    success: { background: "rgba(31,138,74,0.12)", color: "var(--agent-success, #1F8A4A)" },
    danger: { background: "rgba(199,62,62,0.12)", color: "var(--agent-danger, #C73E3E)" },
    info: { background: "rgba(37,99,235,0.12)", color: "#2563EB" },
    muted: { background: "var(--agent-hover-shade, rgba(0,0,0,0.06))", color: "var(--agent-text-muted)" },
  }[tone];
  return <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 999, whiteSpace: "nowrap", ...map }}>{label}</span>;
}

function Field({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <div className="pbx-field" style={last ? { borderBottom: "none" } : undefined}>
      <span className="pbx-field-k">{label}</span>
      <span className="pbx-field-v">{value}</span>
    </div>
  );
}
