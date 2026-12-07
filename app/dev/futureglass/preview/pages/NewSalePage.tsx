"use client";

// Add a new sale — the proof the floating-label FORM architecture holds at
// scale. Faithful to the real progressive "Add new sale" flow: a memo-of-sale
// drop zone that pre-fills the file, then a single progressive scroll that
// reveals Stage 2 only once the required core (Stage 1) is valid. Every text
// field is an SxFloatField (no permanent external labels); segment switches,
// switches and the async submit come from the .sx family. A live earnings
// dossier and readiness checklist track completeness on the side.
//
// Entirely simulated: nothing here parses a real memo, calls a server action or
// touches production. "Use sample memo" and a drop both run the same in-memory
// pre-fill; submit builds a valid PropertyFile and hands it to the shared store
// (p.addSale), which makes it appear in All Files — exactly as the real app
// behaves, but in-memory only.

import { useState, type ReactNode, type Dispatch, type SetStateAction } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  UploadSimple, FileArrowUp, House, CheckCircle, Circle, Plus, X, Scales,
  User, UsersThree, Note, Warning, CurrencyGbp, Sparkle, PaperPlaneTilt, ArrowCounterClockwise,
} from "@phosphor-icons/react";
import { usePreview } from "../state/preview-context";
import {
  TODAY,
  type PropertyFile, type Person, type Milestone, type ServiceType, type Tenure, type PurchaseType,
} from "../data/fixtures";
import { SxButton, SxSegmented, SxFloatField, SxSwitch } from "../../studio/primitives";
import { SPRING } from "../../studio/motion";
import { PkPageHead, PkSection, PkCard, PxBtn, fmtGBP } from "../kit/PageKit";

// ── milestone ladder for a brand-new "offer" file: first current, rest to do ──
const MEMO_STEPS: { code: string; name: string; side: Milestone["side"]; resp: Milestone["responsible"] }[] = [
  { code: "VM01", name: "Memo of sale issued", side: "vendor", resp: null },
  { code: "VM05", name: "Vendor solicitor instructed", side: "vendor", resp: "client" },
  { code: "PM05", name: "Buyer solicitor instructed", side: "purchaser", resp: "client" },
  { code: "PM09", name: "Searches ordered", side: "purchaser", resp: "solicitor" },
  { code: "VM12", name: "Draft contracts issued", side: "vendor", resp: "solicitor" },
  { code: "PM14", name: "Enquiries raised", side: "purchaser", resp: "solicitor" },
  { code: "VM15", name: "Enquiries answered", side: "vendor", resp: "solicitor" },
  { code: "PM18", name: "Searches returned", side: "purchaser", resp: "solicitor" },
  { code: "PM20", name: "Mortgage offer issued", side: "purchaser", resp: "client" },
  { code: "PM24", name: "Deposit received", side: "purchaser", resp: "client" },
  { code: "VM18", name: "Contracts exchanged", side: "vendor", resp: "solicitor" },
  { code: "VM20", name: "Completion", side: "vendor", resp: "solicitor" },
];
const freshMilestones = (): Milestone[] =>
  MEMO_STEPS.map((s, i) => ({ code: s.code, name: s.name, side: s.side, state: i === 0 ? "current" : "todo", responsible: s.resp }));

// a running counter so each created sale gets a stable "HR-NEW-n" reference
let liveSeq = 0;

