"use client";

// Chase the neighbour agent above/below in the chain.
//
// A focused drawer — deliberately NOT the ChaseDrawer (which is built around
// ChaseTask + Contact recipients for client/solicitor chases and must stay
// untouched). It mirrors the real chase drawer's CONTROLS (glowing recipient
// card, Email/WhatsApp channel row with WhatsApp disabled for a cold agent, a
// tone dropdown, a Generate button, an optional client CC) but the recipient is
// a chain stub agent and there is no task. Loads the recipient on open and only
// writes the AI draft when Generate is pressed. Email-send is branded from the
// sending agent with their signature (same as any chase).
//
// Spec: docs/active/chain-agent-chase/00-spec.md Part C.

import { useState, useEffect, useRef, useCallback } from "react";
import { useVerticalEdgeFade } from "@/lib/agent/use-edge-fade";
import { createPortal } from "react-dom";
import { X, PaperPlaneTilt, CircleNotch, WarningCircle, ArrowsClockwise, ArrowSquareOut, CaretDown, CaretUp, ChatText, EnvelopeSimple, Sparkle } from "@/components/icons/ph";
import { usePortalTheme } from "@/lib/agent/use-portal-theme";
import { AnchoredPanel } from "@/components/ui/Popover";
import { titleCaseKeepAcronyms } from "@/lib/utils";
import { nameWithoutTitle } from "@/lib/contacts/displayName";
import { useOverlayChrome } from "@/lib/agent/use-overlay-chrome";
import { useAgentToast } from "@/components/agent/AgentToaster";
import { SheetBandHeader, SHEET_BAND_STYLE } from "@/components/ui/SheetHeader";
import { MessageEditor } from "@/components/compose/MessageEditor";
import { ChaseSignaturePreview } from "@/components/chase/ChaseSignaturePreview";
import { ContactAvatar } from "@/components/ui/Avatar";
import { RecipientHeaderCard } from "@/components/ui/RecipientHeaderCard";
import { GlassDrawer } from "@/components/ui/GlassDrawer";
import { textToHtml, htmlToText, isHtmlEmpty } from "@/lib/chase/rich-text";
import {
  draftNeighbourChaseAction,
  sendNeighbourChaseAction,
  openNeighbourChaseInEmailAction,
  getNeighbourChaseContextAction,
  setNeighbourAgentAction,
  getLinkChaseContextAction,
  draftLinkChaseAction,
  sendLinkChaseAction,
  openLinkChaseInEmailAction,
} from "@/app/actions/neighbour-chase";
import { markChainLinkChasedAction } from "@/app/actions/chains";
import type { ChainCopy, NeighbourChaseDirection } from "@/lib/services/neighbour-chase";

type Tone = "Friendly" | "Professional" | "Polite Yet Firm" | "Chase Up" | "Urgent" | "Final Reminder";
const TONES: Tone[] = ["Friendly", "Professional", "Polite Yet Firm", "Chase Up", "Urgent", "Final Reminder"];
const TONE_DISPLAY: Record<Tone, string> = {
  "Friendly": "Friendly",
  "Professional": "Professional",
  "Polite Yet Firm": "Polite yet firm",
  "Chase Up": "Chase up",
  "Urgent": "Urgent",
  "Final Reminder": "Final reminder",
};

// Coloured dot on the functional tone scale — same colour system as the reminder
// chase drawer (ChaseDrawer TONE_META).
const TONE_META: Record<Tone, { dot: string }> = {
  "Friendly": { dot: "#16a34a" },
  "Professional": { dot: "#2563eb" },
  "Polite Yet Firm": { dot: "#ca8a04" },
  "Chase Up": { dot: "#ea580c" },
  "Urgent": { dot: "#dc2626" },
  "Final Reminder": { dot: "#991b1b" },
};

function TonePill({ tone }: { tone: Tone }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 7, minWidth: 0 }}>
      <span style={{ width: 7, height: 7, borderRadius: "50%", background: TONE_META[tone].dot, flexShrink: 0 }} />
      {TONE_DISPLAY[tone]}
    </span>
  );
}

type Props = {
  transactionId: string;
  // Neighbour mode default. In LINK mode (chainLinkId set) the direction is
  // derived server-side from the link's position, so this is ignored.
  direction?: NeighbourChaseDirection;
  neighbourName?: string | null;
  neighbourAddress?: string | null;
  onClose: () => void;
  // Fired after a chase is successfully sent (either path) so the parent can
  // refresh the chain activity feed without waiting for a reopen.
  onSent?: () => void;
  // Per-step chase: the specific far-side step to ask about. Omitted → the
  // draft falls back to the tracker's next outstanding step.
  targetStepName?: string | null;
  // LINK mode (critique #285): chase a SPECIFIC chain link — any position,
  // claimed or stub — to confirm it's ready to exchange. When set, the drawer
  // targets that link instead of the immediate neighbour, and the copy + actions
  // switch to the exchange-readiness chase. `transactionId` is then the file the
  // push checklist is open on.
  chainLinkId?: string | null;
  // DEV-ONLY (/dev/sheets): seed the recipient context so the drawer renders
  // populated without a server round-trip. Production never passes this.
  previewContext?: { name: string; email: string; address: string; stepName?: string | null } | null;
  // Forward GlassDrawer surface (critique #271). Defaults off so production is
  // byte-for-byte unchanged; the drawers-compare workspace passes it true.
  glass?: boolean;
};

