// lib/email/client-chase-digest.ts
//
// B4 of the client-chase arc (Sub-arc B). Two exports:
//   1. assembleDigestPayload — pure function that turns a (transaction,
//      contact, due-milestones[]) into the { subject, text, html, unsubscribeUrl }
//      shape that OutboundEmailQueue payloads expect. Testable in isolation.
//   2. enqueueClientChaseDigest — calls (1), enqueues via A5's enqueueEmail
//      with recipientContactId set, then updates ClientChaseState for each
//      milestone in the digest (chaseCount++, lastChasedAt=now, firstChasedAt
//      if null). No real send here — drainOutboundQueue (cron at 09:00 UTC)
//      ships the queued row during business hours.
//
// NO PRODUCTION CALLERS in B4. B7's cron is the production wire-up. Until
// then this code is dormant and only exercised by scripts/verify-b4.ts.
//
// ────────────────────────────────────────────────────────────────────────────
// COPY: locked in the pre-B7 copy batch (surface 1 of 4). Three tones:
//   DIY    — every item is who:"you" (client confirms their own action)
//   NUDGE  — every item is who:"solicitor"|"lender" (third party owns it)
//   MIXED  — items span both categories
// NUDGE/MIXED further branches on the "sitting with" phrasing:
//   "your solicitor"            (all NUDGE items are who:"solicitor")
//   "your lender"               (all NUDGE items are who:"lender" — PM6/PM11)
//   "your solicitor or lender"  (mixed solicitor + lender NUDGE items)
// House style: calm, warm subject rotated across a few human variants
// (audit #12 — the old "N updates needed" read like a bill and dragged
// opens down), no em-dashes, no exclamation marks, no filler. The count
// lives in the body, not the subject. The CTA is a single link (no per-item deep links —
// decided in the copy batch to keep the email a dumb text+link and let
// the page be authoritative on what's due).
// ────────────────────────────────────────────────────────────────────────────

import { prisma } from "@/lib/prisma";
import { isClientChaseable } from "@/lib/chase/chaseable-milestones";
import { preheader } from "@/lib/email/preheader";
import { enqueueEmail } from "@/lib/email/outboundQueue";
import { recordEvent } from "@/lib/command/events/write";
import { buildContactUnsubscribeUrl, buildContactPauseUrl } from "@/lib/email/unsubscribe";
import { getMilestoneCopy } from "@/lib/portal-copy";
import { greetingFirstName } from "@/lib/contacts/displayName";
import { applyChaseToTask } from "@/lib/services/reminders";
import { getChaseOverridesForBuild, consumeSkip } from "@/lib/services/chase-overrides";
import { toUKDateStr } from "@/lib/utils";
import { resolveAgencySenderForTransaction } from "@/lib/email/agency-sender";
import { resolveEmailTheme, type EmailTheme } from "@/lib/email/brand-theme";
import { renderStudioEmail } from "@/lib/email/studio-render";
import type { StudioTheme } from "@/lib/email/email-theme-studio";
import { resolveClientChaseContent } from "@/lib/agency-email/templates";
import { resolveProviderAvailability } from "@/lib/services/provider-availability";
import { txOffersTspProviders } from "@/lib/services/survey-providers";

// Guard for the multi-contact chase-inflation bug (2026-08-17).
//
// enqueueClientChaseDigest runs ONCE PER CONTACT. On a file with N seller or
// buyer contacts, a single morning chase round would otherwise call
// applyChaseToTask on the SAME ChaseTask N times — inflating chaseCount and
// compounding ReminderLog.nextDueDate (each apply stacks repeatEveryDays on
// the last). Fix: from the automated digest path, a task may be chased at most
// once per UK day. Returns true when the task was already chased today (UK),
// so the caller skips it. Manual paths (the Chased button, a logged comm) do
// NOT route through here and keep counting per action.
export function chaseAlreadyAppliedToday(
  lastChasedAt: Date | null,
  now: Date = new Date(),
): boolean {
  return lastChasedAt !== null && toUKDateStr(lastChasedAt) === toUKDateStr(now);
}

export type DigestMilestone = {
  code: string;
  // milestoneDefinitionId not required for assembly (we use code for client
  // copy lookup); reserved for B5's deep-link query param if we add it.
};

export type AssembleDigestInput = {
  transaction: { id: string; propertyAddress: string };
  contact: { id: string; name: string; portalToken: string };
  milestones: DigestMilestone[];
  // White-labelling: header label + sign-off come from the agency that
  // owns the file. Resolved by the caller via transaction.agency.name.
  agencyName: string;
  // Drives "your sale" vs "your purchase" in the body openers. A buyer
  // reading "things on your sale at X" hits a mental snag — they're
  // buying, not selling. Resolved by the caller via contact.roleType.
  recipientSide: "vendor" | "purchaser";
  // Optional agency personalisation (Tier-2 client_chase). subject (empty =
  // our rotating default), plus an intro/outro line that bracket the dynamic
  // body. Resolved by the caller; empty everywhere == unchanged default output.
  agencyCopy?: { subject: string; intro: string; outro: string };
  // Agency brand theme (colours). Optional; omitted = Sales Progressor coral.
  theme?: EmailTheme;
  // Full studio theme + identity — when present (agency/business customised) the
  // digest renders through the studio shell (themed header/body font/button/
  // footer) while keeping its tone body + the pause/unsubscribe compliance footer.
  studioTheme?: StudioTheme;
  identityName?: string;
  logoUrl?: string | null;
  tileColor?: string | null;
  // Critique #22: when the survey step (PM9) is being chased AND we have a
  // vetted surveyor covering the property's postcode, turn the plain "book your
  // survey" nudge into a pre-filled quote offer. Resolved by the caller (async
  // coverage check); omitted = no local provider, so the email is unchanged.
  // mortgage drives the "separate from your lender's valuation" line.
  surveyQuote?: { url: string; mortgage: boolean };
  // Non-TSP files have no quote network, so a chased survey (PM9) gets an
  // "arrange your survey / ask your agent for a recommendation" nudge pointing at
  // the portal instead of the quote offer. Caller sets this for purchasers on
  // files TSP doesn't progress. Mutually exclusive with surveyQuote.
  surveyReco?: boolean;
  // "Need help?" footer contact. Defaults to our support address; the chase path
  // passes the file's own reply-to so a white-labelled email to a business's clients
  // doesn't show TSP's support address (audit SP-polish).
  supportEmail?: string;
};