type ContactDraft = { name: string; phone: string; email: string };
const emptyContact = (): ContactDraft => ({ name: "", phone: "", email: "" });
const parseNum = (s: string) => {
  const n = Number(s.replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : 0;
};
const contactHasReach = (c: ContactDraft) => !!c.name.trim() && (!!c.phone.trim() || !!c.email.trim());
const contactNamed = (c: ContactDraft) => !!c.name.trim();

export function NewSalePage() {
  const p = usePreview();
  const mobile = p.viewport === "mobile";

  // flow
  const [started, setStarted] = useState(false);
  const [fromMemo, setFromMemo] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  // Stage 1 — required core
  const [serviceType, setServiceType] = useState<ServiceType>("self");
  const [street, setStreet] = useState("");
  const [town, setTown] = useState("");
  const [postcode, setPostcode] = useState("");
  const [tenure, setTenure] = useState<Tenure | "">("");
  const [purchaseType, setPurchaseType] = useState<PurchaseType | "">("");

  // Stage 2 — people, solicitors, earnings, note
  const [sellers, setSellers] = useState<ContactDraft[]>([emptyContact()]);
  const [buyers, setBuyers] = useState<ContactDraft[]>([emptyContact()]);
  const [sellerSolFirm, setSellerSolFirm] = useState("");
  const [sellerSolContact, setSellerSolContact] = useState("");
  const [buyerSolFirm, setBuyerSolFirm] = useState("");
  const [buyerSolContact, setBuyerSolContact] = useState("");
  const [isReferral, setIsReferral] = useState(false);
  const [referralFee, setReferralFee] = useState("");
  const [hasBroker, setHasBroker] = useState(false);
  const [brokerFirm, setBrokerFirm] = useState("");
  const [brokerContact, setBrokerContact] = useState("");
  const [price, setPrice] = useState("");
  const [feePct, setFeePct] = useState("");
  const [note, setNote] = useState("");

  // ── derived validation ──────────────────────────────────────────────────────
  const pcClean = postcode.trim().toUpperCase();
  const pcValid = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/.test(pcClean);
  const pcError = postcode.trim().length > 0 && !pcValid ? "Check the postcode format" : null;

  const addressSet = !!street.trim() && !!town.trim() && !!postcode.trim() && pcValid;
  const stage1Valid = addressSet && !!tenure && !!purchaseType;
  const showStage2 = started && stage1Valid;

  const outsourced = serviceType === "outsourced";
  const sellerNamed = sellers.some(contactNamed);
  const buyerNamed = buyers.some(contactNamed);
  const sellerReach = sellers.some(contactHasReach);
  const buyerReach = buyers.some(contactHasReach);
  const solsSet = !!sellerSolFirm.trim() && !!sellerSolContact.trim() && !!buyerSolFirm.trim() && !!buyerSolContact.trim();

  const issues: string[] = [];
  if (!stage1Valid) issues.push("Complete the property address, tenure and purchase type");
  if (outsourced) {
    if (!sellerReach) issues.push("Add a seller with a name and a phone number or email");
    if (!buyerReach) issues.push("Add a buyer with a name and a phone number or email");
    if (!solsSet) issues.push("Add both solicitor firms and their named contacts");
  } else {
    if (!sellerNamed) issues.push("Add at least one seller");
    if (!buyerNamed) issues.push("Add at least one buyer");
  }
  const canSubmit = issues.length === 0;

  const pricePence = Math.round(parseNum(price) * 100);
  const feePercent = parseNum(feePct);
  const feePence = Math.round(pricePence * (feePercent / 100));

  // ── actions ───────────────────────────────────────────────────────────────
  function startManual() {
    setStarted(true);
    setFromMemo(false);
  }
  function useSampleMemo() {
    // simulated memo read — invented data (Law 20), no real parse/fetch.
    setServiceType("self");
    setStreet("22 Fairholme Road");
    setTown("Harrow");
    setPostcode("HA1 4QJ");
    setTenure("freehold");
    setPurchaseType("mortgage");
    setSellers([{ name: "Daniel Whitmore", phone: "07700 900455", email: "d.whitmore@example.com" }]);
    setBuyers([{ name: "Priya Natarajan", phone: "07700 900622", email: "priya.n@example.com" }]);
    setSellerSolFirm("Oakfield Legal");
    setSellerSolContact("A. Okafor");
    setBuyerSolFirm("Bramley & Co");
    setBuyerSolContact("L. Bramley");
    setPrice("565000");
    setFeePct("1.1");
    setNote("Vendor keen to exchange before the spring. Prefers updates by phone.");
    setStarted(true);
    setFromMemo(true);
  }
  function startOver() {
    setStarted(false);
    setFromMemo(false);
    setServiceType("self");
    setStreet(""); setTown(""); setPostcode("");
    setTenure(""); setPurchaseType("");
    setSellers([emptyContact()]); setBuyers([emptyContact()]);
    setSellerSolFirm(""); setSellerSolContact(""); setBuyerSolFirm(""); setBuyerSolContact("");
    setIsReferral(false); setReferralFee(""); setHasBroker(false); setBrokerFirm(""); setBrokerContact("");
    setPrice(""); setFeePct(""); setNote("");
  }

  const toPeople = (list: ContactDraft[]): Person[] =>
    list.filter(contactNamed).map((c, i) => ({
      name: c.name.trim(),
      phone: c.phone.trim() || undefined,
      email: c.email.trim() || undefined,
      isPrincipal: i === 0,
    }));

  async function submit(): Promise<boolean> {
    if (!canSubmit) return false;
    // a short pause so the submit morphs to its loading→success state
    await new Promise((r) => window.setTimeout(r, 650));
    liveSeq += 1;
    const stamp = `${liveSeq}-${Date.now()}`;
    const hue = Math.abs(street.split("").reduce((a, ch) => a + ch.charCodeAt(0), 0) * 7) % 360;
    const file: PropertyFile = {
      id: `file-live-${stamp}`,
      ref: `HR-NEW-${liveSeq}`,
      line1: street.trim(),
      town: town.trim(),
      postcode: pcClean,
      status: "active",
      stage: "offer",
      stageLabel: "Offer accepted",
      progress: 8,
      serviceType,
      tenure: tenure as Tenure,
      purchaseType: purchaseType as PurchaseType,
      pricePence,
      feePence,
      feePercent: feePercent || undefined,
      createdAt: TODAY,
      expectedExchange: null,
      completionDate: null,
      exchangedAt: null,
      withdrawnAt: null,
      soldForPence: null,
      assignedTo: "a-alex",
      progressor: outsourced ? "a-ruth" : null,
      photoHue: hue,
      health: {
        risk: "none",
        onTrack: true,
        overdueTasks: 0,
        escalatedTasks: 0,
        lastActivityAt: TODAY,
        lastActivityLabel: "Just now",
        nextStep: { text: "Issue the memo of sale and instruct solicitors", tone: "neutral" },
        pace: "on_track",
      },
      vendors: toPeople(sellers),
      purchasers: toPeople(buyers),
      solicitors: {
        vendorFirm: sellerSolFirm.trim() || undefined,
        vendorContact: sellerSolContact.trim() || undefined,
        purchaserFirm: buyerSolFirm.trim() || undefined,
        purchaserContact: buyerSolContact.trim() || undefined,
      },
      chainId: null,
      milestones: freshMilestones(),
      notes: note.trim() ? [{ id: `note-live-${stamp}`, text: note.trim(), colour: "#CDE7FF" }] : [],
    };
    p.addSale(file);
    p.navigate("file", file.id);
    return true;
  }

  // ── render ──────────────────────────────────────────────────────────────────
  return (
    <div className="px-enter">
      <PkPageHead
        eyebrow="New sale"
        title="Add a new sale"
        sub="Drop a memo of sale to pre-fill the file, or enter the details by hand. We'll set up the milestones, reminders and client portal from here."
        actions={started ? <PxBtn variant="text" icon={<ArrowCounterClockwise size={15} />} onClick={startOver}>Start over</PxBtn> : undefined}
      />

      {!started ? (
        <DropZone dragOver={dragOver} setDragOver={setDragOver} onSample={useSampleMemo} onManual={startManual} />
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr" : "minmax(0,1fr) 340px", gap: 16, alignItems: "start" }}>
          {/* ───────── form column ───────── */}
          <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 16 }}>
            {fromMemo && (
              <PkCard className="pad" style={{ display: "flex", alignItems: "center", gap: 10, background: "var(--sx-ok-bg)", borderColor: "var(--sx-ok-bd)" }}>
                <Sparkle size={18} weight="fill" style={{ color: "var(--sx-ok)", flex: "none" }} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 540, color: "var(--sx-text)" }}>Memo of sale read</div>
                  <div className="pk-metaline" style={{ fontSize: 12 }}>We've pre-filled the file below. Review and adjust anything before you create the sale.</div>
                </div>
              </PkCard>
            )}

            {/* STAGE 1 — required core */}
            <PkCard className="pad">
              <StageHead n={1} title="The sale" note="The core details we need to open the file" done={stage1Valid} />

              <GroupLabel>Who will progress this file?</GroupLabel>
              <SxSegmented<ServiceType>
                value={serviceType}
                onChange={setServiceType}
                options={[{ value: "self", label: "Self-progress" }, { value: "outsourced", label: "Send to us" }]}
              />
              <p className="pk-metaline" style={{ fontSize: 12, marginTop: 8 }}>
                {outsourced ? "Our progression team will run this file for you, so we'll need the full contact and solicitor details below." : "You'll progress this file. Add as much detail as you have."}
              </p>

              <GroupLabel>Property address</GroupLabel>
              <FieldStack>
                <SxFloatField label="Street address" value={street} onChange={setStreet} required />
                <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr" : "1fr 1fr", gap: 12 }}>
                  <SxFloatField label="Town or city" value={town} onChange={setTown} required />
                  <SxFloatField label="Postcode" value={postcode} onChange={setPostcode} required help="For example HA5 3QP" error={pcError} />
                </div>
              </FieldStack>

              <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr" : "1fr 1fr", gap: 20, marginTop: 4 }}>
                <div>
                  <GroupLabel>Tenure</GroupLabel>
                  <SxSegmented<Tenure>
                    size="sm"
                    value={tenure as Tenure}
                    onChange={setTenure}
                    options={[{ value: "freehold", label: "Freehold" }, { value: "leasehold", label: "Leasehold" }, { value: "share_of_freehold", label: "Share of freehold" }]}
                  />
                </div>
                <div>
                  <GroupLabel>Purchase type</GroupLabel>
                  <SxSegmented<PurchaseType>
                    size="sm"
                    value={purchaseType as PurchaseType}
                    onChange={setPurchaseType}
                    options={[{ value: "mortgage", label: "Mortgage" }, { value: "cash", label: "Cash" }, { value: "cash_from_proceeds", label: "Cash from proceeds" }]}
                  />
                </div>
              </div>

              {!stage1Valid && (
                <p className="pk-metaline" style={{ fontSize: 12, marginTop: 14, color: "var(--sx-text-3)" }}>
                  The rest of the file opens once the address, tenure and purchase type are in.
                </p>
              )}
            </PkCard>

            {/* STAGE 2 — revealed when Stage 1 is valid */}
            <AnimatePresence initial={false}>
              {showStage2 && (
                <motion.div
                  key="stage2"
                  initial={p.motionLevel === "reduced" ? { opacity: 0 } : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={p.motionLevel === "reduced" ? { duration: 0.12 } : SPRING.layout}
                  style={{ display: "flex", flexDirection: "column", gap: 16 }}
                >
                  {/* Contacts */}
                  <PkCard className="pad">
                    <StageHead n={2} title="People" note="Who is buying and selling" done={outsourced ? (sellerReach && buyerReach) : (sellerNamed && buyerNamed)} />
                    <ContactList
                      heading="Sellers"
                      icon={<User size={15} />}
                      list={sellers}
                      setList={setSellers}
                      addLabel="Add seller"
                      removeLabel="Remove seller"
                      mobile={mobile}
                    />
                    <div style={{ height: 1, background: "var(--sx-hair)", margin: "18px 0" }} />
                    <ContactList
                      heading="Buyers"
                      icon={<UsersThree size={15} />}
                      list={buyers}
                      setList={setBuyers}
                      addLabel="Add buyer"
                      removeLabel="Remove buyer"
                      mobile={mobile}
                    />
                  </PkCard>

                  {/* Solicitors & broker */}
                  <PkCard className="pad">
                    <div className="pk-card-title" style={{ marginBottom: 14 }}><Scales size={16} /> Solicitors &amp; broker</div>
                    <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr" : "1fr 1fr", gap: 20 }}>
                      <div>
                        <GroupLabel tight>Seller's solicitor</GroupLabel>
                        <FieldStack>
                          <SxFloatField label="Firm" value={sellerSolFirm} onChange={setSellerSolFirm} required={outsourced} />
                          <SxFloatField label="Named contact" value={sellerSolContact} onChange={setSellerSolContact} required={outsourced} />
                        </FieldStack>
                      </div>
                      <div>
                        <GroupLabel tight>Buyer's solicitor</GroupLabel>
                        <FieldStack>
                          <SxFloatField label="Firm" value={buyerSolFirm} onChange={setBuyerSolFirm} required={outsourced} />
                          <SxFloatField label="Named contact" value={buyerSolContact} onChange={setBuyerSolContact} required={outsourced} />
                        </FieldStack>
                      </div>
                    </div>

                    <div style={{ height: 1, background: "var(--sx-hair)", margin: "18px 0" }} />
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 540, color: "var(--sx-text)" }}>This sale came from a referral</div>
                        <div className="pk-metaline" style={{ fontSize: 12 }}>Track an introducer fee against the sale</div>
                      </div>
                      <SxSwitch checked={isReferral} onChange={setIsReferral} label={isReferral ? "Yes" : "No"} />
                    </div>
                    <AnimatePresence initial={false}>
                      {isReferral && (
                        <motion.div key="ref" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.18 }} style={{ overflow: "hidden" }}>
                          <div style={{ paddingTop: 12, maxWidth: mobile ? "100%" : 220 }}>
                            <SxFloatField label="Referral fee" value={referralFee} onChange={setReferralFee} prefix="£" optional />
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    <div style={{ height: 1, background: "var(--sx-hair)", margin: "18px 0" }} />
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 540, color: "var(--sx-text)" }}>Mortgage broker involved</div>
                        <div className="pk-metaline" style={{ fontSize: 12 }}>Add the broker to keep them in the loop (optional)</div>
                      </div>
                      <SxSwitch checked={hasBroker} onChange={setHasBroker} label={hasBroker ? "Yes" : "No"} />
                    </div>
                    <AnimatePresence initial={false}>
                      {hasBroker && (
                        <motion.div key="broker" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.18 }} style={{ overflow: "hidden" }}>
                          <div style={{ paddingTop: 12, display: "grid", gridTemplateColumns: mobile ? "1fr" : "1fr 1fr", gap: 12 }}>
                            <SxFloatField label="Broker firm" value={brokerFirm} onChange={setBrokerFirm} optional />
                            <SxFloatField label="Named contact" value={brokerContact} onChange={setBrokerContact} optional />
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </PkCard>

                  {/* Earnings */}
                  <PkCard className="pad">
                    <div className="pk-card-title" style={{ marginBottom: 14 }}><CurrencyGbp size={16} /> Price &amp; your fee</div>
                    <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr" : "1fr 1fr", gap: 12 }}>
                      <SxFloatField label="Agreed sale price" value={price} onChange={setPrice} prefix="£" type="text" />
                      <SxFloatField label="Fee rate %" value={feePct} onChange={setFeePct} type="text" help="Percent of the sale price" />
                    </div>
                    <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, marginTop: 6, paddingTop: 14, borderTop: "1px solid var(--sx-hair)" }}>
                      <span className="pk-stat-label">Your fee on this sale</span>
                      <span style={{ fontSize: 22, fontWeight: 540, letterSpacing: "-0.01em", fontVariantNumeric: "tabular-nums", color: "var(--sx-text)" }}>
                        {pricePence > 0 && feePercent > 0 ? fmtGBP(feePence) : "—"}
                      </span>
                    </div>
                  </PkCard>

                  {/* Notes */}
                  <PkCard className="pad">
                    <div className="pk-card-title" style={{ marginBottom: 14 }}><Note size={16} /> Setup note</div>
                    <SxFloatField label="Anything the team should know from the outset" value={note} onChange={setNote} multiline rows={3} optional />
                  </PkCard>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* ───────── live dossier column ───────── */}
          <Dossier
            mobile={mobile}
            outsourced={outsourced}
            line1={street}
            town={town}
            postcode={pcClean}
            feeLabel={pricePence > 0 && feePercent > 0 ? fmtGBP(feePence) : "—"}
            priceLabel={pricePence > 0 ? fmtGBP(pricePence) : "—"}
            checks={[
              { label: "Property address", ok: addressSet },
              { label: "Tenure", ok: !!tenure },
              { label: "Purchase type", ok: !!purchaseType },
              { label: outsourced ? "Seller with contact details" : "At least one seller", ok: outsourced ? sellerReach : sellerNamed },
              { label: outsourced ? "Buyer with contact details" : "At least one buyer", ok: outsourced ? buyerReach : buyerNamed },
              ...(outsourced ? [{ label: "Both solicitors named", ok: solsSet }] : []),
            ]}
            issues={issues}
            canSubmit={canSubmit}
            onSubmit={submit}
          />
        </div>
      )}
    </div>
  );
}