function reasonMessage(reason: string, direction: NeighbourChaseDirection, linkMode = false): string {
  const where = direction === "onward" ? "above" : "below";
  switch (reason) {
    case "recipient_changed":
      return "The recipients have changed. Reopen the chase and check who will get it.";
    case "not_sent":
      return "TSP did not send the email. Check the address and email settings. No chase was recorded.";
    case "unconfirmed":
      return "We could not confirm the send. Check your email before trying again.";
    case "no_chain":
      return "This sale isn't in a chain yet, so there's no one to chase.";
    case "no_neighbour":
      return `There's no sale ${where} this one in the chain yet. Add it on the Chain tab first.`;
    case "not_in_chain":
      return "That sale is no longer part of this chain.";
    case "is_self":
      return "That's your own sale, so there's nothing to chase.";
    case "no_email":
      return linkMode
        ? "We don't have an email for this agent yet. Add it on the Chain tab, then you can chase them."
        : `We don't have an email for the agent ${where} in the chain. Add their email on the Chain tab, then you can chase them.`;
    case "claimed":
      return "That agent already has an account with us and gets their own updates, so there's no need to chase them here.";
    case "ai_unavailable":
    case "ai_failed":
      return "We couldn't draft a message just now. Try again in a moment.";
    default:
      return "We couldn't set up this chase. Try again.";
  }
}