export type AssembledDigest = {
  subject: string;
  // Which warm subject variant was used (audit #12). Rides to SendGrid as the
  // template version (audit #17) so opens can be compared per variant.
  subjectVariant: string;
  text: string;
  html: string;
  unsubscribeUrl: string;
  respondUrl: string;
};

function portalBase(): string {
  return process.env.NEXTAUTH_URL ?? "https://portal.thesalesprogressor.co.uk";
}

function shortAddress(propertyAddress: string): string {
  return propertyAddress.split(",")[0]?.trim() || propertyAddress;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Token fill for the agency-editable chase slots (subject / intro / outro).
function interpChase(t: string, vars: { address: string; firstName: string; transactionWord: string }): string {
  return t.replace(/\{(\w+)\}/g, (_, k) => {
    switch (k) {
      case "address": return vars.address;
      case "firstName": return vars.firstName;
      case "transactionWord": return vars.transactionWord;
      default: return `{${k}}`;
    }
  });
}

// Classifier: returns the tone of a single milestone code based on
// portal-copy.who. "you" → DIY; "solicitor"|"lender" → NUDGE. "agent"
// shouldn't reach the digest (A6 allowlist filters bilateral codes) but
// defensively classify as NUDGE so we never claim a client owns an action
// the agent owns.
type ItemTone = "diy" | "nudge";
type NudgeParty = "solicitor" | "lender";

function classifyTone(code: string): { tone: ItemTone; party: NudgeParty | null } {
  const who = getMilestoneCopy(code).who;
  if (who === "you") return { tone: "diy", party: null };
  if (who === "lender") return { tone: "nudge", party: "lender" };
  // "solicitor" | "agent" | anything else → NUDGE-solicitor
  return { tone: "nudge", party: "solicitor" };
}

// Returns the "sitting with" phrase for NUDGE / MIXED digests. Examines
// only the NUDGE items in the digest — DIY items don't contribute.
function sittingWithPhrase(nudgeParties: NudgeParty[]): string {
  const hasSolicitor = nudgeParties.includes("solicitor");
  const hasLender = nudgeParties.includes("lender");
  if (hasSolicitor && hasLender) return "your solicitor or lender";
  if (hasLender) return "your lender";
  return "your solicitor";
}

function withWhomPhrase(nudgeParties: NudgeParty[]): string {
  const hasSolicitor = nudgeParties.includes("solicitor");
  const hasLender = nudgeParties.includes("lender");
  if (hasSolicitor && hasLender) return "with your solicitor or lender";
  if (hasLender) return "with your lender";
  return "with your solicitor";
}

function nudgeBlockHeading(nudgeParties: NudgeParty[]): string {
  const hasSolicitor = nudgeParties.includes("solicitor");
  const hasLender = nudgeParties.includes("lender");
  if (hasSolicitor && hasLender) {
    return "With your solicitor and lender (no action needed unless you want to chase):";
  }
  if (hasLender) return "With your lender (no action needed unless you want to chase):";
  return "With your solicitor (no action needed unless you want to chase):";
}

// Stable 0..n-1 bucket from a seed string. Deterministic (no Math.random) so
// a given recipient always lands in the same subject cohort — their chase
// emails read consistently, and the A/B split across the population is
// reproducible and measurable (audit #12 + #17).
function subjectVariantIndex(seed: string, n: number): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (Math.imul(h, 31) + seed.charCodeAt(i)) | 0;
  return Math.abs(h) % n;
}