/* ── drop zone hero ─────────────────────────────────────────────────────────── */
function DropZone({ dragOver, setDragOver, onSample, onManual }: {
  dragOver: boolean; setDragOver: (v: boolean) => void; onSample: () => void; onManual: () => void;
}) {
  return (
    <PkSection>
      <div
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => { e.preventDefault(); setDragOver(false); onSample(); }}
        style={{
          border: `1.5px dashed ${dragOver ? "var(--coral)" : "var(--sx-border)"}`,
          borderRadius: "var(--sx-r-card)",
          background: dragOver ? "var(--sx-selected)" : "var(--sx-surface)",
          padding: "40px 28px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
          gap: 14,
          transition: "border-color var(--sx-dur-base) var(--sx-ease), background-color var(--sx-dur-base) var(--sx-ease)",
        }}
      >
        <span style={{ width: 56, height: 56, borderRadius: 16, display: "grid", placeItems: "center", background: "var(--sx-sunken)", color: dragOver ? "var(--coral-ink)" : "var(--sx-text-2)" }}>
          <FileArrowUp size={26} weight={dragOver ? "fill" : "regular"} />
        </span>
        <div>
          <div style={{ fontSize: 16, fontWeight: 560, color: "var(--sx-text)", letterSpacing: "-0.01em" }}>Drop a memo of sale, or fill in manually</div>
          <p className="pk-sub" style={{ marginTop: 6, maxWidth: "46ch", marginLeft: "auto", marginRight: "auto" }}>
            Drop a memo here and we'll read the address, parties and solicitors into the file. You can review everything before it's created.
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center", marginTop: 2 }}>
          <PxBtn variant="primary" icon={<UploadSimple size={15} />} onClick={onSample}>Use sample memo</PxBtn>
          <PxBtn variant="secondary" icon={<House size={15} />} onClick={onManual}>Fill in manually</PxBtn>
        </div>
      </div>
    </PkSection>
  );
}

