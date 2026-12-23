"use client";

import { useState, useRef, useEffect, useContext } from "react";
import { SessionContext } from "next-auth/react";
import { resumeChaseOperation } from "@/lib/reminders/chase-operation";
import type { CSSProperties } from "react";
import { createPortal } from "react-dom";
import { buttonClasses } from "@/components/arc/button/button";
import { usePortalTheme } from "@/lib/agent/use-portal-theme";
import { AnchoredPanel } from "@/components/ui/Popover";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import { useAgentToast } from "@/components/agent/AgentToaster";
import { X, EnvelopeSimple, ChatText, Sparkle, PaperPlaneTilt, CircleNotch, CaretDown, CaretUp, Plus, ArrowSquareOut, ArrowsClockwise } from "@phosphor-icons/react";
import { useAiEnabled } from "@/components/ai/AiEnabledProvider";
import { ContactAvatar } from "@/components/ui/Avatar";
import { LabelInput } from "@/components/ui/LabelInput";
import { MessageEditor, type MessageAttachment, type SigStyle } from "@/components/compose/MessageEditor";
import type { SignatureStyleOption } from "@/lib/email/signature-options";
import { ChaseSentOffers, type SentOffersCtx } from "@/components/chase/ChaseSentOffers";
import { textToHtml, htmlToText, isHtmlEmpty } from "@/lib/chase/rich-text";
import { defaultRecipient, recipientRoleLabel, isSolicitorRecipient } from "@/lib/services/chase-recipients";
import { createContactAction } from "@/app/actions/contacts";
import { saveSolicitorsAction } from "@/app/actions/transactions";
import { sendEnquiryChaseAction } from "@/app/actions/enquiries";
import { titleCaseKeepAcronyms } from "@/lib/utils";
import { cleanPhone, formatUKPhone } from "@/lib/utils/address";
import { SheetBandHeader, SHEET_BAND_STYLE } from "@/components/ui/SheetHeader";
import { RecipientHeaderCard } from "@/components/ui/RecipientHeaderCard";
import { GlassDrawer } from "@/components/ui/GlassDrawer";

type Channel = "email" | "whatsapp";
type Tone = "Friendly" | "Professional" | "Polite Yet Firm" | "Chase Up" | "Urgent" | "Final Reminder";

const TONES: Tone[] = ["Friendly", "Professional", "Polite Yet Firm", "Chase Up", "Urgent", "Final Reminder"];

function autoTone(chaseCount: number): Tone {
  const map: Tone[] = ["Friendly", "Professional", "Polite Yet Firm", "Chase Up", "Urgent", "Final Reminder"];
  return map[Math.min(chaseCount - 1, map.length - 1)] ?? "Friendly";
}

// Tone pill colours are a functional scale — must not theme
const TONE_META: Record<Tone, { pill: string; dot: string }> = {
  "Friendly":        { pill: "#dcfce7", dot: "#16a34a" },
  "Professional":    { pill: "#dbeafe", dot: "#2563eb" },
  "Polite Yet Firm": { pill: "#fef9c3", dot: "#ca8a04" },
  "Chase Up":        { pill: "#ffedd5", dot: "#ea580c" },
  "Urgent":          { pill: "#fee2e2", dot: "#dc2626" },
  "Final Reminder":  { pill: "#fecaca", dot: "#991b1b" },
};

const TONE_DISPLAY: Record<Tone, string> = {
  "Friendly":        "Friendly",
  "Professional":    "Professional",
  "Polite Yet Firm": "Polite yet firm",
  "Chase Up":        "Chase up",
  "Urgent":          "Urgent",
  "Final Reminder":  "Final reminder",
};

interface MilestoneRef {
  chaseTaskId: string;
  name: string;
  chaseCount: number;
}

interface Contact {
  id: string;
  name: string;
  roleType: string;
  email?: string | null;
  phone?: string | null;
  // Contact headshot, when one is on file. No initials-in-circle fallback — a
  // contact with no photo simply shows no avatar.
  avatarUrl?: string | null;
  // Set on injected solicitor recipients (see lib/services/chase-recipients.ts).
  // Client contacts arrive without these.
  side?: "vendor" | "purchaser" | null;
  secondaryEmail?: string | null; // solicitor assistant address, auto-CC'd
  firmName?: string | null;       // solicitor firm, for the recipient label
}

interface ChaseDrawerProps {
  chaseTaskId: string;
  transactionId: string;
  propertyAddress: string;
  // The file's photo, when it has one. Falls back to the app's property
  // placeholder image when absent (never an empty tile).
  propertyPhotoUrl?: string | null;
  milestoneName: string;
  chaseCount: number;
  contacts: Contact[];
  milestones?: MilestoneRef[];
  // Default role for the empty-state "add a contact" form, set to the chase's
  // side when the caller knows it (single-side row/early chase). Chase-all leaves
  // it unset and the form defaults to Vendor.
  defaultAddRole?: "vendor" | "purchaser";
  // Which party owns the step being chased (from the milestone action-holder
  // map). A solicitor-owned step pre-selects the side's solicitor as the
  // recipient; a client step (or unset) pre-selects the client, as before.
  preferRole?: "client" | "solicitor";
  onClose: () => void;
  onSent: () => void;
  // Fired the moment the chase actually sends (before the "Sent" offers panel),
  // so the caller can clear the item from its list immediately rather than
  // waiting for the drawer to be dismissed. onSent then only handles dismissal.
  onChaseSent?: () => void;
  shellSendFeedback?: boolean | "hub";
  /** Canonical review fixture. Network operations and external handoffs are disabled. */
  specimen?: boolean;
  specimenDraft?: { html: string; outcome: "failed" | "uncertain" };
  // ENQUIRY MODE (Hub "enquiries need a nudge"). The recipient (court solicitor) +
  // CC (the side's clients) come through the normal `contacts` + preferRole path —
  // identical to how the enquiry REMINDER renders, so the UI matches exactly. This
  // flag only swaps the LOGIC: the enquiry-aware Generate
  // (/api/ai/generate-enquiry-chase) and Send (sendEnquiryChaseAction, which adds
  // the /s/ update link + resets the loop's quiet clock). Absent => byte-identical
  // to before (zero blast radius for every existing chase).
  enquiry?: boolean;
  // audit 1.2: the court this drawer opened against. Passed to the send so it can
  // refuse (preserving the draft) if a colleague moves the enquiry to the other
  // solicitor mid-compose, rather than silently redirecting the email.
  intendedCourt?: "seller_solicitor" | "buyer_solicitor";
  // Forward GlassDrawer surface (critique #271). Defaults off so production is
  // byte-for-byte unchanged; the drawers-compare workspace passes it true.
  glass?: boolean;
}

type SendResult = { ok: boolean; emailSent?: boolean; historyRecorded?: boolean; error?: string; message?: string; replay?: boolean; unconfirmed?: boolean; status?: string };

function TonePill({ tone }: { tone: Tone }) {
  // Coloured dot on the functional tone scale, no filled chip behind it.
  const { dot } = TONE_META[tone];
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 7,
      fontSize: 12.5, fontWeight: 600, color: "var(--agent-text-primary)",
    }}>
      <span style={{ width: 7, height: 7, borderRadius: "50%", background: dot, flexShrink: 0 }} />
      {TONE_DISPLAY[tone]}
    </span>
  );
}

// Per-step chase history label for the Chase all step list. Each step has its
// own count, so a bundle can mix "never chased" with "chased twice".
function stepChaseLabel(count: number): string {
  if (count <= 0) return "Not chased yet";
  if (count === 1) return "Chased once";
  return `Chased ${count} times`;
}

// Default email subject, pre-set but editable:
//   - Solicitor recipient → "Purchase/Sale of <address>" (their side).
//   - Client recipient (seller / buyer / broker) → "Your <purchase|sale> of
//     <first line of address> - Progression" (side from buyer vs seller).
function recipientSubject(
  r: { side?: "vendor" | "purchaser" | null; roleType: string; name: string } | null,
  address: string,
): string {
  if (!r) return `Sale of ${address}`;
  if (r.roleType === "solicitor") {
    const side = r.side ?? "vendor";
    return `${side === "purchaser" ? "Purchase" : "Sale"} of ${address}`;
  }
  // Client (seller / buyer / broker): a friendly, client-facing subject.
  const side = r.side ?? (r.roleType === "vendor" ? "vendor" : "purchaser");
  const word = side === "vendor" ? "sale" : "purchase";
  const firstLine = address.split(",")[0].trim() || address;
  return `Your ${word} of ${firstLine} - Progression`;
}

// Recipient avatar: their photo when on file, otherwise the same branded avatar
// the property-file contacts use — side-tinted person art for clients (seller
// blue, buyer green), id-card art for solicitors.
function RecipientAvatar({ contact, size }: { contact: { name: string; roleType: string; avatarUrl?: string | null }; size: number }) {
  if (contact.avatarUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={contact.avatarUrl} alt="" aria-hidden style={{ width: size, height: size, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }} />;
  }
  return <ContactAvatar contact={{ name: contact.name, roleType: contact.roleType }} size={size} />;
}

// Recombine the editable subject + body into the "Subject: …\n\n body" wire
// format the send path + parseEmailMessage expect. Blank subject => body only,
// and the server falls back to a default subject. `body` is plain text here.
function composeMessage(subject: string, body: string): string {
  const s = subject.trim();
  return s ? `Subject: ${s}\n\n${body}` : body;
}

// Read a picked file into a base64 SendGrid attachment.
async function fileToAttachment(file: File): Promise<{ content: string; filename: string; type: string }> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("read failed"));
    r.readAsDataURL(file);
  });
  const base64 = dataUrl.split(",", 2)[1] ?? "";
  return { content: base64, filename: file.name, type: file.type || "application/octet-stream" };
}

const ENQUIRY_DELIVERY_UNCONFIRMED = "We couldn’t confirm delivery. Check sent history before starting another chase.";