export function assembleDigestPayload(input: AssembleDigestInput): AssembledDigest {
  const { transaction, contact, milestones, agencyName, recipientSide, supportEmail } = input;
  const theme = input.theme ?? resolveEmailTheme(null);
  const base = portalBase();
  // "your sale" for vendors, "your purchase" for buyers. Single source of
  // truth used by every body opener so the voice never drifts back to
  // sale-only.
  const transactionWord = recipientSide === "purchaser" ? "purchase" : "sale";

  // Deep-link with milestone codes as a query-param hint. B5's respond page
  // reads ClientChaseState authoritatively, not this param — the param is
  // for click-analytics only. (Copy-batch decision: single link, no per-item
  // anchors — anchor-jumping is inconsistent across mobile clients.)
  const codes = milestones.map((m) => m.code).join(",");
  // `src=chase` is a breadcrumb marking this as the chase-email entry point.
  // Attribution is stamped action-side (the respond page's confirm always
  // records source:"chase"); this keeps the intent visible in link analytics.
  const respondUrl = `${base}/portal/${contact.portalToken}/respond?items=${encodeURIComponent(codes)}&src=chase`;
  const unsubscribeUrl = buildContactUnsubscribeUrl(contact.id);
  const pauseUrl = buildContactPauseUrl(contact.id);

  const address = shortAddress(transaction.propertyAddress);
  const first = greetingFirstName(contact.name);
  const count = milestones.length;

  // Critique #22: survey-quote offer. Only when the caller supplied a link
  // (i.e. a surveyor covers this postcode) AND the survey step is in this
  // digest. "surveyOnly" = the survey is the sole due item, so the whole email
  // becomes the offer; otherwise it rides as an extra callout below the digest.
  const surveyOffer = input.surveyQuote && milestones.some((m) => m.code === "PM9") ? input.surveyQuote : null;
  const surveyOnly = !!surveyOffer && count === 1;

  // Non-TSP survey nudge (no quote network): when the chased survey is the only
  // due item, the email leads with "arrange your survey / ask your agent for a
  // recommendation", pointing at the portal. Mutually exclusive with surveyOffer.
  const surveyReco = !!input.surveyReco && milestones.some((m) => m.code === "PM9");
  const surveyRecoOnly = surveyReco && count === 1;
  const portalHomeUrl = `${base}/portal/${contact.portalToken}`;

  // ─── Classify each item; split into DIY / NUDGE groups ──────────────────
  // Prefer chaseLabel where the copy defines it — it's phrased for the
  // chase opener ("sitting with your solicitor: <chaseLabel>" or
  // "Yours to do: <chaseLabel>"). Falls back to the canonical label
  // when chaseLabel is unset (i.e. milestones whose label already reads
  // naturally as an imperative action — VM1, VM4, VM6, etc).
  const diy: { code: string; label: string }[] = [];
  const nudge: { code: string; label: string; party: NudgeParty }[] = [];
  for (const m of milestones) {
    const { tone, party } = classifyTone(m.code);
    const copy = getMilestoneCopy(m.code);
    const label = copy.chaseLabel ?? copy.label;
    if (tone === "diy") {
      diy.push({ code: m.code, label });
    } else {
      nudge.push({ code: m.code, label, party: party ?? "solicitor" });
    }
  }
  const nudgeParties = Array.from(new Set(nudge.map((n) => n.party))) as NudgeParty[];

  const overallTone: "diy" | "nudge" | "mixed" =
    diy.length > 0 && nudge.length > 0 ? "mixed" : diy.length > 0 ? "diy" : "nudge";

  // ─── Subject (warmer rotating variants — audit #12) ─────────────────────
  // Three human variants replace the old "N updates needed" (which read like
  // a bill). Assigned by a stable hash of the contact id, so each recipient
  // consistently sees one style while the population splits three ways. The
  // chosen variant id rides to SendGrid as the template version (audit #17),
  // so opens per variant become measurable. The count sits in the body.
  const subjectVariants: { id: string; build: () => string }[] = [
    { id: "quick",    build: () => `Quick update on ${address}` },
    { id: "personal", build: () => (first ? `${first}, an update on ${address}` : `An update on ${address}`) },
    { id: "soft",     build: () => `On your ${transactionWord} at ${address}` },
  ];
  const chaseVars = { address, firstName: first, transactionWord };
  // Agency subject override (empty = our rotating default). "custom" rides to
  // SendGrid as the template version so it's still distinguishable in analytics.
  let subject: string;
  let subjectVariant: string;
  if (input.agencyCopy && input.agencyCopy.subject.trim()) {
    subject = interpChase(input.agencyCopy.subject, chaseVars);
    subjectVariant = "custom";
  } else {
    const chosenVariant = subjectVariants[subjectVariantIndex(contact.id, subjectVariants.length)];
    subject = chosenVariant.build();
    subjectVariant = chosenVariant.id;
  }
  // Optional agency intro/outro that bracket the dynamic body (empty = none).
  const introText = input.agencyCopy && input.agencyCopy.intro.trim() ? interpChase(input.agencyCopy.intro, chaseVars) : "";
  const outroText = input.agencyCopy && input.agencyCopy.outro.trim() ? interpChase(input.agencyCopy.outro, chaseVars) : "";

  // ─── Text body ─────────────────────────────────────────────────────────
  // Singular/plural as fixed strings (no template fragments — robust). Built
  // WITHOUT the greeting so the agency intro/outro can bracket the tone body.
  const bulletLine = (label: string) => `  • ${label}`;

  let toneLines: string[];

  if (surveyOnly && surveyOffer) {
    // The survey is the only thing due — lead with the pre-filled quote offer.
    // Mortgage buyers get the extra "separate from your lender's valuation" line.
    const lenderLine = surveyOffer.mortgage
      ? " This is separate from the valuation carried out by your mortgage lender."
      : "";
    toneLines = [
      `Now is a good time to think about getting your survey booked.`,
      ``,
      `A survey gives you an independent view of the property's condition and can highlight anything you may want to look into before you move forward.${lenderLine}`,
      ``,
      `If you'd like a recommendation, you can request quotes from a small selection of trusted local surveyors using the button below. It takes around 30 seconds.`,
      ``,
      `Get a survey quote:`,
      surveyOffer.url,
      ``,
      `Already arranged your own surveyor? You can confirm that on your page instead:`,
      respondUrl,
    ];
  } else if (surveyRecoOnly) {
    // Non-TSP survey nudge — no quote network, so point them at the portal to ask
    // their agent for a recommendation or to confirm a survey they've booked.
    toneLines = [
      `Now's a good time to arrange your property survey.`,
      ``,
      `A survey gives you an independent assessment of the property's condition, helping you understand any potential issues before you commit to your purchase.`,
      ``,
      `If you haven't chosen a surveyor yet, you can request a recommendation from your estate agent directly through your portal.`,
      ``,
      `Already booked your survey? Simply confirm this in your portal so everyone knows it's underway.`,
      ``,
      portalHomeUrl,
    ];
  } else if (overallTone === "diy" && count === 1) {
    toneLines = [
      `Just a quick reminder that there's an outstanding item on your ${transactionWord} at ${address} that needs your attention:`,
      ``,
      bulletLine(diy[0].label),
      ``,
      `You can use the link below to confirm it's been completed, provide an expected date, or leave us a quick update. It only takes a minute.`,
      ``,
      respondUrl,
    ];
  } else if (overallTone === "diy") {
    toneLines = [
      `Just a quick reminder that there are ${count} outstanding items on your ${transactionWord} at ${address} that need your attention:`,
      ``,
      ...diy.map((d) => bulletLine(d.label)),
      ``,
      `You can use the link below to confirm what's been completed, provide an expected date, or leave us a quick update. It only takes a minute.`,
      ``,
      respondUrl,
    ];
  } else if (overallTone === "nudge") {
    const phrase = sittingWithPhrase(nudgeParties);
    const opener = count === 1
      ? `One thing is sitting with ${phrase} right now that we haven't seen confirmed yet:`
      : `${count} things are sitting with ${phrase} right now that we haven't seen confirmed yet:`;
    toneLines = [
      `A quick update on your ${transactionWord} at ${address}.`,
      ``,
      opener,
      ``,
      ...nudge.map((n) => bulletLine(n.label)),
      ``,
      `You don't need to do anything yourself. If it's been a while and you want to chase, a short email often helps.`,
      ``,
      `If you've heard back and we just don't know yet, open the page below and let us know. We'll mark it done on our side so you don't get reminded again.`,
      ``,
      respondUrl,
    ];
  } else {
    // mixed
    const phrase = withWhomPhrase(nudgeParties);
    toneLines = [
      `A few updates on your ${transactionWord} at ${address}. Some of these are yours to do; the rest are ${phrase} and we're just flagging that we haven't seen them confirmed yet.`,
      ``,
      `Yours to do:`,
      ...diy.map((d) => bulletLine(d.label)),
      ``,
      nudgeBlockHeading(nudgeParties),
      ...nudge.map((n) => bulletLine(n.label)),
      ``,
      `Open the page below to confirm the items that are done, set an expected date, or leave a note for anything that's running late.`,
      ``,
      respondUrl,
    ];
  }

  // Bundled case (survey is one of several due items): the offer rides below
  // the digest as its own short block rather than taking over the email.
  const surveyCalloutText = surveyOffer && !surveyOnly
    ? [
        ``,
        `Need a survey? If you'd like a recommendation, you can request quotes from a small selection of local surveyors who cover your area.`,
        `Get a survey quote: ${surveyOffer.url}`,
      ]
    : [];

  const bodyLines = [
    `Hi ${first},`,
    ``,
    ...(introText ? [introText, ``] : []),
    ...toneLines,
    ...surveyCalloutText,
    ...(outroText ? [``, outroText] : []),
  ];

  const text = [
    ...bodyLines,
    ``,
    `Thanks,`,
    agencyName,
    ``,
    `If you'd rather we stop sending these, unsubscribe here:`,
    unsubscribeUrl,
  ].join("\n");

  // ─── HTML body ─────────────────────────────────────────────────────────
  // Same logical structure as the text body. Bullets are rendered as <ul>.
  const liStyle = `margin:0 0 6px;color:#1a1d29;font-size:14px;line-height:1.5;`;
  const pStyle = `font-size:15px;color:#4a5162;line-height:1.6;margin:0 0 16px;`;
  const headingStyle = `font-size:15px;color:#1a1d29;font-weight:600;line-height:1.5;margin:0 0 8px;`;
  const renderList = (items: { label: string }[]) =>
    `<ul style="margin:0 0 20px;padding-left:20px;">\n` +
    items.map((i) => `        <li style="${liStyle}">${escapeHtml(i.label)}</li>`).join("\n") +
    `\n      </ul>`;

  // Tone body WITHOUT the greeting <p>, so the agency intro/outro can bracket it.
  let toneHtml: string;

  if (surveyOnly && surveyOffer) {
    const lenderLineHtml = surveyOffer.mortgage
      ? " This is separate from the valuation carried out by your mortgage lender."
      : "";
    toneHtml = `
          <p style="${pStyle}">Now is a good time to think about getting your survey booked on your purchase at <strong>${escapeHtml(address)}</strong>.</p>
          <p style="${pStyle}">A survey gives you an independent view of the property's condition and can highlight anything you may want to look into before you move forward.${lenderLineHtml}</p>
          <p style="${pStyle}">If you'd like a recommendation, you can request quotes from a small selection of trusted local surveyors using the button below. It takes around 30 seconds.</p>`;
  } else if (surveyRecoOnly) {
    toneHtml = `
          <p style="${pStyle}">Now's a good time to arrange your property survey.</p>
          <p style="${pStyle}">A survey gives you an independent assessment of the property's condition, helping you understand any potential issues before you commit to your purchase.</p>
          <p style="${pStyle}">If you haven't chosen a surveyor yet, you can request a recommendation from your estate agent directly through your portal.</p>
          <p style="${pStyle}">Already booked your survey? Simply confirm this in your portal so everyone knows it's underway.</p>`;
  } else if (overallTone === "diy" && count === 1) {
    toneHtml = `
          <p style="${pStyle}">Just a quick reminder that there's an outstanding item on your ${transactionWord} at <strong>${escapeHtml(address)}</strong> that needs your attention:</p>
          ${renderList(diy)}
          <p style="${pStyle}">You can use the link below to confirm it's been completed, provide an expected date, or leave us a quick update. It only takes a minute.</p>`;
  } else if (overallTone === "diy") {
    toneHtml = `
          <p style="${pStyle}">Just a quick reminder that there are ${count} outstanding items on your ${transactionWord} at <strong>${escapeHtml(address)}</strong> that need your attention:</p>
          ${renderList(diy)}
          <p style="${pStyle}">You can use the link below to confirm what's been completed, provide an expected date, or leave us a quick update. It only takes a minute.</p>`;
  } else if (overallTone === "nudge") {
    const phrase = escapeHtml(sittingWithPhrase(nudgeParties));
    const opener = count === 1
      ? `One thing is sitting with ${phrase} right now that we haven't seen confirmed yet:`
      : `${count} things are sitting with ${phrase} right now that we haven't seen confirmed yet:`;
    toneHtml = `
          <p style="${pStyle}">A quick update on your ${transactionWord} at <strong>${escapeHtml(address)}</strong>.</p>
          <p style="${pStyle}">${opener}</p>
          ${renderList(nudge)}
          <p style="${pStyle}">You don't need to do anything yourself. If it's been a while and you want to chase, a short email often helps.</p>
          <p style="${pStyle}">If you've heard back and we just don't know yet, open the page below and let us know. We'll mark it done on our side so you don't get reminded again.</p>`;
  } else {
    // mixed
    const phrase = escapeHtml(withWhomPhrase(nudgeParties));
    toneHtml = `
          <p style="${pStyle}">A few updates on your ${transactionWord} at <strong>${escapeHtml(address)}</strong>. Some of these are yours to do; the rest are ${phrase} and we're just flagging that we haven't seen them confirmed yet.</p>
          <p style="${headingStyle}">Yours to do:</p>
          ${renderList(diy)}
          <p style="${headingStyle}">${escapeHtml(nudgeBlockHeading(nudgeParties))}</p>
          ${renderList(nudge)}
          <p style="${pStyle}">Open the page below to confirm the items that are done, set an expected date, or leave a note for anything that's running late.</p>`;
  }

  const extraPara = (t: string) => `<p style="${pStyle}">${escapeHtml(t)}</p>`;

  // Bundled-case survey callout box (solid colours only — no alpha-hex, which
  // older Outlook drops). Omitted when the survey is the sole item (the whole
  // email is the offer) or when there's no local surveyor.
  const surveyCalloutHtml = surveyOffer && !surveyOnly
    ? `
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin:4px 0 20px;">
            <tr><td style="border:1px solid #e6e8ee;border-radius:10px;padding:16px 18px;background:#f7f8fa;">
              <p style="margin:0 0 6px;font-size:14px;font-weight:600;color:#1a1d29;">Need a survey?</p>
              <p style="margin:0 0 12px;font-size:13.5px;line-height:1.55;color:#4a5162;">If you'd like a recommendation, you can request quotes from a small selection of local surveyors who cover your area.</p>
              <a href="${surveyOffer.url}" style="display:inline-block;padding:9px 18px;border-radius:8px;background:${theme.buttonBg};color:${theme.buttonText};text-decoration:none;font-weight:500;font-size:14px;">Get a survey quote</a>
            </td></tr>
          </table>`
    : "";

  const htmlInner =
    `\n          <p style="${pStyle}">Hi ${escapeHtml(first)},</p>` +
    (introText ? `\n          ${extraPara(introText)}` : "") +
    toneHtml +
    surveyCalloutHtml +
    (outroText ? `\n          ${extraPara(outroText)}` : "");

  // Primary CTA: the survey offer takes the button when it's the only item;
  // otherwise "Confirm or update" (the respond page is where they act on the items).
  const ctaHref = surveyOnly && surveyOffer ? surveyOffer.url : surveyRecoOnly ? portalHomeUrl : respondUrl;
  const ctaLabel = surveyOnly && surveyOffer ? "Get a survey quote" : surveyRecoOnly ? "Open your portal" : "Confirm or update";
  const surveyOnlySecondaryHtml = surveyOnly
    ? `
          <p style="margin:16px 0 0;font-size:13px;line-height:1.5;color:#4a5162;">Already arranged your own surveyor? <a href="${respondUrl}" style="color:${theme.buttonBg};text-decoration:underline;">Confirm it on your page</a>.</p>`
    : "";

  // Customised agency/business → studio shell (themed header + body font + accent
  // button + footer) while the tone body, survey callout and the pause/unsubscribe
  // compliance links are carried through unchanged. Default keeps the legacy table.
  const supportMail = input.supportEmail ?? "support@thesalesprogressor.co.uk";
  const complianceFooter =
    `<a href="${pauseUrl}" style="color:inherit;text-decoration:underline">Pause reminders for a week</a> &middot; ` +
    `<a href="${unsubscribeUrl}" style="color:inherit;text-decoration:underline">Unsubscribe</a> &middot; ` +
    `<a href="mailto:${supportMail}" style="color:inherit;text-decoration:underline">${supportMail}</a>`;
  const html = (input.studioTheme && input.identityName) ? renderStudioEmail(input.studioTheme, {
    eyebrow: address,
    headline: `An update on your ${transactionWord}`,
    bodyHtml: htmlInner,
    cta: { label: ctaLabel, url: ctaHref },
    trailingHtml: surveyOnlySecondaryHtml || null,
    footerText: complianceFooter,
    preheaderText: `A couple of quick things need you to keep your ${transactionWord} moving.`,
  }, { identityName: input.identityName, logoUrl: input.logoUrl ?? null, tileColor: input.tileColor ?? null }) : `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f5f5f5;">${preheader(`A couple of quick things need you to keep your ${transactionWord} moving.`)}
  <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background:#f5f5f5;padding:40px 20px;">
    <tr><td align="center">
      <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="560" style="background:white;border-radius:12px;padding:40px;box-shadow:0 1px 3px rgba(0,0,0,0.05);">
        <tr><td>
          <p style="font-size:11px;font-weight:700;letter-spacing:.08em;color:${theme.buttonBg};text-transform:uppercase;margin:0 0 16px;">${escapeHtml(agencyName)}</p>${htmlInner}
          <table role="presentation" cellspacing="0" cellpadding="0" border="0">
            <tr><td style="border-radius:8px;background:${theme.buttonBg};">
              <a href="${ctaHref}" style="display:inline-block;padding:12px 24px;color:${theme.buttonText};text-decoration:none;font-weight:500;font-size:15px;">${ctaLabel}</a>
            </td></tr>
          </table>${surveyOnlySecondaryHtml}
        </td></tr>
      </table>
      <p style="margin:20px 0 0;font-size:11px;color:#c0c4d0;text-align:center;">
        <a href="${pauseUrl}" style="color:#c0c4d0;text-decoration:none;">Pause reminders for a week</a> &nbsp;&middot;&nbsp;
        <a href="${unsubscribeUrl}" style="color:#c0c4d0;text-decoration:none;">Unsubscribe</a> &nbsp;&middot;&nbsp;
        <a href="mailto:${supportEmail ?? "support@thesalesprogressor.co.uk"}" style="color:#c0c4d0;text-decoration:none;">${supportEmail ?? "support@thesalesprogressor.co.uk"}</a>
      </p>
    </td></tr>
  </table>
</body>
</html>`;

  return { subject, subjectVariant, text, html, unsubscribeUrl, respondUrl };
}