/* ── small building blocks ──────────────────────────────────────────────────── */
function StageHead({ n, title, note, done }: { n: number; title: string; note: string; done: boolean }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
      <span style={{
        width: 24, height: 24, borderRadius: 999, flex: "none", display: "grid", placeItems: "center",
        fontSize: 12, fontWeight: 600, fontVariantNumeric: "tabular-nums",
        background: done ? "var(--sx-ok-bg)" : "var(--sx-sunken)",
        color: done ? "var(--sx-ok)" : "var(--sx-text-2)",
        border: `1px solid ${done ? "var(--sx-ok-bd)" : "var(--sx-hair)"}`,
      }}>
        {done ? <CheckCircle size={16} weight="fill" /> : n}
      </span>
      <div style={{ minWidth: 0 }}>
        <div className="pk-card-title">{title}</div>
        <div className="pk-metaline" style={{ fontSize: 12 }}>{note}</div>
      </div>
    </div>
  );
}

function GroupLabel({ children, tight }: { children: ReactNode; tight?: boolean }) {
  return (
    <div className="pk-stat-label" style={{ marginTop: tight ? 0 : 20, marginBottom: 10, fontWeight: 540, color: "var(--sx-text-2)" }}>
      {children}
    </div>
  );
}

function FieldStack({ children }: { children: ReactNode }) {
  return <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>{children}</div>;
}

