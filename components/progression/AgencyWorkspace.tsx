"use client";

// One client agency's workspace (opened from a Clients row). Tabs: Overview,
// Branding (logo + brand colour that saves and flows to the agency's portal +
// emails, with a live preview), Sales (their files), People (their logins),
// Access (status + resend the set-up invite). Owner-scoped data comes in via
// props; the colour + resend actions re-check ownership server-side.
// SectionReveal entrance, tab-panel fade, hover states, polished primary button.

import Link from "next/link";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { CaretLeft, Clock, CaretRight, ArrowClockwise, CheckCircle, Copy, PencilSimple, Check, X, DownloadSimple, PaperPlaneTilt } from "@/components/icons/ph";
import { SectionReveal } from "@/components/hub/SectionReveal";
import { useTabIndicator } from "@/lib/agent/use-tab-indicator";
import { useAgentToast } from "@/components/agent/AgentToaster";
import { resendClientInviteAction, createClientSetupLinkAction, renameClientAgencyAction, removeClientAgencyAction, reinstateClientAgencyAction, sendClientInvoiceAction } from "@/app/actions/progression-clients";
import { UserAvatar } from "@/components/ui/Avatar";
import { withFrom } from "@/lib/agent/back-nav";
import { salePill } from "@/lib/progression/sale-pill";
import { ClientOverview } from "./ClientOverview";
import { ClientPeople } from "./ClientPeople";
import { SenderDomainSection } from "./SenderDomainSection";
import { ClientInboundSection } from "./ClientInboundSection";
import { EmailBrandingStudio } from "@/components/account/v2/EmailBrandingStudio";
import { EmailStudio } from "@/components/account/v2/EmailStudio";
import { EmailSignatureCard, type SignatureInitial } from "@/components/account/v2/EmailSignatureCard";
import type { ClientAgencyDetail } from "@/lib/services/progression-clients";
import { BusinessSalesActions } from "./BusinessSalesActions";
import type { CardGatePreview, GateNotice } from "./AddCardGateModal";
import type { MilestoneDefinitionLite } from "@/components/milestones/ReconcileMilestonePicker";

const TABS = ["Overview", "Branding", "Sales", "People", "Access"] as const;
type Tab = (typeof TABS)[number];

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");
}
// "Walnut Tree Barn, Drayton Beauchamp, HP22 5LT" → first line as the headline,
// the rest (town/postcode) as subtext under it.
function splitAddress(a: string): { main: string; sub: string | null } {
  const i = a.indexOf(",");
  if (i === -1) return { main: a, sub: null };
  const sub = a.slice(i + 1).trim();
  return { main: a.slice(0, i).trim(), sub: sub || null };
}

type SalesActionsData = {
  needsCard: boolean;
  salesNotice: GateNotice | null;
  publishableKey: string;
  milestoneDefinitions: MilestoneDefinitionLite[];
  migrationWindow: { open: boolean; hoursLeft: number; everStarted: boolean };
  cardGatePreview: CardGatePreview | null;
};

