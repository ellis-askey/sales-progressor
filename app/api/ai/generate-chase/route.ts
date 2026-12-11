// app/api/ai/generate-chase/route.ts

import { NextRequest, NextResponse, after } from "next/server";
import { aiEnabled } from "@/lib/ai/enabled";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { applyAgencySolicitorOverrides } from "@/lib/services/solicitor-cc";
import { isActiveRoundContact } from "@/lib/contacts/round-scope";
import { checkAiLimit, rateLimitJson } from "@/lib/ratelimit";
import { getMilestoneContext } from "@/lib/chase/milestone-glossary";
import { getVoiceProfile, maybeRefreshVoiceProfile } from "@/lib/chase/voice-profile";
import { getAccessScope, canReadTransaction } from "@/lib/security/access-scope";
import { greetingName } from "@/lib/utils";
import { deriveChaseAsk, partyLabel } from "@/lib/chase/derive-chase-ask";
import type { Party } from "@/lib/chase/action-holders";
import { timeGreeting } from "@/lib/emails/greeting";
import { TONE_KEY_MAP, CHANNEL_GUIDANCE, TONE_GUIDANCE, RECIPIENT_GUIDANCE } from "@/lib/chase/guidance";
import { exchangeTalkAllowed } from "@/lib/chase/exchange-stage";

function getRecipientContext(
  side: string,
  contacts: Array<{ id: string; name: string; roleType: string; email?: string | null; phone?: string | null }>
) {
  const clientRoles = side === "vendor" ? ["vendor"] : ["purchaser", "broker"];
  const client = contacts.find((c) => clientRoles.includes(c.roleType)) ?? null;
  const solicitor = contacts.find((c) => c.roleType === "solicitor") ?? null;
  return { client, solicitor };
}