// ─── enqueueClientChaseDigest ───────────────────────────────────────────────
// Looks up the transaction + contact, builds the digest payload, enqueues
// via A5's enqueueEmail with recipientContactId set, then updates
// ClientChaseState for each milestone:
//   - chaseCount++
//   - lastChasedAt = now
//   - firstChasedAt set if null (the "silence clock starts here" anchor)
//
// sourceId pattern: ${transactionId}:${contactId}:${YYYY-MM-DD-UTC}
//   — one digest per (transaction, contact) per UTC day. The
//   OutboundEmailQueue unique partial-index on (emailType, sourceId,
//   recipientContactId) dedups repeat enqueues for the same day. A new
//   day means a new sourceId means a new enqueue is allowed.
//
// Returns null if the contact wasn't found (defensive — the cron would
// already have filtered, but a race between cron and contact deletion is
// possible). Otherwise returns the queued row's id.

export async function enqueueClientChaseDigest(input: {
  transactionId: string;
  contactId: string;
  milestoneCodes: string[];
}): Promise<{ enqueued: boolean; rowId: string | null }> {
  const { transactionId, contactId } = input;
  // Belt and braces (critique #299): never build a digest for a step clients
  // can't be chased about (completion, readiness, exchange...). The cron
  // filters via isClientChaseable before calling here, but this is the last
  // gate before a real email exists — enforce it regardless of caller.
  const milestoneCodes = input.milestoneCodes.filter(isClientChaseable);
  if (milestoneCodes.length === 0) {
    return { enqueued: false, rowId: null };
  }

  // Pull everything in one round-trip-ish — the assembler is pure so we
  // hand it resolved data. Agency name is pulled in for white-labelled
  // header + sign-off (replaces "Sales Progressor" branding).
  const [transaction, contact] = await Promise.all([
    prisma.propertyTransaction.findUnique({
      where: { id: transactionId },
      select: {
        id: true,
        propertyAddress: true,
        agencyId: true,
        progressionBusinessId: true,
        agency: { select: { name: true } },
        // Phase 1 commit 4c: needed by the ClientChaseState upsert
        // below so purchaser-contact rows get round-stamped.
        activeBuyerRoundId: true,
        // Critique #22: mortgage buyers get the extra "separate from your
        // lender's valuation" line in the survey-quote offer copy.
        purchaseType: true,
      },
    }),
    prisma.contact.findUnique({
      where: { id: contactId },
      select: { id: true, name: true, portalToken: true, email: true, unsubscribedAt: true, roleType: true },
    }),
  ]);

  if (!transaction || !contact) return { enqueued: false, rowId: null };
  // Sanity: contact must have email + portalToken at THIS layer. The cron
  // is supposed to gate on these via the fail-soft helper (no_email,
  // no_portalToken kinds) before calling here, but defence-in-depth.
  if (!contact.email || !contact.portalToken) return { enqueued: false, rowId: null };
  // Don't enqueue to opted-out contacts. Drain would skip them anyway, but
  // shortest-path: don't even queue.
  if (contact.unsubscribedAt) return { enqueued: false, rowId: null };

  // Agent overrides (chase-consolidation D2): the agent may have edited or
  // skipped the upcoming chase from the timeline. Dropped-skip codes advance
  // the chase clock (lastChasedAt) WITHOUT counting — the step legitimately
  // stays in the work queue (the auto-nudge was skipped, the step is still
  // outstanding). A subject/body edit rewrites the digest below.
  const overrides = await getChaseOverridesForBuild(transactionId);
  const targetKey = `contact:${contactId}`;
  const stampRoundId = contact.roleType === "purchaser" ? transaction.activeBuyerRoundId : null;
  let editSubject: string | null = null;
  let editBody: string | null = null;
  const sendCodes: string[] = [];
  for (const code of milestoneCodes) {
    const ov = overrides.get(`${targetKey}|${code}`);
    if (ov?.skipNext) {
      await skipClientChase(transactionId, contactId, code, stampRoundId);
      await consumeSkip(transactionId, targetKey, code);
      continue; // drop this step from the digest
    }
    if (ov?.subjectOverride) editSubject = ov.subjectOverride;
    if (ov?.bodyOverride) editBody = ov.bodyOverride;
    sendCodes.push(code);
  }
  if (sendCodes.length === 0) return { enqueued: false, rowId: null };

  // Cross-window dedup (Tier 4): the sourceId below is keyed by the ENQUEUE day, so
  // a chase enqueued one day but deferred (e.g. over a weekend) and a fresh enqueue
  // on its delivery day get different sourceIds — two rows, two emails. If an unsent
  // (and not permanently errored) CLIENT_CHASE row for this contact is still pending
  // from a recent enqueue, skip: it already covers this chase and will send once.
  // Bounded to the last few days so an ancient stuck row can't suppress forever.
  const fourDaysAgo = new Date(Date.now() - 4 * 24 * 60 * 60 * 1000);
  const pendingPrior = await prisma.outboundEmailQueue.findFirst({
    where: {
      emailType: "CLIENT_CHASE",
      recipientContactId: contact.id,
      sentAt: null,
      errorAt: null,
      scheduledFor: { gte: fourDaysAgo },
    },
    select: { id: true },
  });
  if (pendingPrior) return { enqueued: false, rowId: null };

  // Chase personalisation (subject override + optional intro/outro) — the
  // business's own version on an outsourced file, else the agency's, else default.
  const agencyCopy = await resolveClientChaseContent(transaction.agencyId, transaction.progressionBusinessId);

  // Agency authenticated sender for this file (Reply-To matching, SP fallback).
  // Resolved here (before the payload) because it also carries the brand theme.
  const sender = await resolveAgencySenderForTransaction(transaction.id, { persona: "personal" });
  const theme = sender.theme ?? resolveEmailTheme(null);

  // Critique #22: if the survey step (PM9) is being chased to a buyer and a
  // vetted surveyor covers this property's postcode, turn the plain nudge into a
  // pre-filled quote offer. No coverage → undefined → the email is unchanged.
  let surveyQuote: { url: string; mortgage: boolean } | undefined;
  // A chased survey (PM9) to a buyer: TSP-progressed files get the vetted-surveyor
  // quote offer (if a local surveyor covers the postcode); everyone else gets the
  // "arrange your survey / ask your agent" nudge pointing at the portal.
  const purchaserSurvey = sendCodes.includes("PM9") && contact.roleType === "purchaser";
  const offersTsp = purchaserSurvey ? await txOffersTspProviders(transaction.id) : false;
  if (purchaserSurvey && offersTsp) {
    const avail = await resolveProviderAvailability(transaction.propertyAddress).catch(() => null);
    if (avail?.hasLocalCovered) {
      surveyQuote = {
        url: `${portalBase()}/quote/${contact.portalToken}`,
        mortgage: transaction.purchaseType === "mortgage",
      };
    }
  }
  const surveyReco = purchaserSurvey && !offersTsp;

  const payload = assembleDigestPayload({
    transaction: { id: transaction.id, propertyAddress: transaction.propertyAddress },
    contact: { id: contact.id, name: contact.name, portalToken: contact.portalToken },
    milestones: sendCodes.map((code) => ({ code })),
    agencyName: transaction.agency?.name ?? "Your agent",
    surveyQuote,
    surveyReco,
    // Drives sale/purchase word in the body openers. Defaults to vendor
    // defensively — should never apply since the cron filters contacts
    // to vendor/purchaser only before reaching this path.
    recipientSide: contact.roleType === "purchaser" ? "purchaser" : "vendor",
    agencyCopy,
    theme,
    studioTheme: sender.studioTheme,
    identityName: sender.brandName ?? transaction.agency?.name ?? undefined,
    logoUrl: sender.logoUrl,
    tileColor: sender.tileColor,
    // White-label the footer "need help" contact to the file's own reply-to; falls
    // back to our support address when the file has no reply-to (audit SP-polish).
    // visibleEmail (outsourced ladder) keeps capture aliases and login emails
    // out of the printed footer; legacy senders keep the replyTo behaviour.
    supportEmail: sender.visibleEmail ?? (sender.canReply ? sender.replyTo : undefined),
  });

  // Apply an agent edit (D2): swap subject/body and rebuild the branded chase
  // HTML so what the agent saved in the timeline is what actually sends.
  if (editSubject) payload.subject = editSubject;
  if (editBody) {
    payload.text = editBody;
    payload.html = renderEditedChaseEmailHtml({
      agencyName: transaction.agency?.name ?? "Your agent",
      subject: payload.subject,
      text: editBody,
      respondUrl: payload.respondUrl,
      pauseUrl: buildContactPauseUrl(contact.id),
      unsubscribeUrl: payload.unsubscribeUrl,
      theme,
      // visibleEmail (outsourced ladder) keeps capture aliases and login emails
    // out of the printed footer; legacy senders keep the replyTo behaviour.
    supportEmail: sender.visibleEmail ?? (sender.canReply ? sender.replyTo : undefined),
      studioTheme: sender.studioTheme,
      identityName: sender.brandName ?? transaction.agency?.name ?? undefined,
      logoUrl: sender.logoUrl,
      tileColor: sender.tileColor,
    });
  }

  const today = new Date();
  const yyyymmdd = today.toISOString().slice(0, 10); // YYYY-MM-DD
  const sourceId = `${transactionId}:${contactId}:${yyyymmdd}`;

  // Enqueue. A5's enqueueEmail handles the dedup (P2002 swallowed). If a
  // digest already exists for this (transaction, contact, day) the second
  // call no-ops silently.
  await enqueueEmail({
    emailType: "CLIENT_CHASE",
    sourceId,
    recipientEmail: contact.email,
    recipientContactId: contact.id,
    payload: {
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
      // Send from the agency's authenticated address (Reply-To matching); the
      // outbound drain reads payload.from / payload.replyTo.
      from: sender.from,
      replyTo: sender.replyTo,
      // Rides to SendGrid via the drain as the template version (audit #17),
      // so opens can be compared across the warm subject variants (audit #12).
      templateVersion: payload.subjectVariant,
      // Shell ingredients for the review/edit path (2026-08-19). Editing
      // a chase used to update only payload.text; the stale original html
      // shipped, so the edit never reached the recipient. With these
      // stored, updateEmailPayload can rebuild the branded chase shell
      // around the edited body (renderEditedChaseEmailHtml).
      agencyName: transaction.agency?.name ?? "Your agent",
      respondUrl: payload.respondUrl,
      unsubscribeUrl: payload.unsubscribeUrl,
      pauseUrl: buildContactPauseUrl(contact.id),
      // Studio theme ingredients so an EDITED chase (automation.ts rebuild path)
      // can re-render through the studio shell, not just the legacy table.
      studioTheme: sender.studioTheme ?? undefined,
      identityName: sender.brandName ?? transaction.agency?.name ?? undefined,
      studioLogoUrl: sender.logoUrl ?? undefined,
      studioTileColor: sender.tileColor ?? undefined,
      // Which milestone(s) this digest chases — carried so the send-time
      // bookkeeping (commitClientChaseSend, run by the drain) knows which
      // ClientChaseState rows + chase tasks to advance. Skipped codes are
      // already dropped, so this is the codes that actually send. See D1/D2 in
      // docs/active/chase-consolidation/00-spec.md.
      milestoneCodes: sendCodes,
    },
  });

  // Look up the queue row we just created (or that already existed via
  // dedup). The unique constraint guarantees at most one.
  const row = await prisma.outboundEmailQueue.findFirst({
    where: {
      emailType: "CLIENT_CHASE",
      sourceId,
      recipientContactId: contact.id,
    },
    select: { id: true },
  });
  if (!row) return { enqueued: false, rowId: null };

  // Command Centre event log. The (transaction, contact, day) row is dedup-
  // unique at the queue level via P2002, but if the cron re-invokes this
  // function for the same tuple later in the day the recordEvent call below
  // could fire again citing the same entityId. Downstream consumers should
  // dedupe by (type, entityId, DATE(createdAt)) when exact-once counting is
  // needed. We're not adding a guard query here per the additive-only rule.
  await recordEvent({
    type: "chase_message_generated",
    entityType: "OutboundEmailQueue",
    entityId: row.id,
    metadata: {
      transactionId,
      contactId,
      milestoneCodes,
      recipientSide: contact.roleType === "purchaser" ? "purchaser" : "vendor",
    },
  });

  // NOTE (D1, 2026-09-02): the chase bookkeeping — bumping ClientChaseState
  // (chaseCount / lastChasedAt) and advancing the chase task + ReminderLog
  // nextDueDate — has MOVED to send-time (commitClientChaseSend, called by the
  // outbound drain when the email actually leaves). A chase that is edited/
  // skipped before it sends is therefore never counted and never advances the
  // clock. Enqueue only stages the email. See docs/active/chase-consolidation.
  return { enqueued: true, rowId: row.id };
}

