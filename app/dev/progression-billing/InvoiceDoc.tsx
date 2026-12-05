"use client";

// The branded business→client invoice, rendered on screen (white "paper" in both
// themes — an invoice is a document, not app chrome). Fully DESIGN-DRIVEN: the
// business picks template / colour / type / logo / fields / message in the
// designer and this renders them live. Reused in the suite detail pane, the
// designer preview, and the client view.

import type { ReactNode, CSSProperties } from "react";
import {
  type Business, type Client, type Invoice, type InvoiceDesign,
  invoiceTotals, money, fmtDate, STATUS_META, INVOICE_FONT,
} from "./data";

export function InvoiceDoc({
  invoice, business, client, design, showPay = false, showStatus = true,
}: {
  invoice: Invoice;
  business: Business;
  client: Client;
  design: InvoiceDesign;
  showPay?: boolean;
  showStatus?: boolean;
}) {
  const { subtotal, vat, total } = invoiceTotals(invoice, business);
  const brand = design.brandColor;
  const ink = "#0F1B2D";
  const muted = "#8A93A3";
  const font = INVOICE_FONT[design.font];
  const status = STATUS_META[invoice.status];
  const serif = design.font === "serif";

  const statusBadge = showStatus ? (
    <span style={{ display: "inline-block", padding: "3px 10px", borderRadius: 999, fontSize: 11.5, fontWeight: 700, ...statusChip(status.tone) }}>{status.label}</span>
  ) : null;

  const logo = design.logoEnabled ? (
    design.logoDataUrl ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={design.logoDataUrl} alt="" style={{ height: 46, maxWidth: 160, objectFit: "contain", display: "block", flexShrink: 0 }} />
    ) : (
      <div style={{ width: 46, height: 46, borderRadius: 11, background: brand, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 18, flexShrink: 0 }} aria-hidden>
        {business.initials}
      </div>
    )
  ) : null;

  // ── Template-specific header ───────────────────────────────────────────────
  let header: ReactNode;
  if (design.template === "modern") {
    header = (
      <div style={{ background: brand, color: "#fff", padding: "24px 30px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 20 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
            {design.logoEnabled && (
              design.logoDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={design.logoDataUrl} alt="" style={{ height: 46, maxWidth: 160, objectFit: "contain", display: "block", background: "#fff", borderRadius: 8, padding: 4 }} />
              ) : (
                <div style={{ width: 46, height: 46, borderRadius: 11, background: "rgba(255,255,255,0.18)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 18 }} aria-hidden>{business.initials}</div>
              )
            )}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 800, fontSize: 17 }}>{business.name}</div>
              {design.showTagline && <div style={{ fontSize: 12.5, color: "rgba(255,255,255,0.78)" }}>{business.tagline}</div>}
            </div>
          </div>
          <div style={{ textAlign: "right", flexShrink: 0 }}>
            <div style={{ fontWeight: 800, fontSize: 20, letterSpacing: serif ? 0.5 : 1.5 }}>{design.title}</div>
            <div style={{ fontSize: 12.5, color: "rgba(255,255,255,0.82)", marginTop: 2 }}>{invoice.number}</div>
          </div>
        </div>
      </div>
    );
  } else if (design.template === "minimal") {
    header = (
      <div style={{ padding: "30px 30px 0" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 20 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
            {logo}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 16, color: ink }}>{business.name}</div>
              {design.showTagline && <div style={{ fontSize: 12, color: muted }}>{business.tagline}</div>}
            </div>
          </div>
          <div style={{ textAlign: "right", flexShrink: 0 }}>
            <div style={{ fontWeight: 600, fontSize: 13, letterSpacing: 3, textTransform: "uppercase", color: muted }}>{design.title}</div>
            <div style={{ fontSize: 14, fontWeight: 700, color: ink, marginTop: 3 }}>{invoice.number}</div>
          </div>
        </div>
        <div style={{ height: 1, background: "#EEF0F3", marginTop: 22 }} />
      </div>
    );
  } else {
    // classic
    header = (
      <>
        <div style={{ height: 6, background: brand }} />
        <div style={{ padding: "26px 30px 0" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 20 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
              {logo}
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: 16, color: ink }}>{business.name}</div>
                {design.showTagline && <div style={{ fontSize: 12, color: muted }}>{business.tagline}</div>}
              </div>
            </div>
            <div style={{ textAlign: "right", flexShrink: 0 }}>
              <div style={{ fontWeight: 800, fontSize: 19, letterSpacing: serif ? 0.5 : 1, color: brand }}>{design.title}</div>
              <div style={{ fontSize: 12.5, color: "#54617D", marginTop: 2 }}>{invoice.number}</div>
            </div>
          </div>
        </div>
      </>
    );
  }

  const bodyPadTop = design.template === "minimal" ? 20 : 24;

  return (
    <div style={{ background: "#ffffff", color: ink, borderRadius: 14, border: "1px solid #E7E9EE", boxShadow: "0 8px 30px rgba(16,24,40,0.10)", overflow: "hidden", maxWidth: 680, margin: "0 auto", fontSize: 13.5, fontFamily: font }}>
      {header}
      {design.template !== "modern" && statusBadge && (
        <div style={{ padding: "12px 30px 0", textAlign: "right" }}>{statusBadge}</div>
      )}

      <div style={{ padding: `${bodyPadTop}px 30px 30px` }}>
        {/* From / To */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
          <Block label="From" font={font}>
            <div style={{ fontWeight: 700 }}>{business.name}</div>
            {business.address.map((l) => <div key={l} style={{ color: "#54617D" }}>{l}</div>)}
            <div style={{ color: "#54617D", marginTop: 4 }}>{business.email}</div>
            {business.vatRegistered && <div style={{ color: "#54617D" }}>VAT {business.vatNumber}</div>}
          </Block>
          <Block label="Bill to" font={font}>
            <div style={{ fontWeight: 700 }}>{client.name}</div>
            <div style={{ color: "#54617D" }}>{client.contactName}</div>
            {client.address.map((l) => <div key={l} style={{ color: "#54617D" }}>{l}</div>)}
            <div style={{ color: "#54617D", marginTop: 4 }}>{client.contactEmail}</div>
          </Block>
        </div>

        <div style={{ display: "flex", gap: 28, marginTop: 18, fontSize: 12.5, flexWrap: "wrap" }}>
          <Meta label="Period" value={invoice.periodLabel} font={font} />
          <Meta label="Issued" value={fmtDate(invoice.issuedOn)} font={font} />
          <Meta label="Due" value={fmtDate(invoice.dueOn)} font={font} />
          {invoice.paidOn && <Meta label="Paid" value={fmtDate(invoice.paidOn)} font={font} />}
        </div>

        {/* Line items */}
        <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 22 }}>
          <thead>
            <tr style={{ borderBottom: design.template === "minimal" ? "1px solid #D7DBE0" : `2px solid ${brand}` }}>
              <th style={th(font)}>Sale progressed</th>
              {design.showCompletionDate && <th style={th(font)}>Exchanged</th>}
              <th style={{ ...th(font), textAlign: "right" }}>Fee</th>
            </tr>
          </thead>
          <tbody>
            {invoice.sales.map((s) => (
              <tr key={s.id} style={{ borderBottom: "1px solid #EEF0F3" }}>
                <td style={td}>
                  <div style={{ fontWeight: 600 }}>{s.address}</div>
                  <div style={{ fontSize: 11.5, color: muted }}>
                    {s.town}
                    {design.showSalePrice ? ` · ${money(s.salePricePence)}` : ""}
                    {design.showCompletionDate && s.completedOn ? ` · completed ${fmtDate(s.completedOn)}` : ""}
                  </div>
                </td>
                {design.showCompletionDate && <td style={{ ...td, color: "#54617D", whiteSpace: "nowrap" }}>{fmtDate(s.exchangedOn)}</td>}
                <td style={{ ...td, textAlign: "right", fontWeight: 600, whiteSpace: "nowrap" }}>{money(s.feePence)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Totals */}
        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16 }}>
          <div style={{ width: 260 }}>
            <TotalRow label="Subtotal" value={money(subtotal)} />
            {business.vatRegistered && <TotalRow label={`VAT (${business.vatRateBps / 100}%)`} value={money(vat)} />}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8, paddingTop: 10, borderTop: `2px solid ${ink}`, ...(design.template === "minimal" ? { borderTopColor: brand } : null) }}>
              <span style={{ fontWeight: 800, fontSize: 15 }}>Total due</span>
              <span style={{ fontWeight: 800, fontSize: 17, color: brand }}>{money(total)}</span>
            </div>
          </div>
        </div>

        {showPay && invoice.status !== "paid" && (
          <div style={{ marginTop: 22, textAlign: "center" }}>
            <button type="button" onClick={() => {}} style={{ display: "inline-block", background: brand, color: "#fff", border: "none", borderRadius: 12, padding: "13px 34px", fontWeight: 700, fontSize: 15, cursor: "pointer", boxShadow: `0 6px 16px ${hexA(brand, 0.3)}`, fontFamily: font }}>
              Pay {money(total)} now
            </button>
            <div style={{ fontSize: 11.5, color: "#A0A8B4", marginTop: 8 }}>Secure card payment · mock (illustrative only)</div>
          </div>
        )}

        {design.message.trim() && (
          <div style={{ marginTop: 22, fontSize: 13, color: "#54617D", fontStyle: serif ? "italic" : "normal" }}>{design.message}</div>
        )}

        {(design.showTerms || design.showBank) && (
          <div style={{ marginTop: 20, paddingTop: 18, borderTop: "1px solid #EEF0F3", display: "grid", gridTemplateColumns: design.showTerms && design.showBank ? "1fr 1fr" : "1fr", gap: 20, fontSize: 12 }}>
            {design.showTerms && (
              <div>
                <div style={{ fontWeight: 700, color: "#54617D", marginBottom: 4 }}>Payment terms</div>
                <div style={{ color: muted }}>Due within {business.paymentTermsDays} days of issue.</div>
              </div>
            )}
            {design.showBank && (
              <div>
                <div style={{ fontWeight: 700, color: "#54617D", marginBottom: 4 }}>Bank transfer</div>
                <div style={{ color: muted }}>{business.bank.name}</div>
                <div style={{ color: muted }}>Sort {business.bank.sortCode} · Acc {business.bank.account}</div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Block({ label, children, font }: { label: string; children: ReactNode; font: string }) {
  return (
    <div style={{ fontFamily: font }}>
      <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: 0.6, textTransform: "uppercase", color: "#A0A8B4", marginBottom: 6 }}>{label}</div>
      <div style={{ lineHeight: 1.5 }}>{children}</div>
    </div>
  );
}
function Meta({ label, value, font }: { label: string; value: string; font: string }) {
  return (
    <div style={{ fontFamily: font }}>
      <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: 0.6, textTransform: "uppercase", color: "#A0A8B4" }}>{label}</div>
      <div style={{ color: "#0F1B2D", fontWeight: 600, marginTop: 2 }}>{value}</div>
    </div>
  );
}
function TotalRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: "#54617D", padding: "3px 0" }}>
      <span>{label}</span><span style={{ fontWeight: 600, color: "#0F1B2D" }}>{value}</span>
    </div>
  );
}