export function ChaseDrawer({
  chaseTaskId,
  transactionId,
  propertyAddress,
  propertyPhotoUrl,
  milestoneName,
  chaseCount,
  contacts: contactsProp,
  milestones,
  defaultAddRole,
  preferRole = "client",
  onClose,
  onSent,
  onChaseSent,
  shellSendFeedback = false,
  specimen = false,
  specimenDraft,
  enquiry,
  intendedCourt,
  glass = false,
}: ChaseDrawerProps) {
  const aiOn = useAiEnabled(); // AI master switch (#291): hide the Generate/Regenerate controls when off
  const isMulti = Array.isArray(milestones) && milestones.length > 1;
  const effectiveChaseCount = isMulti
    ? Math.max(...milestones!.map((m) => m.chaseCount))
    : chaseCount;
  const nextChaseNumber = effectiveChaseCount + 1;

  // Contacts added inline via the empty-state "add a contact" form, merged on top
  // of the caller's list so a freshly-added recipient is immediately selectable
  // without leaving the drawer.
  const [addedContacts, setAddedContacts] = useState<Contact[]>([]);
  // Dedupe by id: once the server action's revalidation lands, the new contact
  // also arrives via contactsProp, so drop any local copy already present.
  const contacts = (() => {
    const seen = new Set(contactsProp.map((c) => c.id));
    return [...contactsProp, ...addedContacts.filter((c) => !seen.has(c.id))];
  })();

  // Inline add-party form (only shown when there's no one to send to). Option A:
  // choose WHO first, the right fields follow. People (seller/buyer/broker) are
  // Contact rows; a solicitor is a firm + handler in its own table with a side.
  const [showAddForm, setShowAddForm] = useState(false);
  const [addParty, setAddParty] = useState<"seller" | "buyer" | "broker" | "solicitor">(
    defaultAddRole === "purchaser" ? "buyer" : "seller",
  );
  const [addName, setAddName] = useState("");
  const [addEmail, setAddEmail] = useState("");
  const [addPhone, setAddPhone] = useState("");
  // Solicitor light-create fields
  const [solSide, setSolSide] = useState<"vendor" | "purchaser">(defaultAddRole ?? "vendor");
  // The Future Glass Hub, Enquiries and Reminders supply shell feedback.
  // Legacy drawers keep the small preset and their original accent.
  const contactField = shellSendFeedback
    ? { size: "app" as const, density: "compact" as const }
    : { size: "sm" as const, accent: "#FF6B4A" };
  const [solFirm, setSolFirm] = useState("");
  const [solHandler, setSolHandler] = useState("");
  const [solEmail, setSolEmail] = useState("");
  const [solPhone, setSolPhone] = useState("");
  const [solSecondary, setSolSecondary] = useState("");
  const [solMore, setSolMore] = useState(false);
  const [addSaving, setAddSaving] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  // Recipient candidates = any contact we can reach. Contacts arrive already
  // scoped to the chase's side by the caller, with that side's solicitor injected
  // (see lib/services/chase-recipients.ts). The "To" selector drives the whole
  // send: who it goes to, which channels are available, and the CC.
  //
  // Hard side gate on top of the caller's scoping: a side-scoped chase
  // (defaultAddRole set) must never offer the OTHER side's client as a recipient.
  // A buyer-side step aimed at the vendor reads as nonsense to the recipient
  // ("have you heard whether the buyer received...?"), so with no same-side
  // client on file the drawer opens on the add-a-contact empty state instead of
  // silently crossing sides. Solicitor rows pass through: callers inject only
  // the chase side's solicitor, and legacy Contact-row solicitors carry no side.
  const chaseSide = defaultAddRole ?? null;
  const sideGatedContacts = chaseSide
    ? contacts.filter((c) =>
        c.roleType === "solicitor" ||
        (chaseSide === "purchaser"
          ? c.roleType === "purchaser" || c.roleType === "broker"
          : c.roleType === "vendor"))
    : contacts;
  const recipientCandidates = sideGatedContacts.filter((c) => c.email || c.phone);
  const initialRecipient = defaultRecipient(sideGatedContacts, preferRole);
  const [selectedRecipientId, setSelectedRecipientId] = useState<string | null>(initialRecipient?.id ?? null);
  const selectedRecipient =
    recipientCandidates.find((c) => c.id === selectedRecipientId) ?? initialRecipient;
  const recipientIsSolicitor = selectedRecipient ? isSolicitorRecipient(selectedRecipient) : false;

  // Same-side solicitor available to CC when a CLIENT is the recipient. Excludes
  // whoever is already the primary recipient. This is the real SolicitorContact
  // (FK-sourced) — the old contacts.find(roleType==="solicitor") was dead on real
  // files because solicitors aren't Contact rows.
  const ccSolicitorContact =
    sideGatedContacts.find((c) => c.roleType === "solicitor" && c.email && c.id !== selectedRecipient?.id) ?? null;

  const { theme, isNight } = usePortalTheme();

  const [channel, setChannel] = useState<Channel>("email");
  const [tone, setTone] = useState<Tone>(autoTone(nextChaseNumber));
  // Tone + "To" recipient dropdowns — both ride AnchoredPanel (controlled,
  // matchWidth). The consumer drives open; the panel shares the locked glass
  // and handles portal / flip / shift / outside-click / escape.
  const [toneMenuOpen, setToneMenuOpen] = useState(false);
  const toneMenuRef = useRef<HTMLDivElement>(null);
  const [toMenuOpen, setToMenuOpen] = useState(false);
  const toMenuRef = useRef<HTMLDivElement>(null);

  // Selecting a solicitor forces Email (solicitors are never WhatsApp'd).
  function selectRecipient(id: string) {
    setSelectedRecipientId(id);
    setCcOnIds([]); // CC toggles are per-recipient; reset to default-off on switch
    setToMenuOpen(false);
    const next = recipientCandidates.find((c) => c.id === id) ?? null;
    if (next && isSolicitorRecipient(next) && channel === "whatsapp") {
      switchChannel("email");
    }
  }

  // Per-person CC: the ids of the CC candidates currently toggled ON. Each
  // candidate (each client when the solicitor is the recipient) is its own
  // toggle, all default OFF. Cleared when the recipient changes.
  const [ccOnIds, setCcOnIds] = useState<string[]>([]);
  // Email subject — pre-set from the recipient (address for solicitors, a
  // client-facing "Your sale/purchase of <first line> - Progression" for
  // clients), editable. Not driven by the AI draft; recomputed when the
  // recipient changes until the agent edits it (subjectDirty).
  const defaultSubject = recipientSubject(selectedRecipient, propertyAddress);
  // Address split: street on line 1 (bold), town/postcode beneath — the app-wide
  // card pattern (first comma splits the two lines).
  const addrCommaIdx = propertyAddress.indexOf(",");
  const addrLine1 = addrCommaIdx >= 0 ? propertyAddress.slice(0, addrCommaIdx).trim() : propertyAddress;
  const addrLine2 = addrCommaIdx >= 0 ? propertyAddress.slice(addrCommaIdx + 1).trim() : "";
  const [subject, setSubject] = useState(defaultSubject);
  const [subjectDirty, setSubjectDirty] = useState(false);
  // message holds the composer's HTML body; plain-text forms are derived on send.
  const [message, setMessage] = useState(specimen ? specimenDraft?.html ?? "" : "");
  const [attachments, setAttachments] = useState<MessageAttachment[]>([]);
  // The sign-off now lives in the editable message body (seeded there, like the
  // New email composer), not a separate picker. `signOff` is the sender's saved
  // default phrase (fetched below) and `addSignOff` is whether their signature
  // lacks its own valediction (so an image/custom signature isn't double-signed).
  // `sigStyle` is the per-message Basic/Logo/Default signature toggle.
  const [signOff, setSignOff] = useState("Kind regards,");
  const [addSignOff, setAddSignOff] = useState(true);
  const [sigStyle, setSigStyle] = useState<SigStyle>("basic");
  // The signature-style options for this file (Basic / Logo / Signature image /
  // Custom), resolved per file. The picker shows only when there's more than one.
  const [sigOptions, setSigOptions] = useState<SignatureStyleOption[]>([]);
  // The resolved signature HTML. It now lives INSIDE the editable message body
  // (wrapped in [data-chase-sig]), exactly like the New email composer — not a
  // separate preview card, and not appended server-side. The send is told the
  // signature is already in the body (signatureInBody) so it never double-signs.
  const [sigHtml, setSigHtml] = useState("");

  // Strip the in-body signature block from a message copy — used for the
  // "Open in my email" draft, where the user's OWN mail app adds its signature,
  // so ours must not ride along and double up.
  function stripChaseSig(html: string): string {
    if (typeof document === "undefined") return html;
    const root = document.createElement("div");
    root.innerHTML = html;
    root.querySelectorAll("[data-chase-sig]").forEach((n) => n.remove());
    return root.innerHTML;
  }

  // DOM-safe message edit (mirrors the New email composer's mutateBody): parse →
  // mutate → serialise, so the in-body signature block swaps reliably even though
  // its HTML nests (tables / logo band).
  function mutateMessage(fn: (root: HTMLElement) => boolean | void) {
    setMessage((prev) => {
      if (typeof document === "undefined") return prev;
      const root = document.createElement("div");
      root.innerHTML = prev;
      const changed = fn(root);
      return changed === false ? prev : root.innerHTML;
    });
  }

  // Fetch the file's default sign-off phrase + whether to add it, then seed it
  // into an empty composer so it's visible and editable from the start. Enquiry
  // mode keeps its own no-phrase behaviour (the solicitor-update send appends only
  // the signature), so it's left untouched.
  useEffect(() => {
    if (enquiry || specimen) return;
    let active = true;
    fetch(`/api/chase/signature-preview?transactionId=${transactionId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d) return;
        const phrase = typeof d.signOff === "string" && d.signOff.trim() ? d.signOff.trim() : "Kind regards,";
        setSignOff(phrase);
        setAddSignOff(!!d.addSignOff);
        if (Array.isArray(d.styleOptions)) setSigOptions(d.styleOptions);
        if (d.selectedStyle) setSigStyle(d.selectedStyle);
        if (typeof d.html === "string") setSigHtml(d.html);
        // Seed the empty composer with the sign-off (when the style needs one) +
        // the signature block IN the body, so it reads like the email that goes
        // out from the moment it opens — matching the New email composer.
        setMessage((prev) => {
          if (!isHtmlEmpty(prev)) return prev;
          const signOffP = d.addSignOff ? `<p data-chase-signoff="1">${phrase}</p>` : "";
          const sigDiv = typeof d.html === "string" ? `<div data-chase-sig="1">${d.html}</div>` : "";
          return `<p><br></p>${signOffP}${sigDiv}`;
        });
      })
      .catch(() => {});
    return () => { active = false; };
  }, [transactionId, enquiry, specimen]);

  // Append the sign-off phrase + the in-body signature block to a freshly
  // generated body, so a (re)generated chase keeps the signature IN the body like
  // the New email composer. Enquiry mode is a no-op here — its send appends the
  // signature server-side. The sign-off phrase is skipped when the style carries
  // its own valediction (addSignOff false).
  function appendSignOff(html: string): string {
    if (enquiry) return html;
    const signOffP = addSignOff && signOff ? `<p data-chase-signoff="1">${signOff}</p>` : "";
    const sigDiv = sigHtml ? `<div data-chase-sig="1">${sigHtml}</div>` : "";
    return `${html}${signOffP}${sigDiv}`;
  }

  // Changing the per-message signature style can change whether that signature
  // carries its own valediction, so re-resolve it and sync the body's trailing
  // sign-off: add it back when the new style has none, strip ours when it has one.
  // Guards the rare "custom signature → Basic mid-compose leaves no sign-off" case.
  async function changeSigStyle(s: SigStyle) {
    setSigStyle(s);
    if (enquiry || specimen) return;
    try {
      const r = await fetch(`/api/chase/signature-preview?transactionId=${transactionId}&style=${s}`);
      if (!r.ok) return;
      const d = await r.json();
      const add = !!d.addSignOff;
      const phrase = typeof d.signOff === "string" && d.signOff.trim() ? d.signOff.trim() : signOff;
      setAddSignOff(add);
      setSignOff(phrase);
      if (typeof d.html === "string") setSigHtml(d.html);
      mutateMessage((root) => {
        // Swap the in-body signature block in place; the message above it is left
        // untouched (mirrors the New email composer's changeSigStyle).
        if (typeof d.html === "string") {
          const sig = root.querySelector("[data-chase-sig]");
          if (sig) sig.innerHTML = d.html;
          else root.insertAdjacentHTML("beforeend", `<div data-chase-sig="1">${d.html}</div>`);
        }
        // Keep the sign-off in step: add it back (just above the signature) when
        // the new style has none, strip ours when the style carries its own.
        const existing = root.querySelector("[data-chase-signoff]");
        if (add && phrase) {
          if (!existing) {
            const phraseHtml = `<p data-chase-signoff="1">${phrase.replace(/</g, "&lt;")}</p>`;
            const sigDiv = root.querySelector("[data-chase-sig]");
            if (sigDiv) sigDiv.insertAdjacentHTML("beforebegin", phraseHtml);
            else root.insertAdjacentHTML("beforeend", phraseHtml);
          }
        } else if (existing) {
          existing.remove();
        }
      });
    } catch { /* keep the current style */ }
  }
  // Scroll anchor — after Generate we bring the subject to the top so the whole
  // draft (subject, message, sign-off) is in view at once.
  const composeTopRef = useRef<HTMLDivElement | null>(null);

  // Keep the subject on the recipient's default until the agent edits it.
  useEffect(() => {
    if (!subjectDirty) setSubject(defaultSubject);
  }, [defaultSubject, subjectDirty]);
  const [generatedText, setGeneratedText] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(() => {
    if (!specimen || !specimenDraft) return null;
    return specimenDraft.outcome === "uncertain" ? ENQUIRY_DELIVERY_UNCONFIRMED : "Couldn't send. Try again.";
  });
  const { toast } = useAgentToast();
  const [generatedContext, setGeneratedContext] = useState<{ primaryContact: { name: string; role: string } | null } | null>(null);
  // Once a chase is sent, the drawer settles into the "Sent ✓" offers state
  // instead of closing (see enterSentState + ChaseSentOffers).
  const [sentCtx, setSentCtx] = useState<SentOffersCtx | null>(null);

  // Collapsible "which steps" list for a Chase all (animates open/closed).
  const [stepsOpen, setStepsOpen] = useState(false);

  // Channel crossfade — displayChannel lags channel by 120ms so content fades
  // out before swapping. Channel buttons update immediately (driven by channel).
  const [displayChannel, setDisplayChannel] = useState<Channel>("email");
  const [contentFading, setContentFading] = useState(false);

  // Generation-ID ref: incrementing on channel switch invalidates any in-flight
  // AI generation so its result is silently discarded rather than populating
  // the message field for the wrong channel.
  const generationIdRef = useRef(0);

  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (closeTimer.current) clearTimeout(closeTimer.current); }, []);

  function doClose() {
    if (!closing) {
      setClosing(true);
      closeTimer.current = setTimeout(onClose, 200);
    }
  }

  // Logic (validation/send) uses channel. Rendering of swappable content uses
  // displayChannel so the old content is still visible during fade-out.
  //
  // CC is symmetric and defaults OFF (opt-in): when the solicitor is the
  // recipient you can CC the client(s); when a client is the recipient you can CC
  // this side's solicitor. Either way it's a toggle the agent turns on when
  // needed. The solicitor's own assistant (secondaryEmail) is always CC'd on
  // solicitor sends, independent of the toggle (platform convention).
  const clientCcContacts = sideGatedContacts.filter(
    (c) => ["vendor", "purchaser", "broker"].includes(c.roleType) && c.email && c.id !== selectedRecipient?.id,
  );
  // CC candidates rendered as one toggle EACH (per-person), all default off:
  // solicitor recipient → every client on this side; client recipient → this
  // side's solicitor. Joint sellers/buyers therefore get an individual switch.
  const ccContacts = recipientIsSolicitor
    ? clientCcContacts
    : (ccSolicitorContact ? [ccSolicitorContact] : []);
  const ccRoleWord = recipientIsSolicitor ? "client" : "solicitor";

  const showCcToggle = channel === "email" && ccContacts.length > 0;
  const displayShowCcToggle = displayChannel === "email" && ccContacts.length > 0;
  const assistantCc =
    recipientIsSolicitor && selectedRecipient?.secondaryEmail ? [selectedRecipient.secondaryEmail] : [];
  const ccdContacts = ccContacts.filter((c) => ccOnIds.includes(c.id));
  const anyCcOn = ccdContacts.length > 0;
  const effectiveCc = [...assistantCc, ...ccdContacts.map((c) => c.email).filter((e): e is string => !!e)];
  // WhatsApp is unavailable for solicitor recipients (email only) and for a
  // recipient with no phone number on file.
  const waAvailable = !recipientIsSolicitor && !!selectedRecipient?.phone;

  // Shared fade style applied to elements that differ between channels
  const prefersReducedMotion = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const swapFade: React.CSSProperties = {
    opacity: contentFading ? 0 : 1,
    transition: prefersReducedMotion ? "none" : "opacity 120ms ease",
  };

  // Sizing only — border/bg/colour + coral hover/focus come from `.agent-field`.
  const addInputStyle: React.CSSProperties = {
    width: "100%", boxSizing: "border-box", padding: "9px 12px", borderRadius: 10,
    fontSize: 12.5, outline: "none", fontFamily: "inherit",
  };

  const PARTY_TO_ROLE = { seller: "vendor", buyer: "purchaser", broker: "broker" } as const;

  function resetAddForm() {
    setShowAddForm(false);
    setAddName(""); setAddEmail(""); setAddPhone("");
    setSolFirm(""); setSolHandler(""); setSolEmail(""); setSolPhone(""); setSolSecondary(""); setSolMore(false);
  }

  // Add a party without leaving the drawer, then select them as the recipient.
  function blockSpecimenAction() {
    if (!specimen) return false;
    setError("This preview does not make changes or send messages.");
    return true;
  }

  // People go through createContactAction; a solicitor branches off to its own
  // firm+handler create (see handleAddSolicitor).
  async function handleAddContact() {
    if (blockSpecimenAction()) return;
    setAddError(null);
    if (addParty === "solicitor") { await handleAddSolicitor(); return; }
    if (!addName.trim() || (!addEmail.trim() && !addPhone.trim())) {
      setAddError("Add a name and an email or phone.");
      return;
    }
    setAddSaving(true);
    try {
      const res = await createContactAction({
        propertyTransactionId: transactionId,
        name: addName.trim(),
        email: addEmail.trim() || null,
        phone: addPhone.trim() || null,
        roleType: PARTY_TO_ROLE[addParty],
      });
      if (!res.ok) {
        const field = res.duplicate.kind === "phone" ? "phone number" : "email";
        setAddError(`That ${field} is already used by ${res.duplicate.withName} on this file.`);
        return;
      }
      const created = res.contact;
      const c: Contact = {
        id: created.id, name: created.name, roleType: created.roleType,
        email: created.email, phone: created.phone,
      };
      setAddedContacts((prev) => [...prev, c]);
      setSelectedRecipientId(c.id);
      resetAddForm();
      if (shellSendFeedback === "hub") enquiryFeedback.notify("Contact added"); else toast.success("Contact added");
    } catch {
      setAddError("Couldn't add the contact. Try again.");
    } finally {
      setAddSaving(false);
    }
  }

  // Solicitor light-create: find-or-create the firm + handler, attach it to the
  // right side of the file, then select it. A solicitor handler always needs a
  // firm, a name, a direct line and an email (assistant email stays optional) —
  // the same rule the server enforces via validateHandlerContact.
  async function handleAddSolicitor() {
    if (blockSpecimenAction()) return;
    if (!solFirm.trim() || !solHandler.trim() || !solEmail.trim() || !solPhone.trim()) {
      setAddError("Firm, handler name, direct line and email are all needed to add a solicitor.");
      return;
    }
    setAddSaving(true);
    try {
      const res = await fetch("/api/solicitor-firms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: solFirm.trim(),
          handler: {
            name: solHandler.trim(),
            email: solEmail.trim(),
            phone: solPhone.trim() || null,
            secondaryEmail: solSecondary.trim() || null,
          },
        }),
      });
      if (!res.ok) { setAddError("Couldn't add the solicitor. Try again."); return; }
      const firm = (await res.json()) as {
        id: string; name: string;
        handlers: Array<{ id: string; name: string; email: string | null; phone: string | null; secondaryEmail: string | null }>;
      };
      const handler =
        firm.handlers.find((h) => h.name.toLowerCase().trim() === solHandler.toLowerCase().trim()) ??
        firm.handlers[firm.handlers.length - 1];
      if (!handler) { setAddError("Couldn't add the solicitor. Try again."); return; }

      await saveSolicitorsAction(
        transactionId,
        solSide === "vendor"
          ? { vendorSolicitorFirmId: firm.id, vendorSolicitorContactId: handler.id }
          : { purchaserSolicitorFirmId: firm.id, purchaserSolicitorContactId: handler.id },
      );

      const c: Contact = {
        id: handler.id, name: handler.name, roleType: "solicitor",
        email: handler.email, phone: handler.phone,
        side: solSide, secondaryEmail: handler.secondaryEmail, firmName: firm.name,
      };
      setAddedContacts((prev) => [...prev, c]);
      setSelectedRecipientId(c.id);
      resetAddForm();
      if (shellSendFeedback === "hub") enquiryFeedback.notify("Solicitor added"); else toast.success("Solicitor added");
    } catch {
      setAddError("Couldn't add the solicitor. Try again.");
    } finally {
      setAddSaving(false);
    }
  }

  // Split a "Subject: …\n\nbody" message into parts (mirrors parseEmailMessage on
  // the server) so the mailto handoff carries a real subject.
  function splitSubjectBody(raw: string): { subject: string | null; body: string } {
    const m = raw.match(/^\s*subject:\s*(.+)(?:\r?\n)([\s\S]*)$/i);
    if (m) return { subject: m[1].trim(), body: m[2].trim() };
    return { subject: null, body: raw.trim() };
  }

  // Open the agent's own mail app with the chase ready to send, and log it as a
  // chase on faith (same trust model as the WhatsApp handoff). For agents who
  // don't want us sending on their behalf, or haven't set up a sending address.
  // ── Enquiry-mode handlers (used only when `enquiry` is set) ─────────────────
  // The loop-aware draft writer — same tone + composer target as a normal chase.
  async function handleEnquiryGenerate() {
    if (blockSpecimenAction()) return;
    const genId = ++generationIdRef.current;
    setIsGenerating(true);
    setError(null);
    try {
      const r = await fetch("/api/ai/generate-enquiry-chase", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transactionId, tone }),
      });
      const d = await r.json();
      if (generationIdRef.current !== genId) return;
      if (r.status === 429) { setError(d.message ?? "Too many requests. Wait a few minutes and try again."); return; }
      if (!r.ok) { setError(d.error ?? "Couldn't generate a draft. Try again."); return; }
      if (d.generated) { const html = textToHtml(d.generated); setMessage(html); setGeneratedText(html); }
    } catch {
      if (generationIdRef.current !== genId) return;
      setError("Something went wrong. Try again.");
    } finally {
      if (generationIdRef.current === genId) setIsGenerating(false);
    }
  }
  // Enquiry send: sendEnquiryChaseAction re-resolves the solicitor + /s/ token
  // server-side, appends the sender's signature, logs it, and resets the loop's
  // quiet clock. No comms-log / keep-others-posted (that's the normal-chase path).
  const enquiryFeedback = useShellFeedback();
  const enquirySendLocked = useRef(false);
  const [enquiryDeliveryUncertain, setEnquiryDeliveryUncertain] = useState(specimen && specimenDraft?.outcome === "uncertain");
  async function handleEnquirySend() {
    if (blockSpecimenAction()) return;
    if (isHtmlEmpty(message) || isSending || enquirySendLocked.current || enquiryDeliveryUncertain) return;
    enquirySendLocked.current = true;
    setIsSending(true);
    setError(null);
    const activity = shellSendFeedback ? enquiryFeedback.publish({ title: "Sending chase", channel: "enquiry-chase" }) : null;
    let started = false;
    const showUnconfirmed = () => {
      setEnquiryDeliveryUncertain(true);
      activity?.fail("Chase delivery unconfirmed");
      setError(ENQUIRY_DELIVERY_UNCONFIRMED);
    };
    try {
      const emailAttachments = attachments.length ? await Promise.all(attachments.map(a => fileToAttachment(a.file))) : undefined;
      const ccContactIds = ccdContacts.map(c => c.id);
      const operation = await resumeChaseOperation([
        "enquiry", chaseActor, transactionId, selectedRecipient?.email, subject, message,
        [...ccContactIds].sort(), attachments.map(({ file }) => [file.name, file.size, file.lastModified]),
      ]);
      let handled = false;
      await operation.run(async state => {
        handled = true;
        if (state.delivery !== "ready") { showUnconfirmed(); return; }
        state.setDelivery("unconfirmed");
        started = true;
        const res = await sendEnquiryChaseAction({
          transactionId, subject, bodyHtml: message, bodyText: htmlToText(message), ccContactIds,
          ...(intendedCourt ? { intendedCourt } : {}),
          ...(emailAttachments ? { attachments: emailAttachments } : {}),
        });
        if (res.ok) {
          state.setDelivery("accepted");
          if (activity) activity.succeed("Chase sent"); else toast.success("Chase sent");
          onChaseSent?.(); onSent(); onClose();
          state.finish();
        } else if (res.outcome === "uncertain") {
          showUnconfirmed();
        } else if (res.outcome === "responsibility_changed") {
          // audit 1.2: the enquiry moved to the other solicitor mid-compose. Keep the
          // drawer open with the draft intact and explain; the user re-checks the recipient.
          state.finish();
          if (activity) activity.fail("Responsibility has changed"); else toast.error("Responsibility has changed");
          setError(res.error ?? "Responsibility has changed. Review the recipient before sending.");
        } else {
          state.finish();
          activity?.fail("Chase couldn’t be sent");
          setError(res.error ?? "Couldn't send. Try again.");
        }
      });
      if (!handled) showUnconfirmed();
    } catch {
      if (started) showUnconfirmed();
      else {
        activity?.fail("Chase couldn’t be prepared");
        setError("Couldn’t prepare this chase. Your draft is still here.");
      }
    } finally {
      enquirySendLocked.current = false;
      setIsSending(false);
    }
  }
  async function handleEnquiryOpenInEmail() {
    if (blockSpecimenAction()) return;
    if (isHtmlEmpty(message) || isSending || attachments.length > 0 || enquirySendLocked.current || enquiryDeliveryUncertain) return;
    enquirySendLocked.current = true;
    setIsSending(true);
    setError(null);
    try {
      const res = await sendEnquiryChaseAction({ transactionId, subject, bodyHtml: message, bodyText: htmlToText(message), ccContactIds: ccdContacts.map((c) => c.id), logOnly: true, ...(intendedCourt ? { intendedCourt } : {}) });
      if (res.ok && res.mailto) {
        const params = new URLSearchParams();
        if (res.mailto.cc.length) params.set("cc", res.mailto.cc.join(","));
        params.set("subject", res.mailto.subject);
        params.set("body", res.mailto.body);
        window.location.href = `mailto:${res.mailto.to}?${params.toString().replace(/\+/g, "%20")}`;
        if (shellSendFeedback) enquiryFeedback.notify("Opened in your email"); else toast.success("Opened in your email");
        onChaseSent?.(); onSent(); onClose();
      } else {
        setError(res.error ?? "Couldn't open your email. Try again.");
      }
    } catch {
      setError("Couldn't open your email. Try again.");
    } finally {
      enquirySendLocked.current = false;
      setIsSending(false);
    }
  }

  const chaseActor = useContext(SessionContext)?.data?.user?.id ?? "";
  const sendingChase = useRef(false);

  async function handleOpenInMyEmail(): Promise<void> {
    if (blockSpecimenAction()) return;
    if (enquiry) return handleEnquiryOpenInEmail();
    const bodyText = htmlToText(message);
    if (!bodyText.trim() || !selectedRecipient?.email || sendingChase.current) return;
    sendingChase.current = true;
    setIsSending(true);
    setError(null);
    const wasAiGenerated = generatedText.length > 0;
    const effectiveContent = composeMessage(subject, bodyText);
    const wasEdited = wasAiGenerated && message !== generatedText;
    const contactIds = recipientIsSolicitor || !selectedRecipient ? [] : [selectedRecipient.id];
    const taskIdsToLog = isMulti ? milestones!.map((m) => m.chaseTaskId) : [chaseTaskId];
    try {
      const operation = await resumeChaseOperation([chaseActor, transactionId, [...taskIdsToLog].sort(), "handoff", selectedRecipient.email, effectiveCc, effectiveContent]);
      await operation.run(async (state) => {
        for (const taskId of new Set(taskIdsToLog)) {
          const commRes = await fetch("/api/comms", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              transactionId, chaseTaskId: taskId, chaseOperationId: operation.id, type: "outbound", method: "email",
              contactIds, content: effectiveContent,
              generatedText: wasAiGenerated ? generatedText : undefined,
              tone, wasAiGenerated, wasEdited,
            }),
          });
          if (!commRes.ok) {
            const err = await commRes.json();
            setError(err.error ?? "Couldn't log this. Try again");
            setIsSending(false);
            return;
          }
        }
        const subjTrim = subject.trim();
        const subj = subjTrim
          ? (subjTrim.includes(propertyAddress) ? subjTrim : `${subjTrim} (${propertyAddress})`)
          : `Chase: ${propertyAddress}`;
        const params = new URLSearchParams();
        if (effectiveCc.length) params.set("cc", effectiveCc.join(","));
        params.set("subject", subj);
        // The signature now lives in the editable body; strip it here so the user's
        // own mail-app signature (used by "Open in my email") doesn't double up.
        params.set("body", htmlToText(stripChaseSig(message)));
        const query = params.toString().replace(/\+/g, "%20");
        window.location.href = `mailto:${selectedRecipient.email}?${query}`;
        if (shellSendFeedback === "hub") enquiryFeedback.notify("Opened in your email");
        else toast.success("Opened in your email");
        state.finish();
        enterSentState();
      });
    } catch {
      setError("Couldn't open your email. Try again.");
    } finally {
      sendingChase.current = false;
      setIsSending(false);
    }
  }

  function switchChannel(next: Channel) {
    if (next === channel) return;
    setChannel(next);                   // buttons: immediate active-state update
    generationIdRef.current++;          // invalidate any in-flight generation
    setIsGenerating(false);
    setError(null);
    setContentFading(true);
    setTimeout(() => {
      setDisplayChannel(next);          // swap rendered content at midpoint
      setContentFading(false);          // fade back in
    }, 120);
  }

  async function handleGenerate() {
    if (blockSpecimenAction()) return;
    if (enquiry) return handleEnquiryGenerate();
    const genId = ++generationIdRef.current;
    setIsGenerating(true);
    setError(null);
    try {
      // Tell the generator who this is going to so the draft is written for the
      // right recipient (solicitor vs client), while the milestone still drives
      // the chase's purpose. Every chased task belongs to the same file, so the
      // selected recipient always resolves against that transaction.
      const recipientFields = selectedRecipient
        ? { recipientId: selectedRecipient.id, recipientRole: selectedRecipient.roleType }
        : {};
      const body = isMulti
        ? { chaseTaskIds: milestones!.map((m) => m.chaseTaskId), channel, tone, includeCc: showCcToggle && anyCcOn, ...recipientFields }
        : { chaseTaskId, channel, tone, includeCc: showCcToggle && anyCcOn, ...recipientFields };
      const res = await fetch("/api/ai/generate-chase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (generationIdRef.current !== genId) return;
      if (res.status === 429) { setError(data.message ?? "Too many requests. Wait a few minutes and try again."); return; }
      if (!res.ok) { setError(data.error ?? "Couldn't generate. Try again"); return; }
      // Subject comes from the recipient, not the draft. Strip any "Subject:"
      // line the model produced, lift the plain-text body into the editor as
      // HTML, and compare against generatedText for the "Edited" signal.
      const parsed = splitSubjectBody(data.generated);
      // The model never writes the sign-off (the app owns it); append the chosen
      // phrase so the body reads as the email that sends, editable in place.
      const html = appendSignOff(textToHtml(parsed.body));
      setMessage(html);
      setGeneratedText(html);
      setGeneratedContext(data.context);
      // Once the draft lands, bring the subject to the top so the full email
      // (subject, body, sign-off) is visible at once.
      setTimeout(() => composeTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
    } catch {
      if (generationIdRef.current !== genId) return;
      setError("Something went wrong. Try again.");
    } finally {
      if (generationIdRef.current === genId) setIsGenerating(false);
    }
  }

  // After a successful send, drop into the "Sent ✓" state and offer the
  // keep-others-in-the-loop updates instead of closing straight away. Context is
  // captured from what actually went out (recipient, side, whether the same-side
  // client was CC'd, the sent text) so the follow-ups are true to the chase.
  // See docs/active/keep-other-side-posted/00-spec.md.
  function enterSentState() {
    const chasedRole = recipientIsSolicitor ? "solicitor" : (selectedRecipient?.roleType ?? "vendor");
    const chasedSide: "vendor" | "purchaser" = recipientIsSolicitor
      ? ((selectedRecipient?.side ?? "vendor") as "vendor" | "purchaser")
      : selectedRecipient?.roleType === "purchaser" || selectedRecipient?.roleType === "broker"
        ? "purchaser"
        : "vendor";
    const sameSideCcd = !!(recipientIsSolicitor && showCcToggle && anyCcOn);
    const taskIds = isMulti ? milestones!.map((m) => m.chaseTaskId) : [chaseTaskId];
    setSentCtx({
      transactionId,
      chaseTaskIds: taskIds,
      sentText: htmlToText(message),
      chasedRole,
      chasedSide,
      recipientContactId: recipientIsSolicitor ? null : (selectedRecipient?.id ?? null),
      sameSideCcd,
      recipientName: selectedRecipient?.name ?? "",
    });
  }

  async function handleSend(): Promise<void> {
    if (blockSpecimenAction()) return;
    if (enquiry) return handleEnquirySend();
    const bodyText = htmlToText(message);
    if (!bodyText.trim()) return;
    if (channel === "email" && !selectedRecipient?.email) {
      setError("No email address on file. Add one to a contact first.");
      return;
    }
    if (channel === "whatsapp" && !selectedRecipient?.phone) {
      setError("No phone number on file for this recipient.");
      return;
    }
    if (sendingChase.current) return;
    sendingChase.current = true;
    setIsSending(true);
    setError(null);
    const activity = shellSendFeedback === "hub" ? enquiryFeedback.publish({ title: "Sending chase" }) : null;

    const wasAiGenerated = generatedText.length > 0;
    // Email carries the subject line on the wire; WhatsApp is body only. The
    // logged/text form is plain; the HTML body rides on bodyHtml (email only).
    const effectiveContent = channel === "email" ? composeMessage(subject, bodyText) : bodyText;
    const wasEdited = wasAiGenerated && message !== generatedText;
    // Log against the recipient's Contact row. Solicitor recipients live in a
    // separate table (SolicitorContact) whose ids must never be written into
    // contactIds (see lib/services/comms.ts:708-724), so they log with none.
    const contactIds = recipientIsSolicitor || !selectedRecipient ? [] : [selectedRecipient.id];
    const taskIdsToLog = isMulti ? milestones!.map((m) => m.chaseTaskId) : [chaseTaskId];

    const attempt: { delivery: "ready" | "unconfirmed" | "accepted" } = { delivery: "ready" };
    try {
      const operation = await resumeChaseOperation([
        chaseActor, transactionId, [...taskIdsToLog].sort(), channel,
        selectedRecipient?.id, selectedRecipient?.email, selectedRecipient?.phone,
        effectiveCc, effectiveContent, message, sigStyle,
        attachments.map(({ file }) => [file.name, file.size, file.lastModified]),
      ]);
      await operation.run(async (state) => {
        attempt.delivery = state.delivery;
        let historyRecorded = state.sentHistoryRecorded !== false;
        if (attempt.delivery === "unconfirmed") {
          const message = "Email delivery could not be confirmed. Check sent history before sending again.";
          setError(message);
          activity?.fail("Chase not confirmed", message);
          return;
        }
        if (channel === "email" && attempt.delivery !== "accepted") {
          const recipient = selectedRecipient;
          if (recipient?.email) {
            const emailAttachments = attachments.length
              ? await Promise.all(attachments.map((a) => fileToAttachment(a.file)))
              : undefined;
            // Only claim the sign-off / signature are in the body when the body
            // ACTUALLY carries them. The signature is seeded into the body by a
            // background preview fetch; if that fetch failed, the markers are absent,
            // so we must NOT set signatureInBody — otherwise the route appends
            // nothing and the chase goes out unsigned. When absent, the server
            // re-appends its own resolved signature (the pre-in-body behaviour).
            const bodyHasSig = message.includes("data-chase-sig=");
            const bodyHasSignOff = message.includes("data-chase-signoff");
            state.setDelivery("unconfirmed");
            attempt.delivery = "unconfirmed";
            const emailRes = await fetch("/api/chase/send-email", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                chaseTaskId,
                chaseTaskIds: taskIdsToLog.filter(Boolean),
                // Server-side send idempotency: the SAME operation id the comms log
                // uses, so the email send is claimed and a retry / lost response /
                // concurrent submit cannot dispatch a duplicate.
                chaseOperationId: operation.id,
                transactionId,
                toEmail: recipient.email,
                toName: recipient.name,
                messageText: effectiveContent,
                bodyHtml: message,
                ccEmails: effectiveCc,
                signatureStyle: sigStyle,
                // The sign-off / signature live in the editable body when present
                // (seeded + swapped in place); the route appends only what the body
                // is missing, so a failed preview-seed can't produce an unsigned send.
                signOffInBody: bodyHasSignOff,
                signatureInBody: bodyHasSig,
                ...(emailAttachments ? { attachments: emailAttachments } : {}),
              }),
            });
            const emailData: SendResult = await emailRes.json();
            if (emailData.unconfirmed) {
              // Provider acceptance is uncertain and the server kept the send claim,
              // so the message may already be on its way — do NOT resend. Leave the
              // operation "unconfirmed" (a resume will show "check sent history").
              state.setDelivery("unconfirmed");
              attempt.delivery = "unconfirmed";
              const msg = "Email delivery could not be confirmed. Check sent history before sending again.";
              setError(msg);
              activity?.fail("Chase not confirmed", msg);
              return;
            }
            if (!emailRes.ok) {
              state.setDelivery("ready");
              attempt.delivery = "ready";
              const msg = emailRes.status === 429
                ? (emailData as { message?: string }).message ?? "Too many emails sent. Wait a few minutes before sending more."
                : `The email did not send: ${emailData.error ?? "unknown error"}`;
              setError(msg);
              activity?.fail("Chase email did not send", msg);
              return;
            }
            attempt.delivery = "accepted";
            historyRecorded = emailData.historyRecorded !== false;
            state.setDelivery(attempt.delivery, historyRecorded);
          }
        }

        for (const taskId of new Set(taskIdsToLog)) {
          const commRes = await fetch("/api/comms", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              transactionId,
              chaseTaskId: taskId,
              chaseOperationId: operation.id,
              type: "outbound",
              method: channel,
              contactIds,
              content: effectiveContent,
              generatedText: wasAiGenerated ? generatedText : undefined,
              tone,
              wasAiGenerated,
              wasEdited,
            }),
          });
          if (!commRes.ok) {
            const err = await commRes.json();
            const message = attempt.delivery === "accepted"
              ? "Email sent. The reminder could not be updated. Try again to update the reminder."
              : err.error ?? "Could not log this. Try again.";
            activity?.fail("Unable to update reminder", message);
            setError(message);
            setIsSending(false);
            return;
          }
        }

        if (channel === "whatsapp") {
          if (selectedRecipient?.phone) {
            const phone = selectedRecipient.phone.replace(/\D/g, "");
            window.open(`https://wa.me/${phone}?text=${encodeURIComponent(bodyText)}`, "_blank");
          }
        }

        // Chase is away. Clear it from the caller's list NOW (don't wait for the
        // drawer to be dismissed), then settle into the "Sent ✓" offers state.
        if (activity) {
          if (channel === "whatsapp") activity.info("Opened in WhatsApp");
          else if (!historyRecorded) activity.info("Email sent. Sent copy unavailable");
          else activity.succeed("Chase sent");
        } else if (!shellSendFeedback) toast.success(historyRecorded ? "Chase sent" : "Email sent. Sent copy unavailable");
        state.finish();
        onChaseSent?.();
        enterSentState();
      });
    } catch {
      const message = attempt.delivery === "unconfirmed"
        ? "Email delivery could not be confirmed. Check sent history before sending again."
        : attempt.delivery === "accepted"
          ? "Email sent. The reminder update could not be confirmed."
          : "Unable to send the chase. Try again.";
      setError(message);
      activity?.fail("Chase not confirmed", message);
    } finally {
      sendingChase.current = false;
      setIsSending(false);
    }
  }

  // Body is empty when the composer holds no visible text. A composer holding
  // only the seeded sign-off still counts as empty, so Send stays disabled until
  // there's an actual message. Attachments only ride on the real Send (a mailto
  // link can't carry files).
  const messageCore = (() => {
    if (enquiry || !signOff) return message;
    const esc = signOff.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return message.replace(new RegExp(`\\s*<p[^>]*>\\s*${esc}\\s*</p>\\s*$`, "i"), "");
  })();
  const bodyEmpty = isHtmlEmpty(messageCore);
  const hasAttachments = attachments.length > 0;

  // Header copy, shared by the legacy coral band and the forward GlassDrawer.
  const headerTitle = sentCtx ? "Chase sent" : "Send chase";
  // Honest delivery wording: we can confirm the message was accepted for sending
  // and logged on the file, not that it has been delivered to the recipient, so we
  // say "on its way" rather than asserting completed delivery (financial/comms
  // honesty pass). Delivery is confirmed separately via the provider webhook.
  const headerSubtitle = sentCtx
    ? "Your follow-up is on its way and logged on the file."
    : "A quick reminder to keep things moving.";

  // Shared scrollable config + message sections, hoisted so both shells render
  // the identical nodes (critique #271). The legacy shell wraps these in its own
  // scroll container + sticky fade; GlassDrawer supplies its own body scroll and
  // edge fades.
  const chaseBody = (
    <>
        {/* ── Scrollable config + message area ───────────────────── */}

          {/* Milestone context — what's being chased. For a single step this is
              the milestone + which chase round. For a Chase all it's an
              expandable list of the bundled steps, each with its own chase
              history (a bundle can mix "never chased" with "chased twice", so a
              single round number would be misleading). */}
          <div style={{ padding: "16px 20px 0" }}>
            <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "var(--agent-text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", letterSpacing: "-0.01em" }}>
              {isMulti ? "Chase all" : milestoneName}
            </p>
            {isMulti ? (
              <>
                <button
                  onClick={() => setStepsOpen((v) => !v)}
                  aria-expanded={stepsOpen}
                  style={{ margin: "3px 0 0", padding: 0, background: "none", border: "none", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 600, color: "var(--agent-coral-deep)" }}
                >
                  {milestones!.length} steps in this chase
                  {stepsOpen ? <CaretUp size={12} weight="bold" /> : <CaretDown size={12} weight="bold" />}
                </button>
                <div style={{ display: "grid", gridTemplateRows: stepsOpen ? "1fr" : "0fr", transition: "grid-template-rows 240ms cubic-bezier(0.25,0,0,1)", overflow: "hidden" }}>
                  <div style={{ minHeight: 0 }}>
                    <div style={{ marginTop: 8, borderRadius: 10, border: "0.5px solid var(--agent-border-subtle)", background: "var(--agent-surface-glass)", overflow: "hidden" }}>
                      {milestones!.map((m, i) => (
                        <div key={m.chaseTaskId} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "8px 12px", borderTop: i === 0 ? "none" : "0.5px solid var(--agent-border-subtle)" }}>
                          <span style={{ fontSize: 12, color: "var(--agent-text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.name}</span>
                          <span style={{ fontSize: 11, color: "var(--agent-text-muted)", flexShrink: 0 }}>{stepChaseLabel(m.chaseCount)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--agent-text-muted)" }}>
                Chase #{nextChaseNumber}
              </p>
            )}
          </div>

          {/* Property + recipient card — the canonical two-zone header card.
              When there's more than one candidate the recipient zone opens the
              picker (anchored to the card). */}
          <div style={{ padding: "12px 20px 14px" }}>
            <div style={{ position: "relative" }}>
              <RecipientHeaderCard
                ref={toMenuRef}
                photoUrl={propertyPhotoUrl}
                addressLine1={addrLine1}
                addressLine2={addrLine2 || undefined}
                recipient={selectedRecipient ? {
                  name: selectedRecipient.name,
                  role: recipientRoleLabel(selectedRecipient),
                  avatar: <RecipientAvatar contact={selectedRecipient} size={34} />,
                } : null}
                interactive={!enquiry && recipientCandidates.length > 1}
                open={toMenuOpen}
                onToggle={() => {
                  // Enquiry mode: the recipient is fixed to the court solicitor
                  // (the send is hardwired to them server-side), so no picking.
                  if (enquiry || recipientCandidates.length <= 1) return;
                  setToMenuOpen((o) => !o);
                }}
              />
              <AnchoredPanel anchorRef={toMenuRef} open={toMenuOpen} onClose={() => setToMenuOpen(false)} matchWidth bare placement="bottom-start">
                {recipientCandidates.map((c) => {
                  const sol = isSolicitorRecipient(c);
                  return (
                    <button
                      key={c.id}
                      onClick={() => selectRecipient(c.id)}
                      style={{ width: "100%", textAlign: "left", padding: "9px 12px", display: "flex", alignItems: "center", gap: 10, background: selectedRecipientId === c.id ? "rgba(var(--agent-coral-rgb), 0.10)" : "transparent", border: "none", cursor: "pointer", transition: "background 100ms" }}
                    >
                      <RecipientAvatar contact={c} size={26} />
                      <span style={{ minWidth: 0, flex: 1 }}>
                        <span style={{ display: "block", fontSize: 12.5, fontWeight: 600, color: "var(--agent-text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.name}</span>
                        <span style={{ display: "block", fontSize: 11, color: "var(--agent-text-muted)" }}>{recipientRoleLabel(c)}{sol ? " · email only" : ""}</span>
                      </span>
                      {selectedRecipientId === c.id && <span style={{ marginLeft: "auto", fontSize: 13, color: "var(--agent-coral-deep)" }}>✓</span>}
                    </button>
                  );
                })}
              </AnchoredPanel>
            </div>
          </div>

          {/* Recipient empty-state / add-form — only when there's no one to send
              to yet. */}
          {!selectedRecipient && (
            <div style={{ padding: "0 20px 12px" }}>
              {!showAddForm ? (
                // Empty state — no one on file to send to. Inline add so the agent
                // never has to leave the drawer to fix it.
                <div className="agent-reveal-in">
                  <p style={{ margin: "0 0 8px", fontSize: 12, color: "var(--agent-text-muted)" }}>No one on file to send to yet.</p>
                  <button
                    onClick={() => setShowAddForm(true)}
                    style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 7, padding: "10px 12px", borderRadius: 10, border: "0.5px solid var(--agent-border-subtle)", background: "var(--agent-surface-glass)", color: "var(--agent-text-muted)", fontSize: 12.5, fontWeight: 600, cursor: "pointer", transition: "all 140ms" }}
                  >
                    <Plus size={14} weight="bold" /> Add someone
                  </button>
                </div>
              ) : (
                // Option A — choose WHO first, the right fields follow.
                <div className="agent-section-in" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {/* Party chooser */}
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    <div>
                      <p style={{ margin: "0 0 6px", fontSize: 10, fontWeight: 700, letterSpacing: "0.04em", textTransform: "uppercase", color: "var(--agent-text-tertiary)" }}>People on the sale</p>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        {([["seller", "Seller"], ["buyer", "Buyer"], ["broker", "Broker"]] as const).map(([p, label]) => {
                          const active = addParty === p;
                          return (
                            <button
                              key={p}
                              onClick={() => { setAddParty(p); setAddError(null); }}
                              style={{
                                flex: 1, padding: "8px 0", borderRadius: 10, fontSize: 12.5, fontWeight: 600,
                                border: active ? "1.5px solid var(--agent-coral-deep)" : "0.5px solid var(--agent-border-subtle)",
                                background: active ? "rgba(var(--agent-coral-rgb), 0.08)" : "var(--agent-surface-glass)",
                                color: active ? "var(--agent-coral-deep)" : "var(--agent-text-muted)",
                                cursor: "pointer", transition: "all 140ms",
                              }}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div>
                      <p style={{ margin: "0 0 6px", fontSize: 10, fontWeight: 700, letterSpacing: "0.04em", textTransform: "uppercase", color: "var(--agent-text-tertiary)" }}>Professional</p>
                      <button
                        onClick={() => { setAddParty("solicitor"); setAddError(null); }}
                        style={{
                          width: "100%", padding: "8px 0", borderRadius: 10, fontSize: 12.5, fontWeight: 600,
                          border: addParty === "solicitor" ? "1.5px solid var(--agent-coral-deep)" : "0.5px solid var(--agent-border-subtle)",
                          background: addParty === "solicitor" ? "rgba(var(--agent-coral-rgb), 0.08)" : "var(--agent-surface-glass)",
                          color: addParty === "solicitor" ? "var(--agent-coral-deep)" : "var(--agent-text-muted)",
                          cursor: "pointer", transition: "all 140ms",
                        }}
                      >
                        Solicitor
                      </button>
                    </div>
                  </div>

                  {/* Fields — keyed on people-vs-solicitor so switching re-runs the reveal */}
                  <div key={addParty === "solicitor" ? "sol" : "person"} className="agent-reveal-in" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                    {addParty === "solicitor" ? (
                      <>
                        <div style={{ display: "flex", gap: 6 }}>
                          {([["vendor", "Seller’s solicitor"], ["purchaser", "Buyer’s solicitor"]] as const).map(([s, label]) => (
                            <button
                              key={s}
                              onClick={() => setSolSide(s)}
                              style={{
                                flex: 1, padding: "8px 0", borderRadius: 8, fontSize: 11.5, fontWeight: 600,
                                border: solSide === s ? "1.5px solid var(--agent-coral-deep)" : "0.5px solid var(--agent-border-subtle)",
                                background: solSide === s ? "rgba(var(--agent-coral-rgb), 0.08)" : "var(--agent-surface-glass)",
                                color: solSide === s ? "var(--agent-coral-deep)" : "var(--agent-text-muted)",
                                cursor: "pointer", transition: "all 140ms",
                              }}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                        <LabelInput fullWidth {...contactField} label="Firm" type="text" value={solFirm} onChange={(e) => setSolFirm(e.target.value)} onBlur={e => { if (e.target.value.trim()) setSolFirm(titleCaseKeepAcronyms(e.target.value)); }} />
                        <LabelInput fullWidth {...contactField} label="Handler name" type="text" value={solHandler} onChange={(e) => setSolHandler(e.target.value)} onBlur={e => { if (e.target.value.trim()) setSolHandler(titleCaseKeepAcronyms(e.target.value)); }} />
                        <LabelInput fullWidth {...contactField} label="Email" type="email" inputMode="email" value={solEmail} onChange={(e) => setSolEmail(e.target.value)} onBlur={e => { if (e.target.value.trim()) setSolEmail(e.target.value.trim().toLowerCase()); }} />
                        <LabelInput fullWidth {...contactField} label="Direct line" type="tel" inputMode="tel" value={solPhone} onChange={(e) => setSolPhone(cleanPhone(e.target.value))} onBlur={e => { if (e.target.value.trim()) setSolPhone(formatUKPhone(e.target.value)); }} />
                        {solMore ? (
                          <LabelInput fullWidth {...contactField} label="Assistant email (optional)" type="email" inputMode="email" value={solSecondary} onChange={(e) => setSolSecondary(e.target.value)} onBlur={e => { if (e.target.value.trim()) setSolSecondary(e.target.value.trim().toLowerCase()); }} />
                        ) : (
                          <button onClick={() => setSolMore(true)} style={{ alignSelf: "flex-start", background: "none", border: "none", padding: 0, fontSize: 11, color: "var(--agent-coral-deep)", cursor: "pointer", fontWeight: 600 }}>
                            + Assistant email
                          </button>
                        )}
                        <p style={{ margin: 0, fontSize: 10.5, color: "var(--agent-text-tertiary)" }}>Solicitors are emailed. We’ll add them to this file.</p>
                      </>
                    ) : (
                      <>
                        <LabelInput fullWidth {...contactField} label="Name" type="text" value={addName} onChange={(e) => setAddName(e.target.value)} onBlur={e => { if (e.target.value.trim()) setAddName(titleCaseKeepAcronyms(e.target.value)); }} />
                        <LabelInput fullWidth {...contactField} label="Email" type="email" inputMode="email" value={addEmail} onChange={(e) => setAddEmail(e.target.value)} onBlur={e => { if (e.target.value.trim()) setAddEmail(e.target.value.trim().toLowerCase()); }} />
                        <LabelInput fullWidth {...contactField} label="Phone (optional)" type="tel" inputMode="tel" value={addPhone} onChange={(e) => setAddPhone(cleanPhone(e.target.value))} onBlur={e => { if (e.target.value.trim()) setAddPhone(formatUKPhone(e.target.value)); }} />
                      </>
                    )}
                  </div>

                  {addError && (
                    <p style={{ margin: 0, fontSize: 11, color: "#dc2626" }}>{addError}</p>
                  )}
                  <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                    <button
                      type="button"
                      onClick={() => { resetAddForm(); setAddError(null); }}
                      className={buttonClasses({ variant: "secondary", size: "sm" })}
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleAddContact}
                      disabled={addSaving}
                      style={{ padding: "7px 14px", borderRadius: 8, fontSize: 12, fontWeight: 700, border: "none", background: addSaving ? "rgba(var(--agent-coral-rgb), 0.4)" : "linear-gradient(135deg, var(--agent-coral-deep), var(--agent-coral-light))", color: "white", cursor: addSaving ? "not-allowed" : "pointer" }}
                    >
                      {addSaving ? "Adding…" : "Add"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Send via + Tone — side by side */}
          <div style={{ padding: "4px 20px 12px", display: "flex", gap: 12, alignItems: "flex-start" }}>
            {/* Send via */}
            <div style={{ flex: "1.35 1 0", minWidth: 0 }}>
              <p className="agent-section-label agent-section-label-plain" style={{ margin: "0 0 8px" }}>Send via</p>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
              {/* Email tab — canonical coral gloss when selected (matches the
                  primary button + the Yes/No toggles); glass when not. Coral is
                  the themed accent, so it tracks the agency's colour. */}
              <button
                onClick={() => switchChannel("email")}
                className={`chase-tab chase-tab-email${channel === "email" ? " is-selected" : ""}`}
                style={{
                  display: "flex", alignItems: "center", justifyContent: "center", gap: 7,
                  padding: "8px 0", borderRadius: 12, fontSize: 13, fontWeight: 600,
                  border: channel === "email" ? "1.5px solid transparent" : "0.5px solid var(--agent-border-subtle)",
                  background: channel === "email" ? "linear-gradient(180deg, var(--agent-coral), var(--agent-coral-deep))" : "var(--agent-surface-glass)",
                  color: channel === "email" ? "white" : "var(--agent-text-muted)",
                  cursor: "pointer",
                  transition: "color 200ms ease, border-color 240ms ease, box-shadow 240ms ease",
                  boxShadow: channel === "email" ? "0 4px 16px rgba(var(--agent-coral-rgb), 0.28), inset 0 1px 0 rgba(255,255,255,0.26)" : "none",
                }}
              >
                <EnvelopeSimple size={15} weight={channel === "email" ? "fill" : "regular"} /> Email
              </button>
              {/* WhatsApp tab — semantic green, must not theme. Disabled for
                  solicitor recipients (email only) and recipients with no phone. */}
              <button
                onClick={() => { if (waAvailable) switchChannel("whatsapp"); }}
                className={`chase-tab chase-tab-wa${channel === "whatsapp" ? " is-selected" : ""}`}
                disabled={!waAvailable}
                title={recipientIsSolicitor ? "Solicitors are emailed" : (!selectedRecipient?.phone ? "No phone number on file" : undefined)}
                style={{
                  display: "flex", alignItems: "center", justifyContent: "center", gap: 7,
                  padding: "8px 0", borderRadius: 12, fontSize: 13, fontWeight: 600,
                  border: channel === "whatsapp" ? "1.5px solid transparent" : "0.5px solid var(--agent-border-subtle)",
                  background: channel === "whatsapp" ? "linear-gradient(180deg, #4ade80, #22c55e)" : "var(--agent-surface-glass)",
                  color: channel === "whatsapp" ? "white" : "var(--agent-text-muted)",
                  cursor: waAvailable ? "pointer" : "not-allowed",
                  opacity: waAvailable ? 1 : 0.5,
                  transition: "color 200ms ease, border-color 240ms ease, box-shadow 240ms ease, opacity 150ms ease",
                  boxShadow: channel === "whatsapp" ? "0 4px 16px rgba(34,197,94,0.25), inset 0 1px 0 rgba(255,255,255,0.26)" : "none",
                }}
              >
                <ChatText size={15} weight={channel === "whatsapp" ? "fill" : "regular"} /> WhatsApp
              </button>
              </div>
            </div>
            {/* Tone */}
            <div style={{ flex: "1 1 0", minWidth: 0 }}>
              <p className="agent-section-label agent-section-label-plain" style={{ margin: "0 0 8px" }}>Tone</p>
              <div style={{ position: "relative" }} ref={toneMenuRef}>
              <button
                onClick={() => setToneMenuOpen((o) => !o)}
                className="chase-tone-btn"
                style={{
                  width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between",
                  padding: "8px 12px", borderRadius: 10, border: "0.5px solid var(--agent-border-subtle)",
                  background: "var(--agent-surface-glass)", cursor: "pointer", transition: "border-color 140ms",
                }}
              >
                <TonePill tone={tone} />
                <span style={{ color: "var(--agent-text-muted)", display: "flex" }}>
                  {toneMenuOpen ? <CaretUp size={13} /> : <CaretDown size={13} />}
                </span>
              </button>
              <AnchoredPanel anchorRef={toneMenuRef} open={toneMenuOpen} onClose={() => setToneMenuOpen(false)} matchWidth bare placement="bottom-start">
                {TONES.map((t) => (
                  <button
                    key={t}
                    onClick={() => { setTone(t); setToneMenuOpen(false); }}
                    className="chase-tone-opt"
                    style={{
                      width: "100%", textAlign: "left", padding: "8px 12px",
                      display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 2,
                      background: tone === t ? "rgba(var(--agent-coral-rgb), 0.10)" : "transparent",
                      border: "none", cursor: "pointer", transition: "background 100ms",
                    }}
                  >
                    <TonePill tone={t} />
                    {t === autoTone(nextChaseNumber) && (
                      <span style={{ fontSize: 10, color: "var(--agent-text-tertiary)", paddingLeft: 14 }}>Recommended</span>
                    )}
                  </button>
                ))}
              </AnchoredPanel>
              </div>
            </div>
          </div>

          {/* WhatsApp-off note + CC toggle — full width beneath the row */}
          {(recipientIsSolicitor || displayShowCcToggle) && (
            <div style={{ padding: "0 20px 12px" }}>
              {recipientIsSolicitor && (
                <p style={{ margin: "0 0 8px", fontSize: 11, color: "var(--agent-text-muted)" }}>
                  Solicitors are emailed, so WhatsApp is off for this recipient.
                </p>
              )}
              {displayShowCcToggle && (
                <div style={{ ...swapFade, display: "flex", flexDirection: "column", gap: 6 }}>
                  {ccContacts.map((c) => {
                    const on = ccOnIds.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        onClick={() => setCcOnIds((prev) => (prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id]))}
                        style={{
                          width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between",
                          padding: "8px 12px", borderRadius: 10,
                          border: on ? "0.5px solid rgba(var(--agent-coral-rgb), 0.18)" : "0.5px solid var(--agent-border-subtle)",
                          background: on ? "rgba(var(--agent-coral-rgb), 0.05)" : "var(--agent-surface-glass)",
                          cursor: "pointer", transition: "all 140ms",
                        }}
                      >
                        <span style={{ fontSize: 12, fontWeight: 500, color: on ? "var(--agent-coral-deep)" : "var(--agent-text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>
                          CC {c.name} <span style={{ fontWeight: 400, opacity: 0.7 }}>({ccRoleWord})</span>
                        </span>
                        <span style={{ width: 34, height: 18, borderRadius: 9, display: "flex", alignItems: "center", background: on ? "var(--agent-coral-deep)" : "var(--agent-border-subtle)", transition: "background 140ms", flexShrink: 0 }}>
                          <span style={{ width: 14, height: 14, borderRadius: "50%", background: "white", boxShadow: "0 1px 4px rgba(0,0,0,0.20)", marginLeft: on ? 16 : 2, transition: "margin-left 140ms" }} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Message area */}
          <div style={{ flex: 1, padding: "14px 20px", display: "flex", flexDirection: "column", gap: 10 }}>
            {/* Generate button — hidden when the AI master switch is off (#291) */}
            {aiOn && (
            <button
              onClick={handleGenerate}
              disabled={isGenerating}
              className={buttonClasses({ variant: "primary", size: "md" })}
              style={{ width: "100%", ["--foreground"]: "#FF6B4A", ["--background"]: "#ffffff" } as CSSProperties}
            >
              {isGenerating
                ? <><CircleNotch size={15} className="animate-spin" />Generating…</>
                : <><Sparkle size={15} weight="fill" />Generate message</>}
            </button>
            )}

            {isHtmlEmpty(messageCore) && !isGenerating && (
              <p style={{ margin: 0, fontSize: 11, color: "var(--agent-text-muted)", textAlign: "center", lineHeight: 1.45 }}>
                We&apos;ll draft a chase based on this property, recipient and tone.
              </p>
            )}

            {generatedContext?.primaryContact && (
              <p style={{ margin: 0, fontSize: 11, color: "var(--agent-text-muted)", textAlign: "center" }}>
                For <span style={{ fontWeight: 600, color: "var(--agent-text-primary)" }}>{generatedContext.primaryContact.name}</span>
                <span style={{ color: "var(--agent-text-tertiary)" }}> ({generatedContext.primaryContact.role})</span>
              </p>
            )}

            {/* Subject — pre-set to "Purchase/Sale of <address>", editable.
                Email only (WhatsApp has none). Blank falls back to the server
                default "Chase: <address>". */}
            {channel === "email" && (
              <div ref={composeTopRef} style={{ scrollMarginTop: 12 }}>
                <p className="agent-section-label agent-section-label-plain" style={{ margin: "0 0 6px" }}>Subject</p>
                <input
                  className="agent-field"
                  value={subject}
                  onChange={(e) => { setSubject(e.target.value); setSubjectDirty(true); }}
                  placeholder={`Chase: ${propertyAddress}`}
                  style={{
                    width: "100%", boxSizing: "border-box",
                    padding: "10px 12px", borderRadius: 10, fontSize: 13,
                    outline: "none", fontFamily: "inherit",
                  }}
                />
              </div>
            )}

            <MessageEditor
              label="Message"
              valueHtml={message}
              onChangeHtml={setMessage}
              placeholder={channel === "email" ? "Generate a message or type your own…" : "Generate a WhatsApp message or type your own…"}
              attachments={attachments}
              onAttachmentsChange={setAttachments}
              charCount={htmlToText(message).length}
              sigStyle={sigStyle}
              sigOptions={sigOptions}
              onSigStyleChange={channel === "email" ? changeSigStyle : undefined}
              onRegenerate={aiOn ? handleGenerate : undefined}
              regenerating={isGenerating}
            />

            {channel === "whatsapp" && attachments.length > 0 && (
              <p style={{ margin: 0, fontSize: 11, color: "var(--agent-text-muted)" }}>
                Files send by email only. WhatsApp won&apos;t include them.
              </p>
            )}

            {error && (
              <div style={{ background: "#fef2f2", border: "0.5px solid #fca5a5", borderRadius: 10, padding: "10px 14px", fontSize: 13, color: "#dc2626" }}>
                {error}
              </div>
            )}

            {/* The signature now lives INSIDE the message editor above (seeded +
                editable, swapped by the style picker), exactly like the New email
                composer — no separate preview card. */}
          </div>
    </>
  );

  // Footer send controls, shared by both shells. The legacy shell wraps these in
  // its glass-v03 bar; GlassDrawer supplies its own footer chrome.
  const chaseFooterInner = (
    <>
          <button
            onClick={handleSend}
            disabled={bodyEmpty || isSending || enquiryDeliveryUncertain}
            className={buttonClasses({ variant: "primary", size: "md" })}
            style={{ width: "100%", ["--foreground"]: channel === "whatsapp" ? "#22c55e" : "#FF6B4A", ["--background"]: "#ffffff" } as CSSProperties}
          >
            {isSending
              ? <><CircleNotch size={15} className="animate-spin" />Sending…</>
              : <><PaperPlaneTilt size={15} weight="fill" />{channel === "whatsapp" ? "Send via WhatsApp" : "Send chase"}</>}
          </button>

          {/* Second path: hand off to the agent's own mail app. Email channel only.
              Sends from their inbox, logged on faith (same as the WhatsApp handoff). */}
          {channel === "email" && (
            <>
              <button
                onClick={handleOpenInMyEmail}
                disabled={bodyEmpty || !selectedRecipient?.email || isSending || hasAttachments || enquiryDeliveryUncertain}
                title={hasAttachments ? "Remove attachments to use your own email app" : "Opens your own email app with this ready to send"}
                className={buttonClasses({ variant: "secondary", size: "md" })}
                style={{ width: "100%", marginTop: 8 }}
              >
                <ArrowSquareOut size={15} weight="bold" /> Open in my email
              </button>
              <p style={{ margin: "6px 0 0", fontSize: 10.5, color: "var(--agent-text-tertiary)", textAlign: "center", lineHeight: 1.45 }}>
                {hasAttachments
                  ? "Files send with Send chase only. Open in my email can't carry attachments."
                  : "Sends from your own inbox. We'll log it as chased."}
              </p>
            </>
          )}

          {/* Recipient / action summary */}
          <p style={{ margin: "8px 0 0", fontSize: 11, color: "var(--agent-text-muted)", textAlign: "center", lineHeight: 1.5 }}>
            {channel === "whatsapp"
              ? (selectedRecipient?.phone
                  ? `We'll log this and open WhatsApp to ${selectedRecipient.name}`
                  : "No phone on file for this recipient")
              : (() => {
                  if (!selectedRecipient?.email) return "No email on file. This will be logged, not sent";
                  const ccPart = effectiveCc.length ? ` · CC: ${effectiveCc.join(", ")}` : "";
                  return `To: ${selectedRecipient.email}${ccPart}`;
                })()}
          </p>
    </>
  );

  // Forward GlassDrawer surface (critique #271): a frosted right-side drawer that
  // reuses the same body + footer nodes. Dev-only; production passes glass=false,
  // so the legacy coral-band shell below is byte-for-byte unchanged.
  if (glass) {
    return (
      <GlassDrawer
        open
        mode="side"
        width={440}
        zLayer="default"
        title={headerTitle}
        subtitle={headerSubtitle}
        flush
        footer={sentCtx ? undefined : <div style={{ width: "100%" }}>{chaseFooterInner}</div>}
        onClose={() => (sentCtx ? onSent() : onClose())}
      >
        {sentCtx ? <ChaseSentOffers ctx={sentCtx} onFinish={onSent} /> : chaseBody}
      </GlassDrawer>
    );
  }

  return createPortal(
    <div className={`fixed inset-0 flex justify-end${isNight ? " nv2-night" : ""}`} data-theme={theme} data-night={isNight ? "" : undefined} style={{ zIndex: 1000 }}>
      {/* Backdrop */}
      <div
        className="absolute inset-0"
        style={{ background: "rgba(0,0,0,0.35)", backdropFilter: "blur(3px)", WebkitBackdropFilter: "blur(3px)", animation: closing ? "agent-backdrop-out 200ms ease both" : "agent-backdrop-in 200ms ease both" }}
        onClick={() => (sentCtx ? onSent() : doClose())}
      />

      {/* Panel */}
      <div
        className="relative z-10 flex flex-col h-full"
        style={{
          width: "min(440px, 100vw)",
          background: "var(--agent-surface-elevated)",
          borderLeft: "0.5px solid rgba(0,0,0,0.08)",
          boxShadow: "-4px 0 24px rgba(0,0,0,0.10)",
          animation: closing
            ? "agent-drawer-out 200ms cubic-bezier(0.25,0,0,1) forwards"
            : "agent-drawer-in 240ms cubic-bezier(0.25,0,0,1) both",
        }}
      >
        {/* ── Header — coral band ─────────────────────────────────── */}
        <div style={{ ...SHEET_BAND_STYLE, display: "flex", alignItems: "center", flexShrink: 0, gap: 12 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <SheetBandHeader
              title={headerTitle}
              subtitle={headerSubtitle}
            />
          </div>
          <button
            onClick={() => (sentCtx ? onSent() : doClose())}
            aria-label="Close"
            className="agent-icon-btn agent-icon-btn-sm"
            style={{ color: "rgba(255,255,255,0.85)", background: "transparent" }}
            onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(255,255,255,0.18)")}
            onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
          >
            <X size={14} weight="bold" />
          </button>
        </div>

        {sentCtx ? (
          <ChaseSentOffers ctx={sentCtx} onFinish={onSent} />
        ) : (
        <>
        <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column" }}>
          {chaseBody}

          {/* Scroll-fade — the compose area is often taller than the drawer, so
              the message box can sit below the fold. This sticky fade dissolves
              the last sliver of content into the footer, cueing "there's more to
              scroll". pointer-events:none so it never blocks the textarea. */}
          <div aria-hidden style={{
            position: "sticky", bottom: 0, height: 30, marginTop: -30, flexShrink: 0,
            background: "linear-gradient(to top, var(--agent-surface-elevated), transparent)",
            pointerEvents: "none",
          }} />
        </div>

        {/* ── Footer / Send ── Design Lab glass v3 (Standard glass) ──── */}
        <div className="glass-v03" style={{
          padding: "14px 20px 18px",
          border: "none",
          borderTop: "0.5px solid rgba(var(--agent-coral-rgb), 0.18)",
        }}>
          {chaseFooterInner}
        </div>
        </>
        )}
      </div>
    </div>,
    document.body
  );
}