// ─── skipClientChase ────────────────────────────────────────────────────────
// Skip-semantics A (D2): the agent skipped this milestone's next chase from the
// timeline. Advance the chase clock (lastChasedAt) so the auto-chase resumes one
// repeat-interval later, WITHOUT counting it (chaseCount untouched) and WITHOUT
// sending. The step deliberately stays in the work queue — only the auto-nudge
// was skipped; the step itself is still outstanding.
async function skipClientChase(
  transactionId: string,
  contactId: string,
  milestoneCode: string,
  stampRoundId: string | null,
): Promise<void> {
  const now = new Date();
  await prisma.clientChaseState.upsert({
    where: { transactionId_contactId_milestoneCode: { transactionId, contactId, milestoneCode } },
    create: {
      transactionId, contactId, milestoneCode,
      chaseCount: 0, lastChasedAt: now, status: "active", buyerRoundId: stampRoundId,
    },
    update: { lastChasedAt: now }, // clock only — no chaseCount bump
  });
}

// ─── commitClientChaseSend ──────────────────────────────────────────────────
// The send-time half of a client chase (D1). Called by the outbound drain the
// moment a CLIENT_CHASE row is actually sent — NOT at enqueue — so a skipped or
// errored send never counts as a chase or advances the cadence.
//
// Bumps ClientChaseState per chased milestone (chaseCount + lastChasedAt;
// firstChasedAt on create), then advances the matching pending chase tasks via
// applyChaseToTask (which also pushes ReminderLog.nextDueDate forward by the
// repeat interval so the file drops out of "due" once the email has gone).
export async function commitClientChaseSend(args: {
  transactionId: string;
  contactId: string;
  recipientRole: string;        // contact.roleType
  contactRoundId: string | null; // the contact's own buyerRoundId
  milestoneCodes: string[];
  transaction?: import("@prisma/client").Prisma.TransactionClient;
  activeBuyerRoundId?: string | null;
}): Promise<void> {
  const { transactionId, contactId, recipientRole, contactRoundId, milestoneCodes } = args;
  if (milestoneCodes.length === 0) return;
  const db = args.transaction ?? prisma;

  // Purchaser rows stamp the contact's active round; vendor/solicitor stay
  // file-level (matches the OutboundMessage mirror stamp in the drain).
  const stampRoundId = recipientRole === "purchaser" ? contactRoundId : null;

  const now = new Date();
  for (const code of milestoneCodes) {
    await db.clientChaseState.upsert({
      where: {
        transactionId_contactId_milestoneCode: { transactionId, contactId, milestoneCode: code },
      },
      create: {
        transactionId, contactId, milestoneCode: code,
        chaseCount: 1, firstChasedAt: now, lastChasedAt: now, status: "active",
        buyerRoundId: stampRoundId,
      },
      update: {
        chaseCount: { increment: 1 },
        lastChasedAt: now,
        // firstChasedAt set only on create — never overwrite
      },
    });
  }

  // Advance the matching pending chase tasks (bumps chaseCount, pushes
  // ReminderLog.nextDueDate forward). One apply per task per UK day so a
  // multi-contact file's two sends don't double-advance the shared task.
  const pendingTasks = await db.chaseTask.findMany({
    where: {
      transactionId,
      status: "pending",
      reminderLog: {
        reminderRule: { targetMilestoneCode: { in: milestoneCodes } },
        ...(args.activeBuyerRoundId !== undefined ? {
          status: "active" as const, OR: [{ buyerRoundId: null }, { buyerRoundId: args.activeBuyerRoundId }],
        } : {}),
      },
    },
    select: { id: true, lastChasedAt: true },
  });
  for (const task of pendingTasks) {
    if (chaseAlreadyAppliedToday(task.lastChasedAt, now)) continue;
    // origin:"auto" — bumps total chaseCount + advances next-due, but NOT
    // manualChaseCount, so an autopilot send never arms escalation on its own.
    await applyChaseToTask(task.id, { origin: "auto", transaction: args.transaction });
  }
}