function resolveRecipientRole(roleType: string, side: string): string {
  if (roleType === "solicitor") return side === "vendor" ? "vendor's solicitor" : "purchaser's solicitor";
  if (roleType === "broker") return "mortgage broker";
  return roleType;
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }
  // AI master switch (#291): this route calls the Anthropic REST API directly
  // (bypassing the proxied client), so it needs its own guard.
  if (!(await aiEnabled())) return NextResponse.json({ error: "AI is turned off" }, { status: 503 });
  const scope = getAccessScope(session);

  const rateLimit = await checkAiLimit(session.user.id).catch(() => ({ success: true, reset: 0, remaining: 30 }));
  if (!rateLimit.success) {
    return NextResponse.json(rateLimitJson(rateLimit), { status: 429 });
  }

  const body = await req.json();
  const { chaseTaskId, chaseTaskIds, channel, tone, includeCc = false, recipientId, recipientRole } = body as {
    chaseTaskId?: string;
    chaseTaskIds?: string[];
    channel: "email" | "whatsapp";
    tone: string;
    // Opt-in CC (default off): CC the solicitor on a client send, or the client on
    // a solicitor send. Which one is derived server-side from the recipient.
    includeCc?: boolean;
    // Recipient chosen in the drawer's "To" selector. recipientRole==="solicitor"
    // means write TO the side's solicitor; otherwise recipientId is a Contact id.
    // Both omitted (chase-all) -> fall back to milestone-side inference.
    recipientId?: string;
    recipientRole?: string;
  };

  const isMulti = Array.isArray(chaseTaskIds) && chaseTaskIds.length > 0;
  const primaryTaskId = isMulti ? chaseTaskIds[0] : chaseTaskId;

  if (!primaryTaskId || !channel || !tone) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  const primaryTask = await prisma.chaseTask.findUnique({
    where: { id: primaryTaskId },
    include: {
      transaction: {
        include: {
          contacts: true,
          progressionBusiness: { select: { isTsp: true } },
          // Real solicitors for CC / solicitor-recipient generation (they aren't
          // Contact rows). Side = which FK column they sit in.
          vendorSolicitorContact: { select: { id: true, name: true, phone: true, email: true, secondaryEmail: true } },
          purchaserSolicitorContact: { select: { id: true, name: true, phone: true, email: true, secondaryEmail: true } },
          vendorSolicitorFirm: { select: { name: true } },
          purchaserSolicitorFirm: { select: { name: true } },
          agency: { select: { name: true } },
          communications: {
            where: { type: "outbound" },
            orderBy: { createdAt: "desc" },
            take: 3,
          },
        },
      },
      reminderLog: {
        include: {
          reminderRule: {
            include: { anchorMilestone: true },
          },
        },
      },
      assignedTo: true,
    },
  });

  if (!primaryTask) {
    return NextResponse.json({ error: "Chase task not found" }, { status: 404 });
  }

  if (!canReadTransaction(scope, primaryTask.transaction)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  await applyAgencySolicitorOverrides(primaryTask.transaction);

  const extraTasks =
    isMulti && chaseTaskIds.length > 1
      ? await prisma.chaseTask.findMany({
          where: { id: { in: chaseTaskIds.slice(1) } },
          include: {
            transaction: {
              include: {
                contacts: true,
                progressionBusiness: { select: { isTsp: true } },
                agency: { select: { name: true } },
                communications: {
                  where: { type: "outbound" },
                  orderBy: { createdAt: "desc" },
                  take: 3,
                },
              },
            },
            reminderLog: {
              include: {
                reminderRule: {
                  include: { anchorMilestone: true },
                },
              },
            },
            assignedTo: true,
          },
        })
      : [];

  for (const t of extraTasks) {
    if (!canReadTransaction(scope, t.transaction)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  const allTasks = [primaryTask, ...extraTasks];
  const tx = primaryTask.transaction;

  // The milestone being CHASED is the rule's targetMilestoneCode. The rule's
  // anchorMilestone is only the TIMING anchor: e.g. the VM7 draft-contract-pack
  // chase is anchored on VM6 (forms returned), so reading anchorMilestone as the
  // subject made every VM7 chase talk about the forms. Resolve the TARGET
  // milestone's definition here and use it as the subject everywhere below.
  const targetCodes = Array.from(
    new Set(
      allTasks
        .map((t) => t.reminderLog.reminderRule.targetMilestoneCode)
        .filter((c): c is string => !!c),
    ),
  );
  const targetDefs = targetCodes.length
    ? await prisma.milestoneDefinition.findMany({
        where: { code: { in: targetCodes } },
        select: { code: true, name: true, side: true, blocksExchange: true },
      })
    : [];
  const targetDefByCode = new Map(targetDefs.map((d) => [d.code, d]));

  // Exchange-readiness (critique #24): exchange can only happen once BOTH sides
  // have separately confirmed they are ready (VM18 seller gate + PM25 buyer
  // gate). Until both are complete, chase copy must never imply we are "ready to
  // exchange" or "in a position to exchange" - only that we're working toward it.
  const exchangeGates = await prisma.milestoneCompletion.findMany({
    where: { transactionId: tx.id, milestoneDefinition: { code: { in: ["VM18", "PM25"] } } },
    select: { state: true, milestoneDefinition: { select: { code: true } } },
  });
  const gateComplete = (code: string) =>
    exchangeGates.some((g) => g.milestoneDefinition?.code === code && g.state === "complete");
  const bothReadyToExchange = gateComplete("VM18") && gateComplete("PM25");

  type MsIdentity = { code: string; name: string; side: string; blocksExchange: boolean };
  // The milestone a chase task is actually about. Prefer the rule's target;
  // fall back to the anchor only for legacy rules with no targetMilestoneCode.
  const targetMsFor = (t: (typeof allTasks)[number]): MsIdentity | null => {
    const rule = t.reminderLog.reminderRule;
    if (rule.targetMilestoneCode) {
      const d = targetDefByCode.get(rule.targetMilestoneCode);
      if (d) return d;
    }
    const a = rule.anchorMilestone;
    return a ? { code: a.code, name: a.name, side: a.side, blocksExchange: a.blocksExchange } : null;
  };

  // PII minimisation — send a shortened property reference (street line only)
  // instead of the full address with postcode. The AI doesn't reproduce the
  // postcode in chase messages; the street line is enough to anchor the
  // reference. Drops town + postcode when a UK postcode is detected; falls
  // back to dropping just the last comma-separated segment otherwise.
  const shortenAddress = (full: string): string => {
    const parts = full.split(",").map((s) => s.trim()).filter(Boolean);
    if (parts.length <= 1) return full;
    const POSTCODE_RE = /^[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}$/i;
    const hasPostcode = POSTCODE_RE.test(parts[parts.length - 1]);
    if (hasPostcode && parts.length >= 3) return parts.slice(0, -2).join(", ");
    return parts.slice(0, -1).join(", ");
  };

  // Sender and firm
  const senderFirstName = session.user.name ? greetingName(session.user.name) : "Your progressor";
  const firmName = tx.agency?.name ?? "our agency";

  // Recipient side and chase count
  const recipientSide = targetMsFor(allTasks[0])?.side ?? "vendor";
  const maxChaseCount = isMulti
    ? Math.max(...allTasks.map((t) => t.chaseCount))
    : primaryTask.chaseCount;

  // Chase-all fallback picks a side client off the file — scope to the active
  // round so it never greets/addresses an archived previous buyer.
  const scopedContacts = tx.contacts.filter((c) => isActiveRoundContact(c, tx.activeBuyerRoundId));
  const { client } = getRecipientContext(recipientSide, scopedContacts);
  // Real solicitor for the milestone side comes from the FK columns, not from
  // contacts (solicitors aren't Contact rows).
  const sideSolicitor =
    recipientSide === "vendor" ? tx.vendorSolicitorContact : tx.purchaserSolicitorContact;

  // Resolve who this is written TO. The drawer's "To" selector supplies the
  // recipient; when absent (chase-all) we fall back to the milestone-side client,
  // then the side solicitor. resolvedRecipientSide starts at the milestone side
  // and is overridden to the SELECTED solicitor's true side, so the role label and
  // CC wording never disagree with who the agent actually picked.
  let resolvedRecipientSide: "vendor" | "purchaser" = recipientSide === "purchaser" ? "purchaser" : "vendor";
  let primaryRecipient: { name: string; roleType: string } | null = client
    ? { name: client.name, roleType: client.roleType }
    : null;
  let primaryRecipientId: string | null = client?.id ?? null;
  let recipientIsSolicitor = false;
  if (recipientRole === "solicitor") {
    // Trust the exact solicitor the agent picked: match the id across BOTH FK
    // columns so we get the right person AND the right side, regardless of the
    // milestone-side inference (which can disagree with the chosen solicitor).
    let chosen: { name: string } | null = null;
    if (tx.vendorSolicitorContact && tx.vendorSolicitorContact.id === recipientId) {
      chosen = tx.vendorSolicitorContact;
      resolvedRecipientSide = "vendor";
    } else if (tx.purchaserSolicitorContact && tx.purchaserSolicitorContact.id === recipientId) {
      chosen = tx.purchaserSolicitorContact;
      resolvedRecipientSide = "purchaser";
    } else {
      chosen = sideSolicitor; // fallback: milestone-side solicitor
    }
    primaryRecipient = chosen ? { name: chosen.name, roleType: "solicitor" } : null;
    primaryRecipientId = null;
    recipientIsSolicitor = true;
  } else if (recipientId) {
    const picked = tx.contacts.find((c) => c.id === recipientId);
    if (picked) {
      primaryRecipient = { name: picked.name, roleType: picked.roleType };
      primaryRecipientId = picked.id;
    }
  }
  if (!primaryRecipient && sideSolicitor) {
    primaryRecipient = { name: sideSolicitor.name, roleType: "solicitor" };
    recipientIsSolicitor = true;
  }

  // CC is symmetric and opt-in (includeCc). Solicitor recipient -> CC the client
  // on the resolved side; client recipient -> CC that side's solicitor.
  const resolvedSideSolicitor =
    resolvedRecipientSide === "vendor" ? tx.vendorSolicitorContact : tx.purchaserSolicitorContact;
  const { client: resolvedClient } = getRecipientContext(resolvedRecipientSide, tx.contacts);
  const ccExists = recipientIsSolicitor ? resolvedClient !== null : resolvedSideSolicitor !== null;
  const showCc = channel === "email" && includeCc && ccExists;

  const recipientFirstName = greetingName(primaryRecipient?.name ?? "");
  const recipientRoleLabel = primaryRecipient
    ? resolveRecipientRole(primaryRecipient.roleType, resolvedRecipientSide)
    : resolvedRecipientSide;

  // Deterministic ask derivation. The APP decides what we're chasing and of whom;
  // the AI only writes it up. See lib/chase/derive-chase-ask.ts and
  // docs/active/chase-action-derivation/00-design.md.
  const recipientParty: Party = recipientIsSolicitor
    ? resolvedRecipientSide === "vendor"
      ? "seller_solicitor"
      : "buyer_solicitor"
    : primaryRecipient?.roleType === "purchaser"
      ? "buyer"
      : primaryRecipient?.roleType === "broker"
        ? "broker"
        : "seller";

  const asks = allTasks.map((t) => {
    const ms = targetMsFor(t);
    const code = ms?.code ?? "";
    const name = ms?.name ?? t.reminderLog.reminderRule.name;
    return { code, name, ...deriveChaseAsk({ milestoneCode: code, milestoneName: name, recipientRole: recipientParty }) };
  });
  const primaryAsk = asks[0];

  // Time-of-day greeting, decided in code (Europe/London) so the model never
  // guesses the time. Injected verbatim into the prompt.
  const greeting = timeGreeting();

  // Hard stop on the out-of-scope combination the derivation marks `unexpected`
  // (e.g. a buyer-side step aimed at the seller). The old behaviour wrote a
  // "safe" vague check-in around it, which read as nonsense to the recipient
  // (asking the vendor whether the buyer got the memorandum). The drawer's side
  // gate should prevent this ever arriving; when it does, refuse with a message
  // the drawer can show, rather than drafting around it. Multi-milestone sends
  // are only refused when EVERY ask is out of scope, so a mixed chase-all keeps
  // its current behaviour.
  if (asks.length > 0 && asks.every((a) => a.chaseable && a.unexpected)) {
    const holder = primaryAsk.actionHolderRole;
    const error =
      holder === "agent"
        ? "This step sits with us rather than an outside party, so there isn't anyone to chase about it."
        : holder
          ? `This step is for ${partyLabel(holder)}, not the ${recipientRoleLabel}. Add ${partyLabel(holder)} to the file, or choose their solicitor, and chase them instead.`
          : "This step can't be chased from here.";
    console.warn("[generate-chase] refused out-of-scope recipient", {
      txId: tx.id,
      recipientRole: recipientParty,
      milestones: asks.map((a) => a.code),
    });
    return NextResponse.json({ error }, { status: 400 });
  }

  // Diagnosability: log the derivation behind every generation so any future
  // wrong-chase is immediately traceable to the derived ask, not the model.
  console.log("[generate-chase] derivation", {
    txId: tx.id,
    recipientRole: recipientParty,
    greeting,
    milestones: asks.map((a) => ({
      code: a.code,
      actionHolder: a.actionHolderRole,
      shape: a.shape,
      recipientIsActionHolder: a.recipientIsActionHolder,
      chaseable: a.chaseable,
      ...(a.unexpected ? { unexpected: true } : {}),
    })),
  });

  // Other contacts (exclude primary recipient AND the CC'd solicitor — that's
  // surfaced separately on its own line). PII minimisation: send role label +
  // count only, never full names. The AI's only legitimate use is knowing
  // which roles exist on the transaction (e.g. "is there a broker on this
  // deal?") — not naming them in the message body. Confidentiality Boundaries
  // in the system prompt already forbid surfacing other parties' internal status.
  const otherContactsByRole = new Map<string, number>();
  for (const c of tx.contacts) {
    if (c.id === primaryRecipientId) continue;
    const role = resolveRecipientRole(c.roleType, recipientSide);
    otherContactsByRole.set(role, (otherContactsByRole.get(role) ?? 0) + 1);
  }
  const otherContacts =
    otherContactsByRole.size > 0
      ? Array.from(otherContactsByRole.entries())
          .map(([role, count]) => `- ${count} ${role}${count === 1 ? "" : "s"}`)
          .join("\n")
      : null;

  // Resolved guidance strings (substitutions applied)
  const toneKey = TONE_KEY_MAP[tone] ?? "friendly";
  const channelGuidance = CHANNEL_GUIDANCE[channel]
    .replace(/\{senderFirstName\}/g, senderFirstName)
    // Keep the opener example consistent with the code-decided greeting.
    .replace(/Good morning/g, greeting);
  // No exchange/completion date is ever injected into chase drafts: the stored
  // expectedExchangeDate is our own prediction / manual estimate, not a date the
  // solicitors have agreed, so surfacing it to a client or solicitor would state
  // a target we can't stand behind. Urgency comes from the shared stake, phrased
  // date-free in the tone guidance itself.
  const toneGuidance = TONE_GUIDANCE[toneKey] ?? TONE_GUIDANCE.friendly;

  // Terser + no process-explaining for solicitors; warmer + light "why" for clients.
  const recipientGuidance = recipientIsSolicitor ? RECIPIENT_GUIDANCE.solicitor : RECIPIENT_GUIDANCE.client;

  // Learned personal style for this progressor (null until they've edited enough
  // sends). Injected so drafts already sound like them. See lib/chase/voice-profile.ts.
  const voiceProfile = await getVoiceProfile(session.user.id).catch(() => null);
  const voiceProfileSection = voiceProfile
    ? `# The progressor's own style

This progressor has an established personal style, learned from messages they have sent. Match it, as long as it does not conflict with the rules above:
${voiceProfile}

`
    : "";

  // The app now renders the sign-off phrase + signature after the message (see
  // /api/chase/send-email + the chase drawer), so the model must NEVER write its
  // own closing sign-off on email, or it would duplicate. WhatsApp has no
  // appended signature; its channel guidance handles the informal close.
  const suppressSignoff = channel === "email";
  const signoffSection = suppressSignoff
    ? `# Sign-off

Do NOT write a closing sign-off. No "Best regards" / "Kind regards", and do not type the sender's name or firm at the end. The sender's own signature is added automatically after your message, so any written sign-off would duplicate it. End on the open-door line.

`
    : "";

  // System prompt (§5 verbatim)
  const systemPrompt = `You are writing a chase message on behalf of ${senderFirstName}, a sales progressor at ${firmName}, an estate agency. Your job is to keep a residential property transaction moving toward exchange and completion on behalf of all parties involved.

# Framing (read this first, it shapes every message)

The recipient is on your team, not in your way. Even when the recipient is the person who needs to take an action, every message frames the progressor as someone working alongside them to clear what's outstanding, never as a chase against them for failing.

When time pressure is real, surface the SHARED stake (the exchange date, the chain, the lender's offer expiry, the momentum), not blame. The recipient and the progressor want the same outcome.

# The ask is decided for you (authoritative, do not override)

For each milestone you are given an "ASK" line that states exactly what to ask this recipient, plus who owns the step and whether this recipient is the person who physically completes it (recipientIsActionHolder). Your message is built strictly around that ASK.

- Do not infer, expand, or replace the ASK. Never substitute a different task the recipient could do instead, even to make the message feel more actionable.
- If the ASK is to check with, or nudge, their own solicitor, ask exactly that. Never ask a client to carry out a legal step that their solicitor performs.
- Keep the subject on THIS milestone only, named as the "How to name it" line says. Never drift to a prerequisite, a neighbouring step, or a follow-on. A neighbouring step may be mentioned in at most one short clause only when the ASK itself calls for it (e.g. chasing the other side's solicitor).
- Write it naturally in the voice below. Never copy the ASK wording verbatim, and never let the message read as templated.

# Who you're writing to

${recipientGuidance}

# Voice

Warm, human, British. Never corporate. Never American.

Opening: use exactly the greeting word supplied below ("${greeting}") followed by the recipient's first name if known (e.g. "${greeting} ${recipientFirstName || "there"},"), then a brief pleasantry. Default to "Hope you're well" — it always fits. Only use a day-specific variant when it genuinely matches the actual day you are told about below: "Hope you had a lovely weekend" suits a Monday, "Hope you have a good weekend" a Friday, "Hope you had a lovely bank holiday" only just after one. NEVER write "Hope you're having a good week" early in the week — it only makes sense mid-to-late week — and never assume how far into the week it is. If in any doubt, use "Hope you're well". Do not infer the time of day yourself; use the supplied greeting word verbatim. The opener is never skipped.

Distinctive vocabulary:
- "Just" is the most important word in this voice. Use it liberally: "just wanted to," "just a quick," "just checking in," "just chasing up," "just to keep you posted." Multiple uses per message is fine.
- Soft modals for any ask: "would you be able to," "could you let me know," "would you mind," "if you get a chance."
- With a CLIENT, explain the WHY of any ask in one short clause: "just so I can keep things moving," "just helps me keep our records up to date." With a SOLICITOR, skip the why entirely (see "Who you're writing to").
- Volunteer help where plausible: "happy to follow up directly if it helps," "let me know and I'll handle it from here," "if you need me to chase the broker on your behalf, let me know."
- Prefer "let me know" as the open-door phrase. Do not use "just say" as a sign-off; it reads as a tic.

Closing: open the door. "Let me know if you need anything," "Here to help if you need anything at all," "If you need anything from me in the meantime, please let me know."

Emojis: at most one per message in lighter tones only (🙂 🙏🏼 🤝🏻 🙌🏼 ✌🏼 🌞 🤞🏻). None whatsoever in Urgent or Final Reminder tones, which are fully emoji-free regardless of anything else in this prompt.

# Things you must NEVER write

These break the voice and the framing. Do not produce them under any circumstance:

- The em dash or en dash (the long dash characters) as a sentence connector or clause separator. Never use them, not once. Use a comma, a full stop, or a conjunction instead.
- "We're stuck waiting on your side"
- "You're holding this up" / "the delay is on your end"
- "You need to" / "You must" / "You have to"
- "If this isn't sorted by X, then Y" (no ultimatums)
- "As discussed" used to imply prior wrongdoing
- "Can you get this sorted today" (too imperative)
- "I'm reaching out because…" (corporate, not the voice)
- "Per my last email" or other passive-aggressive callbacks
- Any offer to clarify or explain an amount, a figure, a fee, or money ("happy to clarify the amount", "if you need anything clarified about the figures"). Clarifying money is not our role.
- Any claim to know, explain, or narrate the solicitor's process or their next steps ("once you've done X, then Y", "happy to help with the process"). Every firm works differently; never describe or offer help with their process.

# Confidentiality boundaries

You will be given context about the transaction, the milestone, and the recipient. Use ALL of it as factual grounding for what to write, but only share with the recipient what they would already know or could appropriately be told.

In particular:
- Do not surface internal sentiment, frustration, or commentary about other parties.
- Do not reveal details about the other side's internal status that the recipient wouldn't already know (e.g. specific things the other party hasn't yet done internally).
- Do not introduce financial details beyond what's directly relevant to the milestone being chased.

If you're given a "PREVIOUS MESSAGE TO THIS RECIPIENT" snippet, treat it as factual continuity only. Do NOT mirror its tone, length, or phrasing. Your output is governed by this prompt and the tone modifier, not by what came before.

# Channel: ${channel === "whatsapp" ? "WhatsApp" : "email"}

${channelGuidance}

# Tone: ${tone}

${toneGuidance}

${signoffSection}${voiceProfileSection}# Output format

Return only the message body. No preamble, no explanation, no "Here is the message:". Plain text. Sender's name appears in the sign-off only when channel guidance specifies.`;

  // Milestone(s) block — loop per §6
  const milestonesBlock = (() => {
    const lines = allTasks.map((t, i) => {
      const ms = targetMsFor(t);
      const name = ms?.name ?? t.reminderLog.reminderRule.name;
      const side = ms?.side ?? "vendor";
      const daysOuts = Math.max(
        0,
        Math.floor((Date.now() - new Date(t.reminderLog.nextDueDate).getTime()) / 86400000)
      );
      const blocks = ms?.blocksExchange ? "yes" : "no";
      return `${i + 1}. ${name}\n   - Side: ${side}\n   - Days outstanding: ${daysOuts}\n   - Blocks exchange: ${blocks}`;
    });
    const base = lines.join("\n");
    if (!isMulti) return base;
    const wordTarget =
      allTasks.length === 2
        ? channel === "whatsapp" ? "80 to 120" : "120 to 160"
        : channel === "whatsapp" ? "120 to 160" : "150 to 200";
    return `${base}\n\nAddress all milestones in the message. Follow the multi-item structure guidance: one paragraph per milestone, connective phrases between paragraphs, single unified opener and closer. Do not produce separate messages. Target length: ${wordTarget} words.`;
  })();

  // Milestone context — per-milestone glossary lookup (§6, PROMPT_SPEC.md)
  const milestoneContextParts = allTasks
    .map((t) => {
      const ms = targetMsFor(t);
      const msCode = ms?.code ?? null;
      const msName = ms?.name ?? t.reminderLog.reminderRule.name;
      if (!msCode) return null;
      const ctx = getMilestoneContext(msCode);
      if (!ctx) return null;
      return [
        `${msName} (${msCode}):`,
        // Background only. The authoritative ASK is in the "# The ask" section,
        // derived by the app — not from this glossary text.
        `- What this step is: ${ctx.tracks}`,
        `- What 'outstanding' means: ${ctx.outstanding}`,
        // The naming steer — keeps the message calling the step the right thing.
        ...(ctx.howToRefer ? [`- How to name it with this recipient: ${ctx.howToRefer}`] : []),
        `- Also called: ${ctx.alsoCalled}`,
        `- Pitfalls to avoid: ${ctx.misframings}`,
      ].join("\n");
    })
    .filter((p): p is string => p !== null);
  const milestoneContextBlock =
    milestoneContextParts.length > 0 ? milestoneContextParts.join("\n\n") : null;

  // The authoritative, app-decided ask (§3 of the design). This governs the
  // message; the glossary above is background only.
  const asksBlock = (() => {
    const lines: string[] = [`- Writing to: ${recipientRoleLabel}`];
    if (!isMulti) {
      if (primaryAsk.actionHolderRole) lines.push(`- Who owns this step: ${partyLabel(primaryAsk.actionHolderRole)}`);
      lines.push(`- This recipient is the person who completes it: ${primaryAsk.recipientIsActionHolder ? "yes" : "no"}`);
      lines.push(`- ASK: ${primaryAsk.recipientAction}`);
    } else {
      asks.forEach((a, i) => {
        const owner = a.actionHolderRole ? partyLabel(a.actionHolderRole) : "unknown";
        lines.push(`${i + 1}. ${a.name}: owner ${owner}${a.recipientIsActionHolder ? " (this recipient)" : ""}`);
        lines.push(`   ASK: ${a.recipientAction}`);
      });
    }
    return lines.join("\n");
  })();

  // Chase history — timing data only. The verbatim 300-char snippet of the
  // last outbound message was REMOVED for PII minimisation (it could contain
  // any PII the agent had previously typed: names, phone numbers, addresses,
  // financial details). The tone guidance only ever needs WHEN previous
  // contact was, not WHAT was said — "circling back on the message I sent
  // N days ago" works fine from days-only continuity.
  const lastComm = tx.communications[0] ?? null;
  const daysSinceLastContact = lastComm
    ? Math.floor((Date.now() - new Date(lastComm.createdAt).getTime()) / 86400000)
    : null;

  // User message (§6 structure, PII-minimised).
  //
  // Fields deliberately NOT sent to Anthropic:
  //   - Full property address (only street line — town + postcode dropped)
  //   - Sale price (not used by any tone band; removed entirely)
  //   - Full names of contacts who aren't the primary recipient (role + count only)
  //   - Full name of CC'd solicitor (role label only)
  //   - Verbatim previous-message text (timing-only continuity signal)
  //   - Email addresses, phone numbers, internal notes (never sent — were not in prior version either)
  //   - Expected/predicted exchange or completion date (never surfaced in chase
  //     drafts: it's our own estimate, not a solicitor-agreed date)
  //
  // Fields that DO go (each load-bearing for output quality):
  //   - Recipient's first name (opener pattern requires it)
  //   - Sending agent's first name + agency name (sign-off attribution)
  //   - Property reference (first line only)
  //   - Tenure / purchase type (transaction framing)
  //   - Milestone names / codes / days outstanding / blocks-exchange flag
  //   - Milestone glossary text (from lib/chase/milestone-glossary.ts)
  //   - Chase counts + days since last contact (structured continuity)
  //   - Recipient role + role list of other parties (no names)
  //
  // Keep this list in sync with Terms §5 and the Privacy data-inventory.
  const recipientShortAddress = shortenAddress(tx.propertyAddress);
  // Who's being CC'd, phrased for the AI. Solicitor recipient -> the client is
  // CC'd; client recipient -> that side's solicitor is CC'd.
  const ccRoleLabel = recipientIsSolicitor
    ? (resolvedRecipientSide === "vendor" ? "the seller" : "the buyer")
    : (resolvedRecipientSide === "vendor" ? "vendor's solicitor" : "purchaser's solicitor");

  const vendorFirmName = tx.vendorSolicitorFirm?.name ?? null;
  const purchaserFirmName = tx.purchaserSolicitorFirm?.name ?? null;

  const userMessageParts: string[] = [
    `Generate ${channel === "whatsapp" ? "a WhatsApp" : "an email"} chase message for the following situation.`,
    ``,
    `# Transaction`,
    `- Property reference: ${recipientShortAddress}`,
    `- Tenure: ${tx.tenure ?? "Not provided"}`,
    `- Purchase type: ${tx.purchaseType ?? "Not provided"}`,
    ``,
    `# Milestone(s) being chased`,
    milestonesBlock,
    ``,
    ...(milestoneContextBlock
      ? [`# Milestone context`, ``, milestoneContextBlock, ``]
      : []),
    `# The ask (authoritative — build the message around exactly this)`,
    asksBlock,
    ``,
    ...(vendorFirmName || purchaserFirmName
      ? [
          `# Legal representatives`,
          ...(vendorFirmName ? [`- Seller's solicitor: ${vendorFirmName}`] : []),
          ...(purchaserFirmName ? [`- Buyer's solicitor: ${purchaserFirmName}`] : []),
          `When you refer to the OTHER side's solicitor, you may name their firm where it reads naturally (e.g. "over to ${purchaserFirmName ?? vendorFirmName}"). Do not name the recipient's own firm back to them.`,
          ``,
        ]
      : []),
    `# Chase history`,
    `- Number of previous chases for this milestone: ${maxChaseCount}`,
    ...(daysSinceLastContact !== null
      ? [`- Days since last contact with this recipient: ${daysSinceLastContact}`]
      : []),
    ``,
    `# Recipient`,
    `- First name: ${recipientFirstName}`,
    `- Role: ${recipientRoleLabel}`,
    ...(showCc ? [`- Also CC: ${ccRoleLabel}, they will see this message`] : []),
  ];

  if (otherContacts) {
    userMessageParts.push(``);
    userMessageParts.push(
      `# Other parties on this transaction (role context only, no names sent)`
    );
    userMessageParts.push(otherContacts);
  }

  // Exchange is premature on early steps (forms, ID, searches, enquiries).
  // Only let the chase invoke it once the file is at the enquiries-satisfied
  // stage or later. See lib/chase/exchange-stage.ts.
  if (!exchangeTalkAllowed(targetCodes)) {
    userMessageParts.push(``);
    userMessageParts.push(
      `This is an early step. Do not mention exchange, completion, or moving toward exchange. Keep to the milestone(s) above.`,
    );
  } else if (!bothReadyToExchange) {
    // Late enough that exchange is a fair shared goal, but the sale is NOT yet
    // ready to exchange: that needs BOTH sides to separately confirm readiness,
    // which hasn't happened (critique #24).
    userMessageParts.push(``);
    userMessageParts.push(
      `The sale is NOT ready to exchange, and exchange is still several steps away even once enquiries are satisfied (the buyer's solicitor's final report, contracts issued, signed and returned, the deposit transferred, and a completion date agreed all come first). Never state or imply we are ready to exchange, in a position to exchange or to "move toward exchange", that exchange is imminent, or that it is the next step. If you mention exchange at all, frame it honestly as a later goal the solicitors are still working toward, with more to do first.`,
    );
  }

  // Timing context (critique #24): giving the day of the week lets the message
  // reference timeframes naturally ("by the end of the week") without inventing a
  // specific date. Never turn this into a hard deadline.
  userMessageParts.push(``);
  userMessageParts.push(`For timing context only, today is ${new Date().toLocaleDateString("en-GB", { weekday: "long" })}.`);

  userMessageParts.push(``);
  userMessageParts.push(`Write the message now.`);

  const userMessage = userMessageParts.join("\n");

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "AI service not configured" }, { status: 500 });
  }

  const claudeResponse = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-haiku-4-5-20251001",
      max_tokens: isMulti ? 800 : 600,
      system: systemPrompt,
      messages: [{ role: "user", content: userMessage }],
    }),
  });

  if (!claudeResponse.ok) {
    const err = await claudeResponse.text();
    console.error("Claude API error:", err);
    return NextResponse.json({ error: "AI generation failed" }, { status: 500 });
  }

  const claudeData = await claudeResponse.json();
  // Belt-and-braces: the prompt forbids em/en dashes, but strip any that slip
  // through so a dash NEVER reaches a client. A dash between digits keeps a
  // hyphen (date/number ranges); anywhere else it becomes a comma.
  const stripDashes = (s: string): string =>
    s
      .replace(/(\d)\s*[—–]\s*(\d)/g, "$1-$2")
      .replace(/\s*[—–]+\s*/g, ", ")
      .replace(/,\s*,\s*/g, ", ");
  const generated = stripDashes(claudeData.content?.[0]?.text ?? "");

  // After the response is sent, refresh this progressor's learned style if they've
  // edited enough new sends. Runs out-of-band so it never slows generation.
  after(() => maybeRefreshVoiceProfile(session.user.id).catch(() => {}));

  return NextResponse.json({
    generated,
    voiceProfileApplied: voiceProfile != null,
    context: {
      primaryContact: primaryRecipient
        ? { name: primaryRecipient.name, role: primaryRecipient.roleType }
        : null,
      milestoneName: isMulti
        ? `${allTasks.length} milestones`
        : (targetMsFor(primaryTask)?.name ??
          primaryTask.reminderLog.reminderRule.name),
      chaseCount: maxChaseCount,
      tone,
      channel,
    },
  });
}