const th = (font: string): CSSProperties => ({ textAlign: "left", fontSize: 10.5, fontWeight: 700, letterSpacing: 0.6, textTransform: "uppercase", color: "#A0A8B4", padding: "0 0 8px", fontFamily: font });
const td: CSSProperties = { textAlign: "left", padding: "10px 0", verticalAlign: "top" };

function statusChip(tone: "muted" | "info" | "success" | "danger"): CSSProperties {
  switch (tone) {
    case "success": return { background: "#E9F5EC", color: "#2E9E5B", border: "1px solid #CDE9D4" };
    case "danger": return { background: "#FDECEC", color: "#D93A3F", border: "1px solid #F7D2D2" };
    case "info": return { background: "#EAF2FE", color: "#2563EB", border: "1px solid #D2E3FB" };
    default: return { background: "#F1F3F6", color: "#6B7482", border: "1px solid #E4E7EC" };
  }
}

// brand hex → rgba string for soft shadows
function hexA(hex: string, a: number): string {
  const h = hex.replace("#", "");
  const n = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const r = parseInt(n.slice(0, 2), 16), g = parseInt(n.slice(2, 4), 16), b = parseInt(n.slice(4, 6), 16);
  return `rgba(${r || 0},${g || 0},${b || 0},${a})`;
}