// ─── renderEditedChaseEmailHtml ─────────────────────────────────────────────
// Rebuilds the branded chase shell around an agent-edited plain-text body,
// so "what you saved is what sends" holds for chase edits the same way it
// does for milestone-confirmation edits (renderEditedEmailHtml in
// milestone-digest.ts). Called by updateEmailPayload when a CLIENT_CHASE
// row is edited and the payload carries the shell ingredients (rows
// enqueued from 2026-08-19 onward).
//
// Lines containing the respond / pause / unsubscribe URLs are dropped from
// the rendered body: the CTA button and footer links carry them, and
// rendering both reads twice. Blank lines split paragraphs; single
// newlines become <br />.
export function renderEditedChaseEmailHtml(args: {
  agencyName: string;
  subject: string;
  text: string;
  respondUrl: string;
  pauseUrl: string;
  unsubscribeUrl: string;
  theme?: EmailTheme;
  supportEmail?: string;
  studioTheme?: StudioTheme;
  identityName?: string;
  logoUrl?: string | null;
  tileColor?: string | null;
}): string {
  const { agencyName, subject, text, respondUrl, pauseUrl, unsubscribeUrl, supportEmail, studioTheme, identityName, logoUrl, tileColor } = args;
  const theme = args.theme ?? resolveEmailTheme(null);
  const isLinkLine = (line: string) =>
    (respondUrl && line.includes(respondUrl)) ||
    (pauseUrl && line.includes(pauseUrl)) ||
    (unsubscribeUrl && line.includes(unsubscribeUrl));
  const pStyle = "margin:0 0 16px;font-size:15px;line-height:1.6;color:#374151;";
  const paragraphs = text
    .split(/\r?\n\r?\n/)
    .map((block) =>
      block
        .split(/\r?\n/)
        .filter((line) => !isLinkLine(line))
        .map(escapeHtml)
        .join("<br />"),
    )
    .filter((block) => block.trim().length > 0)
    .map((block) => `<p style="${pStyle}">${block}</p>`)
    .join("\n          ");

  // Customised agency/business → studio shell, keeping the compliance footer.
  if (studioTheme && identityName) {
    const supportMail = supportEmail ?? "support@thesalesprogressor.co.uk";
    const complianceFooter =
      `<a href="${pauseUrl}" style="color:inherit;text-decoration:underline">Pause reminders for a week</a> &middot; ` +
      `<a href="${unsubscribeUrl}" style="color:inherit;text-decoration:underline">Unsubscribe</a> &middot; ` +
      `<a href="mailto:${supportMail}" style="color:inherit;text-decoration:underline">${supportMail}</a>`;
    return renderStudioEmail(studioTheme, {
      headline: subject,
      bodyHtml: paragraphs,
      cta: { label: "Confirm or update", url: respondUrl },
      footerText: complianceFooter,
      preheaderText: subject,
    }, { identityName, logoUrl: logoUrl ?? null, tileColor: tileColor ?? null });
  }

  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f5f5f5;">${preheader(subject)}
  <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background:#f5f5f5;padding:40px 20px;">
    <tr><td align="center">
      <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="560" style="background:white;border-radius:12px;padding:40px;box-shadow:0 1px 3px rgba(0,0,0,0.05);">
        <tr><td>
          <p style="font-size:11px;font-weight:700;letter-spacing:.08em;color:${theme.buttonBg};text-transform:uppercase;margin:0 0 16px;">${escapeHtml(agencyName)}</p>
          ${paragraphs}
          <table role="presentation" cellspacing="0" cellpadding="0" border="0">
            <tr><td style="border-radius:8px;background:${theme.buttonBg};">
              <a href="${respondUrl}" style="display:inline-block;padding:12px 24px;color:${theme.buttonText};text-decoration:none;font-weight:500;font-size:15px;">Confirm or update</a>
            </td></tr>
          </table>
        </td></tr>
      </table>
      <p style="margin:20px 0 0;font-size:11px;color:#c0c4d0;text-align:center;">
        <a href="${pauseUrl}" style="color:#c0c4d0;text-decoration:none;">Pause reminders for a week</a> &nbsp;&middot;&nbsp;
        <a href="${unsubscribeUrl}" style="color:#c0c4d0;text-decoration:none;">Unsubscribe</a> &nbsp;&middot;&nbsp;
        <a href="mailto:${supportEmail ?? "support@thesalesprogressor.co.uk"}" style="color:#c0c4d0;text-decoration:none;">${supportEmail ?? "support@thesalesprogressor.co.uk"}</a>
      </p>
    </td></tr>
  </table>
</body>
</html>`;
}