export function AgencyWorkspace({ detail, signature, salesActions, emailStudio = false }: { detail: ClientAgencyDetail; signature: SignatureInitial; salesActions: SalesActionsData; emailStudio?: boolean }) {
  const { toast } = useAgentToast();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("Overview");
  // Open the Branding tab when returned here from the inbound-mailbox OAuth flow
  // (?tab=branding), so the "Read replies from this mailbox" card is in view.
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t && t.toLowerCase() === "branding") setTab("Branding");
    if (t?.toLowerCase() === "sales") setTab("Sales");
  }, []);
  const [resending, setResending] = useState(false);
  const [copying, setCopying] = useState(false);
  // Rename (pending clients only): the agency is a real Agency row the agency edits
  // once it logs in, so we only let the progressor correct the name while pending.
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(detail.name);
  const [savingName, setSavingName] = useState(false);
  // Remove client: two-step inline confirm, blocked server-side if active sales.
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [downloadingInvoice, setDownloadingInvoice] = useState(false);
  const [sendingInvoice, setSendingInvoice] = useState(false);
  const activeIdx = TABS.indexOf(tab);
  const { btnRefs, ind } = useTabIndicator(activeIdx);
  const reduceMotion = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  async function saveName() {
    const next = nameDraft.trim();
    if (!next || next === detail.name) { setEditingName(false); setNameDraft(detail.name); return; }
    setSavingName(true);
    const res = await renameClientAgencyAction(detail.agencyId, next);
    setSavingName(false);
    if (res.ok) { setEditingName(false); toast.success("Client renamed"); router.refresh(); }
    else { toast.error(res.error); }
  }

  // Fetch the invoice PDF client-side so a 409 (fee not set / a sale needs a price)
  // shows as a clear toast instead of a raw error page (audit SP-5).
  async function downloadInvoice() {
    setDownloadingInvoice(true);
    try {
      const res = await fetch(`/api/agent/clients/${detail.agencyId}/invoice`);
      if (!res.ok) {
        const data = await res.json().catch(() => ({} as { error?: string }));
        toast.error(data.error ?? "We couldn't generate the invoice.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `invoice-${detail.name.replace(/\s+/g, "-").toLowerCase()}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      toast.error("We couldn't generate the invoice.");
    } finally {
      setDownloadingInvoice(false);
    }
  }

  // Issue + email this month's invoice to the client (and record it in the
  // ledger). Clear toast on any guard (fee not set, nothing to invoice, etc.).
  async function sendInvoice() {
    if (sendingInvoice) return;
    setSendingInvoice(true);
    try {
      const res = await sendClientInvoiceAction(detail.agencyId);
      if (res.ok) { toast.success("Invoice sent to the client"); router.refresh(); }
      else toast.error(res.error);
    } catch {
      toast.error("We couldn't send the invoice.");
    } finally {
      setSendingInvoice(false);
    }
  }

  async function removeClient() {
    setRemoving(true);
    const res = await removeClientAgencyAction(detail.agencyId);
    setRemoving(false);
    if (res.ok) { toast.success(`${detail.name} removed`); router.push("/agent/clients"); }
    else { setConfirmRemove(false); toast.error(res.error); }
  }

  async function reinstateClient() {
    setRemoving(true);
    const res = await reinstateClientAgencyAction(detail.agencyId);
    setRemoving(false);
    if (res.ok) { toast.success(`${detail.name} reinstated`); router.refresh(); }
    else toast.error(res.error);
  }

  async function resend() {
    setResending(true);
    const res = await resendClientInviteAction(detail.agencyId);
    setResending(false);
    if (res.ok) toast.success("Invite re-sent", { description: detail.email ? `We've emailed ${detail.email}.` : undefined });
    else toast.error(res.error);
  }
  async function copyLink() {
    setCopying(true);
    const res = await createClientSetupLinkAction(detail.agencyId);
    setCopying(false);
    if (!res.ok) { toast.error(res.error); return; }
    try {
      await navigator.clipboard.writeText(res.url);
      toast.success("Set-up link copied", { description: "Share it with them directly." });
    } catch {
      toast.error("Couldn't copy the link. Try again.");
    }
  }

  const contactPerson = detail.people.find((p) => p.role === "director") ?? detail.people[0] ?? null;

  const logo = detail.logoUrl
    ? (<span className="aw-logo" style={{ background: detail.branding.tileColor ?? "#ffffff" }}><img src={detail.logoUrl} alt="" /></span>)
    : (<span className="aw-logo aw-logo-mono" style={{ background: detail.brandColor }}>{initials(detail.name)}</span>);

  return (
    <div className="aw">
      <SectionReveal order={0}>
        <Link href="/agent/clients" className="aw-back"><CaretLeft size={15} weight="bold" /> Clients</Link>

        <div className="aw-head">
          <div className="aw-who">
            {logo}
            <div>
              {editingName ? (
                <div className="aw-nameedit">
                  <input
                    autoFocus
                    className="aw-nameinput"
                    value={nameDraft}
                    maxLength={120}
                    disabled={savingName}
                    onChange={(e) => setNameDraft(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") saveName(); if (e.key === "Escape") { setEditingName(false); setNameDraft(detail.name); } }}
                    aria-label="Agency name"
                  />
                  <button type="button" className="aw-namebtn save" onClick={saveName} disabled={savingName} aria-label="Save name"><Check size={15} weight="bold" /></button>
                  <button type="button" className="aw-namebtn" onClick={() => { setEditingName(false); setNameDraft(detail.name); }} disabled={savingName} aria-label="Cancel"><X size={15} weight="bold" /></button>
                </div>
              ) : (
                <h1 className="aw-name">
                  {detail.name}
                  {detail.pending && (
                    <button type="button" className="aw-nameedit-btn" onClick={() => { setNameDraft(detail.name); setEditingName(true); }} title="Rename client" aria-label="Rename client">
                      <PencilSimple size={15} weight="bold" />
                    </button>
                  )}
                </h1>
              )}
              <div className="aw-csub">
                <UserAvatar user={{ name: detail.contact ?? "Agent", image: contactPerson?.image ?? null }} size={20} />
                <span>{detail.contact ?? "Agent"}</span>
                {detail.email && <span className="aw-dot">·</span>}
                {detail.email && <span>{detail.email}</span>}
                <span className="aw-dot">·</span>
                {detail.status === "active"
                  ? <span className="aw-stat live"><span className="d" />Active</span>
                  : <span className="aw-stat invite"><Clock size={11} weight="bold" />Invite sent</span>}
              </div>
            </div>
          </div>
        </div>
      </SectionReveal>

      <SectionReveal order={1}>
        <div className="aw-tabs agent-tab-bar" role="tablist">
          {ind && (
            <div aria-hidden style={{ position: "absolute", bottom: 0, left: ind.left, width: ind.width, height: 2, background: "var(--agent-coral)", borderRadius: "1px 1px 0 0", transition: reduceMotion ? "none" : "left 200ms ease, width 200ms ease", pointerEvents: "none" }} />
          )}
          {TABS.map((t, i) => (
            <button key={t} ref={(el) => { btnRefs.current[i] = el; }} role="tab" aria-selected={t === tab} className="agent-tab" onClick={() => setTab(t)}>{t}</button>
          ))}
        </div>

        <div className="aw-panel" key={tab}>
          {tab === "Overview" && (
            <ClientOverview detail={detail} onTab={setTab} onResend={resend} />
          )}

          {tab === "Branding" && (
            <div className="aw-branding">
              {detail.independent ? (
                <div className="aw-brand-ro">
                  <div className="aw-branding-intro">
                    <h4>Email branding</h4>
                    <p>
                      {detail.name} runs its own account, so it manages its own branding. We show it here so you can
                      see what their buyers and sellers receive on the sales you progress. Your own sign-off is below.
                    </p>
                  </div>
                  <div className="aw-brand-card">
                    <span className="aw-brand-swatch" style={{ background: detail.branding.tileColor ?? detail.brandColor }}>
                      {detail.branding.logoUrl
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <img src={detail.branding.logoUrl} alt={`${detail.name} logo`} />
                        : <span className="aw-brand-mono">{detail.name.slice(0, 1)}</span>}
                    </span>
                    <div className="aw-brand-meta">
                      <span className="aw-brand-name">{detail.name}</span>
                      <span className="aw-brand-hex">{detail.branding.tileColor ?? detail.brandColor}</span>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="aw-branding-intro">
                    <h4>Email branding</h4>
                    <p>
                      Upload {detail.name}&rsquo;s logo and choose their brand colours. We&rsquo;ll use them on every
                      client-facing email sent for their sales, and the live preview on the left shows exactly what
                      their buyers and sellers will receive.
                    </p>
                  </div>
                  {emailStudio ? (
                    <EmailStudio
                      initial={detail.branding}
                      endpoint={`/api/agent/clients/${detail.agencyId}/logo`}
                      identityName={detail.name}
                    />
                  ) : (
                    <EmailBrandingStudio
                      initial={detail.branding}
                      endpoint={`/api/agent/clients/${detail.agencyId}/logo`}
                    />
                  )}
                </>
              )}
              <SenderDomainSection base={`/api/agent/clients/${detail.agencyId}/sender`} scope="client" subjectName={detail.name} />
              <ClientInboundSection base={`/api/agent/clients/${detail.agencyId}/inbound`} subjectName={detail.name} />
              <EmailSignatureCard
                initial={signature}
                target={{ kind: "client", agencyId: detail.agencyId }}
                title={`Your sign-off for ${detail.name}`}
                subtitle={`How your own emails for ${detail.name}'s sales sign off — the solicitor and enquiry chases, and emails you send from a file. Their buyers and sellers still get ${detail.name}'s branded emails above.`}
              />
            </div>
          )}

          {tab === "Sales" && (
            <div className="aw-card full">
              <div className="aw-sales-hdr">
                <h4>Their sales · {detail.active} active</h4>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    onClick={downloadInvoice}
                    disabled={downloadingInvoice}
                    className="aw-invoice-link"
                    title="Download this month's invoice for this client"
                    style={{ background: "none", cursor: downloadingInvoice ? "default" : "pointer", opacity: downloadingInvoice ? 0.6 : 1 }}
                  >
                    <DownloadSimple size={14} weight="bold" /> {downloadingInvoice ? "Preparing…" : "Download invoice"}
                  </button>
                  {!detail.removed && (
                    <button
                      type="button"
                      onClick={sendInvoice}
                      disabled={sendingInvoice}
                      className="aw-invoice-link"
                      title="Email this month's invoice to the client and record it"
                      style={{ background: "none", cursor: sendingInvoice ? "default" : "pointer", opacity: sendingInvoice ? 0.6 : 1 }}
                    >
                      <PaperPlaneTilt size={14} weight="bold" /> {sendingInvoice ? "Sending…" : "Send invoice"}
                    </button>
                  )}
                </div>
              </div>
              {/* A removed client is off the book — no new sales until reinstated.
                  Show why instead of add-sale controls that the server would reject. */}
              {detail.removed ? (
                <p className="aw-empty" style={{ margin: "0 0 14px" }}>
                  {detail.name} is removed, so you can&rsquo;t add sales for them. Reinstate them from the Access tab to start again.
                </p>
              ) : !detail.feeModel ? <button className="agent-btn agent-btn-neutral" onClick={()=>setTab("Overview")}>Set pricing first</button> : (
                <div style={{ marginBottom: 14 }}>
                  <BusinessSalesActions
                    agencyId={detail.agencyId}
                    needsCard={salesActions.needsCard}
                    salesNotice={salesActions.salesNotice}
                    publishableKey={salesActions.publishableKey}
                    milestoneDefinitions={salesActions.milestoneDefinitions}
                    migrationWindow={salesActions.migrationWindow}
                    cardGatePreview={salesActions.cardGatePreview}
                  />
                </div>
              )}
              {detail.sales.length === 0
                ? (
                    <p className="aw-empty" style={{ margin: 0 }}>No sales yet. Use the buttons above to add their first sale, or bring in one that&rsquo;s already underway.</p>
                  )
                : detail.sales.map((s) => {
                    const p = salePill(s.status, s.exchanged);
                    const { main, sub } = splitAddress(s.address);
                    return (
                      <Link key={s.id} href={withFrom(`/agent/transactions/${s.id}`, `/agent/clients/${detail.agencyId}`)} className="aw-salerow">
                        <span className="aw-salephoto">
                          {s.photoUrl
                            // eslint-disable-next-line @next/next/no-img-element
                            ? <img src={s.photoUrl} alt="" loading="lazy" />
                            : <span className="property-photo-fallback" aria-hidden />}
                        </span>
                        <span className="aw-saleinfo">
                          <span className="ad">{main}</span>
                          {sub && <span className="aw-salesub">{sub}</span>}
                        </span>
                        <span className={`aw-spill ${p.cls}`}>{p.label}</span>
                        <CaretRight size={15} weight="bold" className="aw-salechev" />
                      </Link>
                    );
                  })}
            </div>
          )}

          {tab === "People" && (
            <ClientPeople agencyId={detail.agencyId} agencyName={detail.name} people={detail.people} removed={detail.removedPeople} manageable={!detail.independent} />
          )}

          {tab === "Access" && (
            <>
            <div className="aw-cards">
              <div className="aw-card">
                <h4>Login &amp; access</h4>
                {detail.status === "active" ? (
                  <p className="aw-accesstxt">
                    <span className="aw-ok"><CheckCircle size={15} weight="fill" /></span>
                    {detail.contact ?? "The agent"} is set up. They can now log in and will only see the sales you progress for them.
                  </p>
                ) : (
                  <>
                    <p className="aw-accesstxt">
                      Invite sent to {detail.email ?? "the agent"}. We&rsquo;re waiting for them to set up their login.
                    </p>
                    <div className="aw-access-actions">
                      <button className="agent-btn agent-btn-secondary agent-btn-sm" onClick={resend} disabled={resending}>
                        <ArrowClockwise size={14} weight="bold" /> {resending ? "Sending…" : "Resend set-up link"}
                      </button>
                      <button className="agent-btn agent-btn-ghost agent-btn-sm" onClick={copyLink} disabled={copying}>
                        <Copy size={14} weight="bold" /> {copying ? "Preparing…" : "Copy set-up link"}
                      </button>
                    </div>
                    <p className="aw-note">Prefer to send it yourself? Copy the link and share it by WhatsApp, text or while you&rsquo;re on a call.</p>
                  </>
                )}
              </div>
              <div className="aw-card">
                <h4>What they can do</h4>
                <ul className="aw-can">
                  <li><CheckCircle size={17} weight="fill" /><span>See the sales you progress for them in real time.</span></li>
                  <li><CheckCircle size={17} weight="fill" /><span>Follow the progress of each sale and view its documents.</span></li>
                  <li><CheckCircle size={17} weight="fill" /><span>They&rsquo;ll never see another agency&rsquo;s sales or any of your other clients.</span></li>
                </ul>
              </div>
            </div>

            <div className="aw-removezone">
              {detail.removed ? (
                <div className="aw-removerow">
                  <div className="aw-removetxt">
                    <span className="t">This client is removed</span>
                    <span className="d">{detail.name} is off your active Clients list. Reinstate them to start progressing sales for them again.</span>
                  </div>
                  <button type="button" className="aw-reinstatebtn" onClick={reinstateClient} disabled={removing}>{removing ? "Reinstating…" : "Reinstate client"}</button>
                </div>
              ) : !confirmRemove ? (
                <div className="aw-removerow">
                  <div className="aw-removetxt">
                    <span className="t">Remove this client</span>
                    <span className="d">Takes {detail.name} off your Clients list. Their completed sales and account stay, and you can reinstate them any time.</span>
                  </div>
                  <button type="button" className="aw-removebtn" onClick={() => setConfirmRemove(true)}>Remove client</button>
                </div>
              ) : (
                <div className="aw-removerow confirm">
                  <div className="aw-removetxt">
                    <span className="t">Remove {detail.name}?</span>
                    {/* in-progress = active + on-hold; the server blocks removal while
                        any are live, so only offer "Yes, remove" when there are none. */}
                    <span className="d">{detail.inProgress > 0 ? `They have ${detail.inProgress} in-progress ${detail.inProgress === 1 ? "sale" : "sales"}, so you'll need to complete or withdraw those first.` : "They'll move to your Removed list and lose access to their account. You can add them again later."}</span>
                  </div>
                  <div className="aw-removeactions">
                    {detail.inProgress > 0 ? (
                      <button type="button" className="agent-btn agent-btn-secondary agent-btn-sm" onClick={() => setConfirmRemove(false)}>OK</button>
                    ) : (
                      <>
                        <button type="button" className="agent-btn agent-btn-ghost agent-btn-sm" onClick={() => setConfirmRemove(false)} disabled={removing}>Cancel</button>
                        <button type="button" className="aw-removebtn danger" onClick={removeClient} disabled={removing}>{removing ? "Removing…" : "Yes, remove"}</button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
            </>
          )}
        </div>
      </SectionReveal>

      <style>{`
        .aw { width: 100%; }
        .aw-back { display: inline-flex; align-items: center; gap: 5px; background: none; border: none; color: var(--agent-text-muted); font-size: 13px; font-weight: 600; cursor: pointer; text-decoration: none; margin-bottom: 14px; transition: color .15s, transform .15s; }
        .aw-back:hover { color: var(--agent-coral-deep, #E2452A); transform: translateX(-2px); }

        .aw-head { display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; margin-bottom: 18px; }
        .aw-who { display: flex; align-items: center; gap: 16px; min-width: 0; }
        .aw-logo { width: 60px; height: 60px; border-radius: 16px; overflow: hidden; flex-shrink: 0; border: 0.5px solid var(--agent-border-subtle); display: grid; place-items: center; }
        .aw-logo img { width: 100%; height: 100%; object-fit: contain; display: block; padding: 7px; box-sizing: border-box; }
        .aw-logo-mono { color: #fff; font-weight: 800; font-size: 20px; }
        .aw-name { margin: 0 0 3px; font-size: clamp(22px, 3.4vw, 28px); font-weight: 820; letter-spacing: -0.02em; color: var(--agent-text-primary); }
        .aw-csub { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; font-size: 13px; color: var(--agent-text-muted); }
        .aw-dot { opacity: 0.5; }
        .aw-stat { display: inline-flex; align-items: center; gap: 5px; font-weight: 700; }
        .aw-stat.live { color: var(--agent-success, #2F7D53); } .aw-stat.live .d { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
        .aw-stat.invite { color: #B5831E; } :root[data-theme="dark"] .aw-stat.invite { color: #E0B050; }

        .aw-banner { display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; padding: 15px 18px; border-radius: 14px; border: 1px solid rgba(var(--agent-coral-rgb),0.25); background: rgba(var(--agent-coral-rgb),0.08); margin-bottom: 18px; }
        .aw-banner .tt { font-size: 13.5px; font-weight: 750; color: var(--agent-text-primary); }
        .aw-banner .ds { font-size: 12px; color: var(--agent-text-secondary); margin-top: 2px; }
        .aw-banner-right { min-width: 210px; flex: 1; max-width: 290px; }
        .aw-meter { height: 8px; border-radius: 999px; background: rgba(var(--agent-coral-rgb),0.18); overflow: hidden; margin-bottom: 6px; }
        .aw-meter i { display: block; height: 100%; background: linear-gradient(90deg, var(--agent-coral), var(--agent-coral-deep)); border-radius: 999px; transition: width .9s cubic-bezier(.22,1,.36,1); }
        .aw-legend { font-size: 10.5px; color: var(--agent-text-muted); }

        /* Tabs use the canonical .agent-tab / .agent-tab-bar (hover-preview
           underline + sliding active indicator); .aw-tabs just adds the rule
           line + spacing. */
        .aw-tabs { border-bottom: 1px solid var(--agent-border-subtle); margin-bottom: 18px; }
        .aw-panel { animation: aw-panelin .32s cubic-bezier(.22,1,.36,1) both; }
        @keyframes aw-panelin { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }

        .aw-cards { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
        @media (max-width: 760px) { .aw-cards { grid-template-columns: 1fr; } }
        .aw-card { background: var(--agent-glass-bg, rgba(255,255,255,0.5)); border: 1px solid var(--agent-border-subtle); border-radius: 15px; padding: 17px; -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px); }
        .aw-card.full { grid-column: 1 / -1; }
        .aw-card h4 { margin: 0 0 13px; font-size: 11.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: var(--agent-text-muted); }
        .aw-sales-hdr { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 13px; }
        .aw-sales-hdr h4 { margin: 0; }
        .aw-invoice-link { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 700; color: var(--agent-coral-ink, #BE3C1C); text-decoration: none; padding: 6px 8px; border-radius: 9px; border: none; margin-left: auto; transition: background .15s; }
        .aw-invoice-link:hover { background: var(--agent-hover-shade); }
        .aw-empty { font-size: 13px; color: var(--agent-text-muted); margin: 0; }

        .aw-ov { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
        .aw-ov-stat { text-align: center; }
        .aw-ov-stat .v { font-size: 26px; font-weight: 820; letter-spacing: -0.02em; color: var(--agent-text-primary); }
        .aw-ov-stat .k { font-size: 10.5px; color: var(--agent-text-muted); margin-top: 3px; }

        .aw-salerow { display: flex; align-items: center; gap: 12px; padding: 11px 0; border-top: 1px solid var(--agent-border-subtle); text-decoration: none; transition: padding .15s; }
        .aw-salerow:first-of-type { border-top: 0; }
        .aw-salerow:hover { padding-left: 4px; }
        .aw-salephoto { flex: none; width: 42px; height: 42px; border-radius: 9px; overflow: hidden; background: var(--agent-border-subtle); }
        .aw-salephoto img, .aw-salephoto .property-photo-fallback { display: block; width: 100%; height: 100%; object-fit: cover; }
        .aw-saleinfo { flex: 1; min-width: 0; display: flex; flex-direction: column; }
        .aw-salerow .ad { font-size: 13px; font-weight: 600; color: var(--agent-text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .aw-salesub { font-size: 11.5px; color: var(--agent-text-muted); margin-top: 1px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .aw-salechev { color: var(--agent-text-muted); flex-shrink: 0; }
        .aw-spill { font-size: 10px; font-weight: 700; padding: 4px 9px; border-radius: 999px; white-space: nowrap; flex-shrink: 0; }
        .aw-spill.active { background: rgba(100,116,139,0.14); color: var(--agent-text-secondary); }
        .aw-spill.done { background: rgba(47,125,83,0.14); color: var(--agent-success, #2F7D53); }
        .aw-spill.hold { background: rgba(201,125,26,0.16); color: #9A5B0E; }
        .aw-spill.exchanged { background: rgba(37,99,235,0.12); color: #1D4ED8; }
        .aw-spill.withdrawn { background: rgba(199,42,42,0.11); color: #C92A2A; }
        .aw-spill.muted { background: var(--agent-glass-bg, rgba(0,0,0,0.05)); color: var(--agent-text-muted); }
        :root[data-theme="dark"] .aw-spill.hold { background: rgba(251,191,36,0.16); color: #FBBF24; }
        :root[data-theme="dark"] .aw-spill.exchanged { background: rgba(59,130,246,0.20); color: #93C5FD; }
        :root[data-theme="dark"] .aw-spill.withdrawn { background: rgba(248,113,113,0.18); color: #F8A9A9; }
        .aw-link { appearance: none; background: none; border: none; cursor: pointer; font-size: 12.5px; color: var(--agent-coral-ink, #BE3C1C); font-weight: 700; margin-top: 10px; padding: 0; }
        .aw-link:hover { text-decoration: underline; }

        .aw-branding-intro { margin-bottom: 18px; }
        .aw-branding-intro h4 { margin: 0 0 6px; font-size: 11.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: var(--agent-text-muted); }
        .aw-branding-intro p { margin: 0; font-size: 13px; color: var(--agent-text-secondary); line-height: 1.6; max-width: 72ch; }
        .aw-note { font-size: 11px; color: var(--agent-text-muted); margin: 10px 0 0; }

        /* Read-only brand card for an independent agency (it manages its own brand). */
        .aw-brand-ro { margin-bottom: 22px; }
        .aw-brand-card { display: flex; align-items: center; gap: 14px; padding: 14px 16px; border-radius: 14px; border: 1px solid var(--agent-border-subtle); background: var(--agent-glass-bg, rgba(255,255,255,0.5)); -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px); }
        .aw-brand-swatch { display: grid; place-items: center; width: 54px; height: 54px; border-radius: 11px; flex-shrink: 0; overflow: hidden; border: 1px solid var(--agent-border-subtle); }
        .aw-brand-swatch img { width: 100%; height: 100%; object-fit: contain; }
        .aw-brand-mono { font-size: 22px; font-weight: 800; color: #fff; mix-blend-mode: difference; }
        .aw-brand-meta { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
        .aw-brand-name { font-size: 14px; font-weight: 700; color: var(--agent-text-primary); }
        .aw-brand-hex { font-size: 12px; color: var(--agent-text-muted); font-variant-numeric: tabular-nums; text-transform: uppercase; }

        .aw-accesstxt { display: flex; align-items: flex-start; gap: 8px; font-size: 12.5px; color: var(--agent-text-secondary); line-height: 1.6; margin: 0; }
        .aw-ok { color: var(--agent-coral-deep, #E2452A); flex-shrink: 0; margin-top: 1px; display: inline-flex; }
        .aw-access-actions { margin-top: 14px; display: flex; gap: 9px; flex-wrap: wrap; }
        .aw-can { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 11px; }
        .aw-can li { display: flex; align-items: flex-start; gap: 10px; font-size: 13px; color: var(--agent-text-secondary); line-height: 1.5; }
        .aw-can li svg { color: var(--agent-coral-deep, #E2452A); flex-shrink: 0; margin-top: 1px; }

        /* Inline rename (pending clients only) */
        .aw-name { display: inline-flex; align-items: center; gap: 9px; }
        .aw-nameedit-btn { display: inline-grid; place-items: center; width: 26px; height: 26px; border-radius: 8px; border: 1px solid var(--agent-border-subtle); background: var(--agent-surface, transparent); color: var(--agent-text-muted); cursor: pointer; opacity: 0; transform: translateY(1px); transition: opacity .15s, color .15s, border-color .15s; }
        .aw-who:hover .aw-nameedit-btn, .aw-nameedit-btn:focus-visible { opacity: 1; }
        .aw-nameedit-btn:hover { color: var(--agent-coral-deep, #E2452A); border-color: var(--agent-coral); }
        .aw-nameedit { display: flex; align-items: center; gap: 7px; margin: 0 0 3px; }
        .aw-nameinput { font-size: clamp(20px, 3.2vw, 26px); font-weight: 820; letter-spacing: -0.02em; color: var(--agent-text-primary); background: var(--agent-surface, #fff); border: 1px solid var(--agent-coral); border-radius: 10px; padding: 3px 10px; max-width: 420px; outline: none; font-family: inherit; }
        .aw-nameinput:disabled { opacity: 0.6; }
        .aw-namebtn { display: inline-grid; place-items: center; width: 34px; height: 34px; border-radius: 9px; border: 1px solid var(--agent-border-subtle); background: var(--agent-surface, transparent); color: var(--agent-text-muted); cursor: pointer; transition: color .15s, border-color .15s, background .15s; }
        .aw-namebtn:hover:not(:disabled) { color: var(--agent-text-primary); border-color: var(--agent-border-strong, rgba(0,0,0,0.2)); }
        .aw-namebtn.save { color: #fff; background: var(--agent-coral-deep, #E2452A); border-color: transparent; }
        .aw-namebtn.save:hover:not(:disabled) { background: var(--agent-coral, #FF6B4A); color: #fff; }
        .aw-namebtn:disabled { opacity: 0.55; cursor: default; }

        /* Remove client (Access tab footer) */
        .aw-removezone { margin-top: 16px; }
        .aw-removerow { display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; padding: 15px 17px; border-radius: 14px; border: 1px solid var(--agent-border-subtle); background: var(--agent-glass-bg, rgba(255,255,255,0.5)); -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px); transition: border-color .18s; }
        .aw-removerow.confirm { border-color: rgba(190,60,28,0.4); background: rgba(190,60,28,0.05); }
        .aw-removetxt { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
        .aw-removetxt .t { font-size: 13.5px; font-weight: 750; color: var(--agent-text-primary); }
        .aw-removetxt .d { font-size: 12px; color: var(--agent-text-muted); line-height: 1.5; max-width: 64ch; }
        .aw-removeactions { display: flex; align-items: center; gap: 9px; flex-shrink: 0; }
        .aw-removebtn { font-family: inherit; font-size: 12.5px; font-weight: 700; padding: 8px 15px; border-radius: 10px; border: 1px solid var(--agent-border-strong, rgba(0,0,0,0.16)); background: var(--agent-surface, transparent); color: var(--agent-coral-ink, #BE3C1C); cursor: pointer; white-space: nowrap; flex-shrink: 0; transition: background .15s, border-color .15s, color .15s; }
        .aw-removebtn:hover:not(:disabled) { border-color: var(--agent-coral-ink, #BE3C1C); background: rgba(190,60,28,0.06); }
        .aw-removebtn.danger { background: var(--agent-coral-ink, #BE3C1C); color: #fff; border-color: transparent; }
        .aw-removebtn.danger:hover:not(:disabled) { background: #a3300f; }
        .aw-removebtn:disabled { opacity: 0.55; cursor: default; }
        .aw-reinstatebtn { font-family: inherit; font-size: 12.5px; font-weight: 700; padding: 8px 15px; border-radius: 10px; border: 1px solid transparent; background: var(--agent-coral-deep, #E2452A); color: #fff; cursor: pointer; white-space: nowrap; flex-shrink: 0; transition: background .15s, filter .15s; }
        .aw-reinstatebtn:hover:not(:disabled) { filter: brightness(1.05); }
        .aw-reinstatebtn:disabled { opacity: 0.6; cursor: default; }

        @media (prefers-reduced-motion: reduce) { .aw-panel { animation: none; } .aw-meter i { transition: none; } .aw-nameedit-btn, .aw-namebtn, .aw-removerow, .aw-removebtn { transition: none; } }
      `}</style>
    </div>
  );
}