function relativeAgo(value: Date | string | null): string {
  if (!value) return "";
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return "";
  const mins = Math.round((Date.now() - then) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} minute${mins === 1 ? "" : "s"} ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hour${hrs === 1 ? "" : "s"} ago`;
  const days = Math.round(hrs / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

export function ChaseNeighbourDrawer({ transactionId, direction, neighbourName, neighbourAddress, onClose, onSent, targetStepName, chainLinkId, previewContext, glass = false }: Props) {
  const { theme, isNight } = usePortalTheme();
  const { toast } = useAgentToast();
  // LINK mode (#285) targets a specific chain link to confirm ready-to-exchange;
  // neighbour mode cold-emails the immediate unclaimed neighbour. `dir` is only
  // meaningful in neighbour mode (link mode derives direction server-side).
  const linkMode = !!chainLinkId;
  const dir: NeighbourChaseDirection = direction ?? "onward";
  const [markingChased, setMarkingChased] = useState(false);
  const bodyFade = useVerticalEdgeFade(); // soft edge on the drawer body (#292)
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (closeTimer.current) clearTimeout(closeTimer.current); }, []);
  const doClose = useCallback(() => {
    if (closing) return;
    setClosing(true);
    closeTimer.current = setTimeout(onClose, 200);
  }, [closing, onClose]);
  useOverlayChrome(doClose);

  // Recipient / context (loaded on open, no AI).
  const [loadingContext, setLoadingContext] = useState(true);
  const [errorReason, setErrorReason] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(neighbourName ?? null);
  const [email, setEmail] = useState<string | null>(null);
  const [address, setAddress] = useState<string | null>(neighbourAddress ?? null);
  const [stepName, setStepName] = useState<string | null>(targetStepName ?? null);
  const [lastChasedAt, setLastChasedAt] = useState<Date | string | null>(null);
  const [ccCandidates, setCcCandidates] = useState<ChainCopy[]>([]);

  // Compose.
  const [tone, setTone] = useState<Tone>("Professional");
  const [subject, setSubject] = useState("");
  const [bodyHtml, setBodyHtml] = useState("");
  const [generating, setGenerating] = useState(false);
  const [sending, setSending] = useState(false);
  const [confirmResend, setConfirmResend] = useState(false);
  const [ccOn, setCcOn] = useState(false);

  // Tone dropdown — rides the controlled AnchoredPanel (matchWidth, locked
  // glass, handles portal / flip / shift / outside-click / escape).
  const [toneMenuOpen, setToneMenuOpen] = useState(false);
  const toneMenuRef = useRef<HTMLDivElement>(null);
  const closeToneMenu = useCallback(() => setToneMenuOpen(false), []);

  // Inline "add the agent's details" (when we have no email yet).
  const [agentName, setAgentName] = useState("");
  const [agentEmail, setAgentEmail] = useState("");
  const [savingAgent, setSavingAgent] = useState(false);

  const hasGenerated = !isHtmlEmpty(bodyHtml);
  // Address split for the header card (street bold, town/postcode beneath).
  const nCommaIdx = address ? address.indexOf(",") : -1;
  const nAddrLine1 = nCommaIdx >= 0 ? address!.slice(0, nCommaIdx).trim() : (address ?? "");
  const nAddrLine2 = nCommaIdx >= 0 ? address!.slice(nCommaIdx + 1).trim() : "";

  const loadContext = useCallback(async () => {
    setLoadingContext(true);
    setErrorReason(null);
    // Dev harness: render populated from the seeded context, no server call.
    if (previewContext) {
      setName(previewContext.name);
      setEmail(previewContext.email);
      setAddress(previewContext.address);
      if (previewContext.stepName !== undefined) setStepName(previewContext.stepName ?? null);
      setLoadingContext(false);
      return;
    }
    if (linkMode && chainLinkId) {
      const res = await getLinkChaseContextAction({ fileTransactionId: transactionId, chainLinkId }).catch(() => null);
      setLoadingContext(false);
      if (!res) { setErrorReason("no_chain"); return; }
      if (!res.ok) { setErrorReason(res.reason); return; }
      const c = res.context;
      setName(c.recipientName);
      setEmail(c.recipientEmail);
      setAddress(c.recipientAddress ?? neighbourAddress ?? null);
      setLastChasedAt(c.lastChasedAt);
      setCcCandidates(c.ccCandidates);
      setCcOn(false);
      setSubject(`Ready to exchange on ${c.recipientAddress ?? neighbourAddress ?? "your sale"}?`);
      // A stub link with no saved email can't be chased from here — add it on the
      // Chain tab first. Claimed links always carry the agent's login email.
      if (!c.recipientEmail) setErrorReason("no_email");
      return;
    }
    const res = await getNeighbourChaseContextAction({ transactionId, direction: dir, stepName: targetStepName }).catch(() => null);
    setLoadingContext(false);
    if (!res) { setErrorReason("no_chain"); return; }
    if (!res.ok) { setErrorReason(res.reason); return; }
    const c = res.context;
    setName(c.neighbourName);
    setEmail(c.neighbourEmail);
    setAddress(c.neighbourAddress ?? neighbourAddress ?? null);
    setStepName(c.stepName);
    setLastChasedAt(c.lastChasedAt);
    setCcCandidates(c.ccCandidates);
      setCcOn(false);
    setSubject(`Quick update on ${c.neighbourAddress ?? neighbourAddress ?? "your side of the chain"}?`);
  }, [transactionId, dir, targetStepName, neighbourAddress, linkMode, chainLinkId, previewContext]);

  useEffect(() => { void loadContext(); }, [loadContext]);

  const generate = useCallback(async (withTone: Tone) => {
    setGenerating(true);
    if (linkMode && chainLinkId) {
      const res = await draftLinkChaseAction({ fileTransactionId: transactionId, chainLinkId, tone: withTone }).catch(() => null);
      setGenerating(false);
      if (!res) { toast.error("We couldn't draft a message just now. Try again in a moment."); return; }
      if (!res.ok) { toast.error(reasonMessage(res.reason, dir)); return; }
      setSubject(res.draft.subject);
      setBodyHtml(textToHtml(res.draft.body));
      setName(res.draft.recipientName);
      setEmail(res.draft.recipientEmail);
      setLastChasedAt(res.draft.lastChasedAt);
      setCcCandidates(res.draft.ccCandidates);
      setCcOn(false);
      setConfirmResend(false);
      return;
    }
    const res = await draftNeighbourChaseAction({ transactionId, direction: dir, tone: withTone, stepName: targetStepName }).catch(() => null);
    setGenerating(false);
    if (!res) { toast.error("We couldn't draft a message just now. Try again in a moment."); return; }
    if (!res.ok) { toast.error(reasonMessage(res.reason, dir)); return; }
    setSubject(res.draft.subject);
    setBodyHtml(textToHtml(res.draft.body));
    setName(res.draft.neighbourName);
    setEmail(res.draft.neighbourEmail);
    setStepName(res.draft.stepName);
    setLastChasedAt(res.draft.lastChasedAt);
    setCcCandidates(res.draft.ccCandidates);
      setCcOn(false);
    setConfirmResend(false);
  }, [transactionId, dir, targetStepName, toast, linkMode, chainLinkId]);

  // Changing tone re-drafts in the new tone once a draft already exists (else it
  // just sets the tone the first Generate will use).
  function chooseTone(t: Tone) {
    setTone(t);
    closeToneMenu();
    if (hasGenerated) void generate(t);
  }

  async function saveAgent() {
    if (!agentEmail.includes("@")) return;
    setSavingAgent(true);
    const res = await setNeighbourAgentAction({ transactionId, direction: dir, name: titleCaseKeepAcronyms(agentName), email: agentEmail.trim().toLowerCase() }).catch(() => null);
    setSavingAgent(false);
    if (!res || !res.ok) { toast.error("Couldn't save the agent's details. Check the email and try again."); return; }
    setErrorReason(null);
    void loadContext();
  }

  async function handleSend(force: boolean) {
    if (isHtmlEmpty(bodyHtml)) return;
    setSending(true);
    const res = (linkMode && chainLinkId)
      ? await sendLinkChaseAction({ fileTransactionId: transactionId, chainLinkId, subject, bodyHtml, bodyText: htmlToText(bodyHtml), force, includeCc: ccOn, reviewedTo: email, reviewedCopies: ccCandidates }).catch(() => null)
      : await sendNeighbourChaseAction({ transactionId, direction: dir, subject, bodyHtml, bodyText: htmlToText(bodyHtml), force, includeCc: ccOn, reviewedTo: email, reviewedCopies: ccCandidates }).catch(() => null);
    setSending(false);
    if (!res || !res.ok) {
      if (res && !res.ok && res.reason === "recently_chased" && !force) {
        setLastChasedAt(res.lastChasedAt ?? lastChasedAt);
        setConfirmResend(true);
        return;
      }
      toast.error(res && !res.ok ? reasonMessage(res.reason, dir) : "Check your email before trying again. The send is unconfirmed.");
      return;
    }
    toast.success(name ? `Chase sent to ${name}` : "Chase sent");
    onSent?.();
    onClose();
  }

  // An email draft has no confirmed send. Only a separate manual action records a chase.
  async function handleOpenInMyEmail(force: boolean) {
    if (isHtmlEmpty(bodyHtml) || !email) return;
    setSending(true);
    const res = (linkMode && chainLinkId)
      ? await openLinkChaseInEmailAction({ fileTransactionId: transactionId, chainLinkId, subject, bodyText: htmlToText(bodyHtml), force, includeCc: ccOn, reviewedTo: email, reviewedCopies: ccCandidates }).catch(() => null)
      : await openNeighbourChaseInEmailAction({ transactionId, direction: dir, subject, bodyText: htmlToText(bodyHtml), force, includeCc: ccOn, reviewedTo: email, reviewedCopies: ccCandidates }).catch(() => null);
    setSending(false);
    if (!res || !res.ok) {
      if (res && !res.ok && res.reason === "recently_chased" && !force) {
        setLastChasedAt(res.lastChasedAt ?? lastChasedAt);
        setConfirmResend(true);
        return;
      }
      toast.error(res && !res.ok ? reasonMessage(res.reason, dir) : "Couldn't open your email, try again.");
      return;
    }
    const params = new URLSearchParams();
    if (res.copied?.length) params.set("cc", res.copied.join(","));
    params.set("subject", subject);
    params.set("body", htmlToText(bodyHtml));
    const query = params.toString().replace(/\+/g, "%20");
    window.location.href = `mailto:${res.toEmail}?${query}`;
    toast.success("Opened in your email");
    onClose();
  }

  // Already chased another way → stamp lastAgentChasedAt without sending (the
  // lighter path, inside the drawer, for the push-to-exchange chase). (#285)
  async function handleMarkChased() {
    if (!chainLinkId) return;
    setMarkingChased(true);
    const res = await markChainLinkChasedAction(chainLinkId).catch(() => null);
    setMarkingChased(false);
    if (!res || !res.ok) { toast.error(res && !res.ok ? res.error : "Couldn't mark as chased, try again."); return; }
    toast.success(name ? `Marked chased · ${name}` : "Marked as chased");
    onSent?.();
    onClose();
  }

  const whichNeighbour = dir === "onward" ? "above" : "below";
  // Neighbour mode: "no_email" gets the inline add-agent form. Link mode has no
  // inline form (claimed links always have an email; a stub without one is added
  // on the Chain tab), so there every error is a hard block.
  const showAddForm = errorReason === "no_email" && !linkMode;
  const blocked = !!errorReason && !showAddForm;

  const headerTitle = linkMode ? "Chase to exchange" : `Chase the agent ${whichNeighbour}`;

  // Shared body content, hoisted so the legacy coral-band drawer and the forward
  // GlassDrawer render the identical nodes (critique #271). The legacy shell wraps
  // this in its own masked scroll container; GlassDrawer supplies its own body
  // scroll + edge fades, with the px-6 py-5 space-y-4 spacing re-applied inside.
  const neighbourBody = (
          loadingContext ? (
            <div className="flex items-center justify-center gap-2 py-10" style={{ color: "var(--agent-text-muted)" }}>
              <CircleNotch size={16} className="animate-spin" /> <span className="text-sm">Loading…</span>
            </div>
          ) : showAddForm ? (
            <div className="rounded-xl px-4 py-4 space-y-3" style={{ background: "var(--agent-surface-subtle)", border: "1px solid var(--agent-border-default)" }}>
              <p className="text-sm" style={{ color: "var(--agent-text-primary)", lineHeight: 1.5 }}>
                We don&apos;t have an email for the agent {whichNeighbour}{address ? ` (handling ${address})` : ""}. Add their details to chase them, and we&apos;ll save them against that property for next time.
              </p>
              <div className="space-y-1">
                <label className="block text-xs font-semibold" style={{ color: "var(--agent-text-secondary)" }}>Agent name (optional)</label>
                <input
                  type="text"
                  value={agentName}
                  onChange={(e) => setAgentName(e.target.value)}
                  onBlur={(e) => { if (e.target.value.trim()) setAgentName(titleCaseKeepAcronyms(e.target.value)); }}
                  placeholder="e.g. Philippa Scott"
                  className="w-full glass-input agent-focus text-sm px-3 py-2 rounded-lg text-slate-900/90 transition-all"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold" style={{ color: "var(--agent-text-secondary)" }}>Agent email</label>
                <input
                  type="email"
                  value={agentEmail}
                  onChange={(e) => setAgentEmail(e.target.value)}
                  onBlur={(e) => setAgentEmail(e.target.value.trim().toLowerCase())}
                  placeholder="agent@agency.co.uk"
                  className="w-full glass-input agent-focus text-sm px-3 py-2 rounded-lg text-slate-900/90 transition-all"
                />
              </div>
            </div>
          ) : blocked ? (
            <div className="rounded-xl px-4 py-4" style={{ background: "var(--agent-surface-subtle)", border: "1px solid var(--agent-border-default)" }}>
              <p className="text-sm" style={{ color: "var(--agent-text-primary)", lineHeight: 1.5 }}>
                {reasonMessage(errorReason!, dir, linkMode)}
              </p>
            </div>
          ) : (
            <>
              {/* Property + recipient — the canonical two-zone header card (the
                  neighbour's address on top, the agent you're chasing beneath). */}
              <RecipientHeaderCard
                addressLine1={nAddrLine1 || "This sale's chain"}
                addressLine2={nAddrLine2 || undefined}
                recipient={{
                  name: name ?? `The agent ${whichNeighbour} in the chain`,
                  avatar: <ContactAvatar contact={{ name: name ?? "Agent", roleType: "agent" }} size={34} />,
                  meta: (
                    <>
                      {email && <span style={{ display: "block", fontSize: 11.5, color: "var(--agent-text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{email}</span>}
                      {lastChasedAt && <span style={{ display: "block", fontSize: 11.5, color: "var(--agent-text-muted)", marginTop: 2 }}>Last chased {relativeAgo(lastChasedAt)}</span>}
                    </>
                  ),
                }}
              />

              {/* What we're asking */}
              <p className="text-xs" style={{ color: "var(--agent-text-secondary)", lineHeight: 1.5 }}>
                {linkMode
                  ? "Asking them to confirm whether their sale is ready to exchange yet."
                  : stepName
                    ? `Asking them to confirm whether this has happened on their side: ${stepName}.`
                    : "Asking them for a general update on their side of the chain."}
              </p>

              {/* Channel + Tone row — mirrors the real chase drawer. WhatsApp is
                  shown but disabled: we never WhatsApp a cold agent. */}
              <div style={{ display: "flex", gap: 12 }}>
                <div style={{ flex: "1 1 0", minWidth: 0 }}>
                  <p className="agent-section-label" style={{ margin: "0 0 8px" }}>Channel</p>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button
                      type="button"
                      aria-pressed
                      style={{
                        flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 7,
                        padding: "10px 0", borderRadius: 12, fontSize: 13, fontWeight: 600,
                        border: "1.5px solid var(--agent-coral)", backgroundColor: "var(--agent-coral)", color: "white",
                        cursor: "default", boxShadow: "0 4px 16px rgba(var(--agent-coral-rgb), 0.28)",
                      }}
                    >
                      <EnvelopeSimple size={15} weight="fill" /> Email
                    </button>
                    <button
                      type="button"
                      disabled
                      title="WhatsApp isn't available for a chain agent we haven't worked with"
                      style={{
                        flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 7,
                        padding: "10px 0", borderRadius: 12, fontSize: 13, fontWeight: 600,
                        border: "0.5px solid var(--agent-border-subtle)", backgroundColor: "var(--agent-surface-glass)",
                        color: "var(--agent-text-muted)", cursor: "not-allowed", opacity: 0.5,
                      }}
                    >
                      <ChatText size={15} weight="regular" /> WhatsApp
                    </button>
                  </div>
                </div>

                {/* Tone dropdown */}
                <div style={{ flex: "1 1 0", minWidth: 0 }}>
                  <p className="agent-section-label" style={{ margin: "0 0 8px" }}>Tone</p>
                  <div style={{ position: "relative" }} ref={toneMenuRef}>
                    <button
                      type="button"
                      disabled={generating || sending}
                      onClick={() => setToneMenuOpen((o) => !o)}
                      style={{
                        width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between",
                        padding: "9px 12px", borderRadius: 10, border: "0.5px solid var(--agent-border-subtle)",
                        background: "var(--agent-surface-glass)", cursor: "pointer", fontSize: 13, fontWeight: 600,
                        color: "var(--agent-text-primary)",
                      }}
                    >
                      <TonePill tone={tone} />
                      <span style={{ color: "var(--agent-text-muted)", display: "flex" }}>
                        {toneMenuOpen ? <CaretUp size={13} /> : <CaretDown size={13} />}
                      </span>
                    </button>
                    <AnchoredPanel anchorRef={toneMenuRef} open={toneMenuOpen} onClose={closeToneMenu} matchWidth bare placement="bottom-start">
                      {TONES.map((t) => (
                        <button
                          key={t}
                          onClick={() => chooseTone(t)}
                          style={{
                            width: "100%", textAlign: "left", padding: "9px 12px", fontSize: 13, fontWeight: 500,
                            background: tone === t ? "rgba(var(--agent-coral-rgb), 0.10)" : "transparent",
                            color: tone === t ? "var(--agent-coral-deep)" : "var(--agent-text-primary)",
                            border: "none", cursor: "pointer",
                          }}
                        >
                          <TonePill tone={t} />
                        </button>
                      ))}
                    </AnchoredPanel>
                  </div>
                </div>
              </div>

              {/* CC toggle — beneath the channel/tone row, matching the reminder
                  chase drawer's placement + toggle style. Copies every client on
                  this side (e.g. joint sellers or a buyer couple). */}
              {ccCandidates.length > 0 && (
                <button
                  onClick={() => setCcOn((v) => !v)}
                  title={`Also copy ${ccCandidates.map((c) => nameWithoutTitle(c.name)).join(", ")} on this email`}
                  style={{
                    width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between",
                    padding: "8px 12px", borderRadius: 10,
                    border: ccOn ? "0.5px solid rgba(var(--agent-coral-rgb), 0.18)" : "0.5px solid var(--agent-border-subtle)",
                    background: ccOn ? "rgba(var(--agent-coral-rgb), 0.05)" : "var(--agent-surface-glass)",
                    cursor: "pointer", transition: "all 140ms",
                  }}
                >
                  <span style={{ fontSize: 12, fontWeight: 500, color: ccOn ? "var(--agent-coral-deep)" : "var(--agent-text-muted)" }}>
                    CC {ccCandidates.map((c) => nameWithoutTitle(c.name)).join(" & ")} <span style={{ fontWeight: 400, opacity: 0.7 }}>(your client{ccCandidates.length > 1 ? "s" : ""})</span>
                  </span>
                  <span style={{ width: 34, height: 18, borderRadius: 9, display: "flex", alignItems: "center", background: ccOn ? "var(--agent-coral-deep)" : "var(--agent-border-subtle)", transition: "background 140ms", flexShrink: 0 }}>
                    <span style={{ width: 14, height: 14, borderRadius: "50%", background: "white", boxShadow: "0 1px 4px rgba(0,0,0,0.20)", marginLeft: ccOn ? 16 : 2, transition: "margin-left 140ms" }} />
                  </span>
                </button>
              )}

              {/* Subject */}
              <div className="space-y-1">
                <label className="block text-xs font-semibold" style={{ color: "var(--agent-text-secondary)" }}>Subject</label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full glass-input agent-focus text-sm px-3 py-2 rounded-lg text-slate-900/90 transition-all"
                />
              </div>

              {/* Message — Generate button until a draft exists, then the composer. */}
              <div className="space-y-2">
                {hasGenerated ? (
                  <>
                    <MessageEditor
                      label="Message"
                      valueHtml={bodyHtml}
                      onChangeHtml={(html) => { setBodyHtml(html); setConfirmResend(false); }}
                      placeholder="Write your message…"
                      attachments={[]}
                      onAttachmentsChange={() => {}}
                      charCount={htmlToText(bodyHtml).length}
                      onRegenerate={() => void generate(tone)}
                      regenerating={generating || sending}
                    />
                    <ChaseSignaturePreview transactionId={transactionId} visible={!isHtmlEmpty(bodyHtml)} />
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => void generate(tone)}
                      disabled={generating}
                      style={{
                        width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                        padding: "12px 0", borderRadius: 12, fontSize: 14, fontWeight: 700, color: "white",
                        border: "none", cursor: generating ? "not-allowed" : "pointer",
                        background: generating
                          ? "rgba(var(--agent-coral-rgb), 0.5)"
                          : "linear-gradient(135deg, var(--agent-coral-deep), var(--agent-coral-light))",
                        boxShadow: generating ? "none" : "0 4px 20px rgba(var(--agent-coral-rgb), 0.32)",
                      }}
                    >
                      {generating
                        ? <><CircleNotch size={15} className="animate-spin" />Drafting…</>
                        : <><Sparkle size={15} weight="fill" />Generate message</>}
                    </button>
                    <p style={{ margin: "6px 0 0", fontSize: 11.5, color: "var(--agent-text-muted)", textAlign: "center" }}>
                      We&apos;ll draft a chase based on this property, the agent and tone.
                    </p>
                  </>
                )}
              </div>

              {confirmResend && (
                <div className="rounded-lg px-3 py-2.5 flex items-start gap-2" style={{ background: "rgba(245,158,11,0.08)", border: "0.5px solid rgba(245,158,11,0.3)" }}>
                  <WarningCircle size={15} weight="fill" style={{ color: "#b45309", flexShrink: 0, marginTop: 1 }} />
                  <p className="text-xs" style={{ color: "var(--agent-text-primary)", lineHeight: 1.5 }}>
                    You chased this agent {relativeAgo(lastChasedAt)}. Send another chase?
                  </p>
                </div>
              )}
            </>
          )
  );

  // Footer actions, shared by both shells. The legacy shell wraps these in its
  // glass-v03 bar; GlassDrawer supplies its own footer chrome.
  const neighbourFooterInner = (
          loadingContext ? (
            <button onClick={onClose} className="agent-btn agent-btn-neutral agent-btn-sm">Close</button>
          ) : showAddForm ? (
            <div style={{ display: "flex", gap: 8 }}>
              <button
                onClick={() => void saveAgent()}
                disabled={savingAgent || !agentEmail.includes("@")}
                style={{
                  flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                  padding: "12px 0", borderRadius: 12, fontSize: 14, fontWeight: 700, color: "white", border: "none",
                  cursor: savingAgent || !agentEmail.includes("@") ? "not-allowed" : "pointer",
                  background: savingAgent || !agentEmail.includes("@")
                    ? "rgba(var(--agent-coral-rgb), 0.35)"
                    : "linear-gradient(135deg, var(--agent-coral-deep), var(--agent-coral-light))",
                }}
              >
                {savingAgent ? <><CircleNotch size={15} className="animate-spin" />Saving…</> : "Save & continue"}
              </button>
              <button onClick={doClose} className="agent-btn agent-btn-neutral agent-btn-sm">Cancel</button>
            </div>
          ) : blocked ? (
            linkMode && chainLinkId && errorReason === "no_email" ? (
              // No email to send to, but you may have chased them another way.
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  onClick={() => void handleMarkChased()}
                  disabled={markingChased}
                  style={{
                    flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                    padding: "12px 0", borderRadius: 12, fontSize: 14, fontWeight: 700, color: "white", border: "none",
                    cursor: markingChased ? "not-allowed" : "pointer",
                    background: markingChased ? "rgba(var(--agent-coral-rgb), 0.35)" : "linear-gradient(135deg, var(--agent-coral-deep), var(--agent-coral-light))",
                  }}
                >
                  {markingChased ? "Marking…" : "Mark as chased"}
                </button>
                <button onClick={doClose} className="agent-btn agent-btn-neutral agent-btn-sm">Close</button>
              </div>
            ) : (
              <button onClick={onClose} className="agent-btn agent-btn-neutral agent-btn-sm">Close</button>
            )
          ) : (
            <>
              <button
                onClick={() => { void handleSend(confirmResend); }}
                disabled={!hasGenerated || generating || sending}
                style={{
                  width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                  padding: "13px 0", borderRadius: 12, fontSize: 14, fontWeight: 700,
                  border: "none", cursor: !hasGenerated || generating || sending ? "not-allowed" : "pointer",
                  transition: "all 160ms",
                  background: !hasGenerated || sending
                    ? "rgba(var(--agent-coral-rgb), 0.35)"
                    : "linear-gradient(135deg, var(--agent-coral-deep), var(--agent-coral-light))",
                  color: "white",
                  boxShadow: !hasGenerated || sending ? "none" : "0 4px 20px rgba(var(--agent-coral-rgb), 0.28)",
                }}
              >
                {sending
                  ? <><CircleNotch size={15} className="animate-spin" />Sending…</>
                  : <><PaperPlaneTilt size={15} weight="fill" />{confirmResend ? "Send anyway" : "Send chase"}</>}
              </button>

              <button
                onClick={() => { void handleOpenInMyEmail(confirmResend); }}
                disabled={!hasGenerated || !email || generating || sending}
                title="Opens your own email app with this ready to send"
                style={{
                  marginTop: 8, width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 7,
                  padding: "11px 0", borderRadius: 12, fontSize: 13, fontWeight: 600,
                  border: "0.5px solid var(--agent-border-default)", background: "var(--agent-surface-glass)",
                  color: (!hasGenerated || !email) ? "var(--agent-text-tertiary)" : "var(--agent-text-primary)",
                  cursor: (!hasGenerated || !email || generating || sending) ? "not-allowed" : "pointer",
                  transition: "all 150ms",
                }}
              >
                <ArrowSquareOut size={15} weight="bold" /> Open in my email
              </button>
              <p style={{ margin: "6px 0 0", fontSize: 10.5, color: "var(--agent-text-tertiary)", textAlign: "center", lineHeight: 1.45 }}>
                Sends from your own inbox. We&apos;ll log it as chased.
              </p>

              <p style={{ margin: "8px 0 0", fontSize: 11, color: "var(--agent-text-muted)", textAlign: "center", lineHeight: 1.5 }}>
                {email ? `To: ${email}` : "No email on file. This will be logged, not sent"}
              </p>

              {/* Lighter path: you chased them another way, just record it. (#285) */}
              {linkMode && (
                <button
                  onClick={() => void handleMarkChased()}
                  disabled={markingChased || sending}
                  style={{
                    margin: "12px auto 0", display: "block", background: "none", border: "none", padding: "2px 6px",
                    fontSize: 12, fontWeight: 600, color: "var(--agent-text-muted)",
                    cursor: markingChased || sending ? "not-allowed" : "pointer", textDecoration: "underline", textUnderlineOffset: 2,
                  }}
                >
                  {markingChased ? "Marking…" : "Already chased them another way? Mark as chased"}
                </button>
              )}
            </>
          )
  );

  // Forward GlassDrawer surface (critique #271): a frosted right-side drawer that
  // reuses the same body + footer nodes. Dev-only; glass=false keeps the legacy
  // coral-band drawer byte-for-byte unchanged. Escalated so it sits above the
  // ChainDrawer when opened nested from the chain tab.
  if (glass) {
    return (
      <GlassDrawer
        open
        mode="side"
        width={480}
        zLayer="escalated"
        title={headerTitle}
        onClose={doClose}
        flush
        footer={<div style={{ width: "100%" }}>{neighbourFooterInner}</div>}
      >
        <div className="px-6 py-5 space-y-4">{neighbourBody}</div>
      </GlassDrawer>
    );
  }

  return createPortal(
    <div data-theme={theme} data-night={isNight ? "" : undefined} className={`fixed inset-0 flex justify-end${isNight ? " nv2-night" : ""}`} style={{ zIndex: 1000 }}>
      <div className={`fixed inset-0 agent-backdrop-overlay${closing ? " agent-backdrop-closing" : ""}`} onClick={doClose} />

      <div
        role="dialog"
        aria-label="Chase the neighbour agent"
        className="relative z-10 flex flex-col h-full resp-drawer"
        style={{
          width: "min(480px, calc(100vw - 48px))",
          background: "var(--agent-surface-elevated)",
          borderLeft: "0.5px solid rgba(0,0,0,0.08)",
          boxShadow: "-4px 0 24px rgba(0,0,0,0.10)",
          animation: closing
            ? "agent-drawer-out 200ms cubic-bezier(0.25,0,0,1) forwards"
            : "agent-drawer-in 240ms cubic-bezier(0.25,0,0,1) both",
        }}
      >
        {/* Header */}
        <div style={{ ...SHEET_BAND_STYLE, display: "flex", alignItems: "center", flexShrink: 0, gap: 12 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <SheetBandHeader kicker="Chain" title={headerTitle} />
          </div>
          <button
            onClick={doClose}
            aria-label="Close"
            className="agent-icon-btn agent-icon-btn-sm"
            style={{ color: "rgba(255,255,255,0.85)", background: "transparent" }}
            onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(255,255,255,0.18)")}
            onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
          >
            <X size={14} weight="bold" />
          </button>
        </div>

        {/* Body */}
        <div ref={bodyFade.ref} onScroll={bodyFade.onScroll} className="flex-1 overflow-y-auto px-6 py-5 space-y-4" style={{ maskImage: bodyFade.mask, WebkitMaskImage: bodyFade.mask }}>
          {neighbourBody}
        </div>

        {/* Footer */}
        <div className="glass-v03" style={{ padding: "14px 20px 18px", border: "none", borderTop: "0.5px solid rgba(var(--agent-coral-rgb), 0.18)" }}>
          {neighbourFooterInner}
        </div>
      </div>
    </div>,
    document.body,
  );
}