function ContactList({ heading, icon, list, setList, addLabel, removeLabel, mobile }: {
  heading: string; icon: ReactNode; list: ContactDraft[]; setList: Dispatch<SetStateAction<ContactDraft[]>>;
  addLabel: string; removeLabel: string; mobile: boolean;
}) {
  const update = (i: number, field: keyof ContactDraft, v: string) =>
    setList((s) => s.map((c, x) => (x === i ? { ...c, [field]: v } : c)));
  const remove = (i: number) => setList((s) => (s.length <= 1 ? s : s.filter((_, x) => x !== i)));
  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 12 }}>
        <span className="pk-stat-label" style={{ fontWeight: 540, color: "var(--sx-text-2)", display: "inline-flex", alignItems: "center", gap: 7 }}>{icon} {heading}</span>
        <PxBtn variant="tertiary" size="sm" icon={<Plus size={14} />} onClick={() => setList((s) => [...s, emptyContact()])}>{addLabel}</PxBtn>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {list.map((c, i) => (
          <div key={i} style={{ padding: 14, borderRadius: 12, background: "var(--sx-sunken)", border: "1px solid var(--sx-hair)" }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
              <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
                <SxFloatField label="Full name" value={c.name} onChange={(v) => update(i, "name", v)} required />
                <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr" : "1fr 1fr", gap: 12 }}>
                  <SxFloatField label="Phone" value={c.phone} onChange={(v) => update(i, "phone", v)} type="tel" optional />
                  <SxFloatField label="Email" value={c.email} onChange={(v) => update(i, "email", v)} type="email" optional />
                </div>
              </div>
              {list.length > 1 && (
                <PxBtn variant="text" size="sm" icon={<X size={15} />} onClick={() => remove(i)} title={removeLabel} />
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── live earnings dossier + readiness + submit ─────────────────────────────── */
function Dossier({ mobile, outsourced, line1, town, postcode, feeLabel, priceLabel, checks, issues, canSubmit, onSubmit }: {
  mobile: boolean; outsourced: boolean; line1: string; town: string; postcode: string;
  feeLabel: string; priceLabel: string; checks: { label: string; ok: boolean }[];
  issues: string[]; canSubmit: boolean; onSubmit: () => Promise<boolean>;
}) {
  const addressLine = line1.trim() ? `${line1.trim()}${town.trim() ? `, ${town.trim()}` : ""} ${postcode}`.trim() : "No address yet";
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, position: mobile ? "static" : "sticky", top: 4 }}>
      <PkCard className="pad">
        <span className="pk-card-title" style={{ fontSize: 14 }}>Earnings dossier</span>
        <div style={{ marginTop: 12 }}>
          <div className="pk-stat-label">Your fee on this sale</div>
          <div style={{ fontSize: 30, fontWeight: 520, letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums", color: "var(--sx-text)", lineHeight: 1.05, marginTop: 2 }}>{feeLabel}</div>
        </div>
        <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 10 }}>
          <Row label="Sale price" value={priceLabel} />
          <Row label="Service" value={outsourced ? "Send to us" : "Self-progress"} />
          <Row label="Property" value={addressLine} wrap />
        </div>
      </PkCard>

      <PkCard className="pad">
        <span className="pk-card-title" style={{ fontSize: 14 }}>Ready to create</span>
        <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 10 }}>
          {checks.map((c) => (
            <div key={c.label} style={{ display: "flex", alignItems: "center", gap: 9 }}>
              {c.ok
                ? <CheckCircle size={17} weight="fill" style={{ color: "var(--sx-ok)", flex: "none" }} />
                : <Circle size={17} style={{ color: "var(--sx-text-3)", flex: "none" }} />}
              <span style={{ fontSize: 13, color: c.ok ? "var(--sx-text)" : "var(--sx-text-2)" }}>{c.label}</span>
            </div>
          ))}
        </div>
      </PkCard>

      {issues.length > 0 && (
        <PkCard className="pad" style={{ background: "var(--sx-warn-bg)", borderColor: "var(--sx-warn-bd)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
            <Warning size={16} weight="fill" style={{ color: "var(--sx-warn)" }} />
            <span style={{ fontSize: 13.5, fontWeight: 560, color: "var(--sx-text)" }}>Before you can create this sale</span>
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 6 }}>
            {issues.map((it) => (
              <li key={it} style={{ fontSize: 12.5, color: "var(--sx-text-2)", lineHeight: 1.4 }}>{it}</li>
            ))}
          </ul>
        </PkCard>
      )}

      <SxButton full size="lg" icon={<PaperPlaneTilt size={16} />} disabled={!canSubmit} onRun={onSubmit} successLabel="Sale created">
        Create sale
      </SxButton>
    </div>
  );
}

function Row({ label, value, wrap }: { label: string; value: string; wrap?: boolean }) {
  return (
    <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
      <span className="pk-stat-label" style={{ flex: "none" }}>{label}</span>
      <span style={{ fontSize: 13, fontWeight: 520, color: "var(--sx-text)", textAlign: "right", fontVariantNumeric: "tabular-nums", overflowWrap: wrap ? "anywhere" : undefined }}>{value}</span>
    </div>
  );
}
