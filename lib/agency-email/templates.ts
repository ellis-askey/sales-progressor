// lib/agency-email/templates.ts
//
// Tier-2 (non-milestone) automated-email copy: per-agency overrides layered
// over our built-in defaults, plus the unified audit trail. Agencies get full
// prose control (founder decision 2026-08-31); every save/reset is appended to
// AgencyEmailEdit so we can always prove what an agency authored, by whom, and
// when — the "cover ourselves" record.
//
// Defaults here are extracted VERBATIM from the original inline builders, so a
// file with no override renders byte-for-byte what it did before.
//
// Adding a family = add its content type + default + coalesce/validate, then a
// TEMPLATE_FAMILIES entry. The editor routes are generic over the registry; the
// send paths use the typed resolve* wrappers.
//
// Families: completion_pack (variant vendor|purchaser),
//           exchange_day_client (variant morning|authority).

import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  onwardNudgeDefaultCopy,
  type OnwardNudgeCopy,
  type OnwardNudgeDirection,
  type OnwardNudgeMode,
} from "@/lib/emails/onward-nudge";

export type Editor = { id: string; name: string; email: string };

// ─── Completion pack ──────────────────────────────────────────────────────────

export type CompletionPackSide = "vendor" | "purchaser";
export type CompletionPackContent = { subject: string; opening: string; bullets: string[] };

export const COMPLETION_PACK_DEFAULTS: Record<CompletionPackSide, CompletionPackContent> = {
  vendor: {
    subject: "Contracts exchanged: what happens next for your sale",
    opening: "Contracts have been exchanged on {address}. The sale is now legally committed.",
    bullets: [
      "Your solicitor will handle the transfer of funds. You don't need to be at the property.",
      "Read all utility meters (gas, electricity, water) before you leave for the last time.",
      "Leave all keys, fobs, security codes, and gate remotes at the property (or hand to {teamRef}).",
      "Leave appliance manuals, warranties, and service records. The buyer is entitled to these.",
      "Your solicitor will redeem your mortgage from the completion funds and send you a completion statement.",
    ],
  },
  purchaser: {
    subject: "Contracts exchanged: what happens next for your purchase",
    opening: "Contracts have been exchanged on {address}. Your purchase is now legally committed.",
    bullets: [
      "Keep your phone on. Your solicitor will call you when the funds have been transferred.",
      "Keys are usually available from midday, once your solicitor confirms completion. {teamRef} will let you know.",
      "Read all utility meters (gas, electricity, water) when you arrive at the property.",
      "From today, the property is at your risk. If your buildings insurance isn't already in place, arrange it as soon as possible.",
      "Your solicitor will register your ownership at HM Land Registry after completion.",
    ],
  },
};

// Post-completion ("thank you + what to do after completion"). Same content
// shape as the completion pack. NOTE: no send trigger is wired yet — this is
// editable so the copy is ready, and the trigger lands in a follow-up.
export const POST_COMPLETION_DEFAULTS: Record<CompletionPackSide, CompletionPackContent> = {
  vendor: {
    subject: "That's completion: thank you",
    opening: "Completion has gone through on {address}. The sale is done, and it's been a pleasure helping you get here.",
    bullets: [
      "Your solicitor will send your completion statement and any balance due to you shortly.",
      "Hand over any remaining keys, alarm codes and documents to the new owner or {teamRef}.",
      "Redirect your post and update your address with your bank, utilities and the council.",
      "If anything comes up over the next few weeks, we're still here to help.",
    ],
  },
  purchaser: {
    subject: "That's completion: welcome to your new home",
    opening: "Completion has gone through on {address}. The keys are yours, and congratulations on your new home.",
    bullets: [
      "Collect your keys as arranged, and take meter readings when you first arrive.",
      "Set up your utilities, broadband and council tax at your new address.",
      "Your solicitor will register your ownership with HM Land Registry; there's nothing you need to do for this.",
      "Keep your completion statement somewhere safe for your records.",
    ],
  },
};

function str(v: unknown, fallback: string): string {
  return typeof v === "string" && v.trim() ? v : fallback;
}
function strList(v: unknown, fallback: string[]): string[] {
  if (!Array.isArray(v)) return fallback;
  const list = v.filter((x): x is string => typeof x === "string" && x.trim().length > 0).map((x) => x.trim());
  return list.length > 0 ? list : fallback;
}

function coalescePack(raw: unknown, d: CompletionPackContent): CompletionPackContent {
  const c = (raw ?? {}) as Partial<CompletionPackContent>;
  return { subject: str(c.subject, d.subject), opening: str(c.opening, d.opening), bullets: strList(c.bullets, d.bullets) };
}
function coalesceCompletionPack(raw: unknown, side: CompletionPackSide): CompletionPackContent {
  return coalescePack(raw, COMPLETION_PACK_DEFAULTS[side]);
}
function coalescePostCompletion(raw: unknown, side: CompletionPackSide): CompletionPackContent {
  return coalescePack(raw, POST_COMPLETION_DEFAULTS[side]);
}
function validateCompletionPack(raw: unknown): CompletionPackContent | null {
  const c = (raw ?? {}) as Record<string, unknown>;
  const subject = typeof c.subject === "string" ? c.subject.trim() : "";
  const opening = typeof c.opening === "string" ? c.opening.trim() : "";
  const bullets = Array.isArray(c.bullets)
    ? c.bullets.filter((b): b is string => typeof b === "string" && b.trim().length > 0).map((b) => b.trim())
    : [];
  if (!subject || !opening || bullets.length === 0) return null;
  return { subject, opening, bullets };
}

// ─── Exchange-day client ──────────────────────────────────────────────────────

export type ExchangeDayMorningContent = { subject: string; paragraphs: string[] };
export type ExchangeDayAuthorityContent = { subject: string; intro: string[]; closing: string };

export const EXCHANGE_DAY_MORNING_DEFAULT: ExchangeDayMorningContent = {
  subject: "Exchange today: {addressShort}",
  paragraphs: [
    "Hi {firstName},",
    "I hope you are well.",
    "We're aiming to exchange contracts on your {saleWord} of {address} today, with completion agreed for {completionDate}.",
    "We've already been in touch with the solicitors this morning and will check in again just before 1pm, and later this afternoon if needed. We'll keep you updated as the day progresses.",
    "Your solicitor will need your authority before they can exchange contracts. If you haven't already given this verbally, please give them a quick call or send them an email confirming you're happy to exchange with completion on {completionDate}. If you're emailing, please feel free to copy us in so we have visibility too.",
    "If your solicitor tells you there's anything preventing them from exchanging today, please let us know as soon as you can so we can help chase anything needed.",
    "Likewise, if you hear anything before we do, please keep us posted.",
  ],
};

export const EXCHANGE_DAY_AUTHORITY_DEFAULT: ExchangeDayAuthorityContent = {
  subject: "{addressShort}: have you given authority?",
  intro: [
    "Hi {firstName},",
    "Just following up on your {saleWord} of {address}.",
    "If you've now given your solicitor authority to exchange, please tap below to let us know. It helps us keep track of everything as we work towards exchange today.",
  ],
  closing:
    "If you haven't yet, please give your solicitor a quick call or email confirming you're happy to exchange with completion on {completionDate}.",
};

function coalesceExchangeMorning(raw: unknown): ExchangeDayMorningContent {
  const c = (raw ?? {}) as Partial<ExchangeDayMorningContent>;
  return { subject: str(c.subject, EXCHANGE_DAY_MORNING_DEFAULT.subject), paragraphs: strList(c.paragraphs, EXCHANGE_DAY_MORNING_DEFAULT.paragraphs) };
}
function validateExchangeMorning(raw: unknown): ExchangeDayMorningContent | null {
  const c = (raw ?? {}) as Record<string, unknown>;
  const subject = typeof c.subject === "string" ? c.subject.trim() : "";
  const paragraphs = Array.isArray(c.paragraphs)
    ? c.paragraphs.filter((p): p is string => typeof p === "string" && p.trim().length > 0).map((p) => p.trim())
    : [];
  if (!subject || paragraphs.length === 0) return null;
  return { subject, paragraphs };
}

function coalesceExchangeAuthority(raw: unknown): ExchangeDayAuthorityContent {
  const c = (raw ?? {}) as Partial<ExchangeDayAuthorityContent>;
  return {
    subject: str(c.subject, EXCHANGE_DAY_AUTHORITY_DEFAULT.subject),
    intro: strList(c.intro, EXCHANGE_DAY_AUTHORITY_DEFAULT.intro),
    closing: str(c.closing, EXCHANGE_DAY_AUTHORITY_DEFAULT.closing),
  };
}
function validateExchangeAuthority(raw: unknown): ExchangeDayAuthorityContent | null {
  const c = (raw ?? {}) as Record<string, unknown>;
  const subject = typeof c.subject === "string" ? c.subject.trim() : "";
  const intro = Array.isArray(c.intro)
    ? c.intro.filter((p): p is string => typeof p === "string" && p.trim().length > 0).map((p) => p.trim())
    : [];
  const closing = typeof c.closing === "string" ? c.closing.trim() : "";
  if (!subject || intro.length === 0 || !closing) return null;
  return { subject, intro, closing };
}

// ─── Client chase ─────────────────────────────────────────────────────────────
//
// The chase body is assembled dynamically (which milestones are outstanding, in
// one of three tones), so it isn't a rewritable block like the others. Agencies
// get a subject override (empty = our rotating default) plus an optional opening
// and closing line that BRACKET the dynamic body — they don't replace it. All
// three fields optional; empty everywhere == our default output.

export type ClientChaseContent = { subject: string; intro: string; outro: string };

export const CLIENT_CHASE_DEFAULT: ClientChaseContent = { subject: "", intro: "", outro: "" };

function coalesceClientChase(raw: unknown): ClientChaseContent {
  const c = (raw ?? {}) as Partial<ClientChaseContent>;
  return {
    subject: typeof c.subject === "string" ? c.subject : "",
    intro: typeof c.intro === "string" ? c.intro : "",
    outro: typeof c.outro === "string" ? c.outro : "",
  };
}
function validateClientChase(raw: unknown): ClientChaseContent | null {
  const c = (raw ?? {}) as Record<string, unknown>;
  // Every field is optional; we only require that what's present is a string.
  if (c.subject !== undefined && typeof c.subject !== "string") return null;
  if (c.intro !== undefined && typeof c.intro !== "string") return null;
  if (c.outro !== undefined && typeof c.outro !== "string") return null;
  return {
    subject: typeof c.subject === "string" ? c.subject.trim() : "",
    intro: typeof c.intro === "string" ? c.intro.trim() : "",
    outro: typeof c.outro === "string" ? c.outro.trim() : "",
  };
}

export async function resolveClientChaseContent(agencyId: string | null, progressionBusinessId?: string | null): Promise<ClientChaseContent> {
  const raw = await scopedRow(agencyId, progressionBusinessId, "client_chase", "default");
  if (raw) return coalesceClientChase(raw);
  const platform = await getPlatformRow("client_chase", "default");
  return platform ? coalesceClientChase(platform) : CLIENT_CHASE_DEFAULT;
}

// ─── Weekly client update ─────────────────────────────────────────────────────
//
// The weekly update's body is a per-file AI narrative, so it isn't a rewritable
// block either. An agency can set a custom subject (blank = our default), an
// optional opening line, a tone steer that guides the AI draft (our hard voice
// rules always win), and a custom closing line (blank = our default). All
// optional; empty everywhere == unchanged behaviour.

export type WeeklyUpdateContent = { subject: string; intro: string; toneGuidance: string; closing: string };

export const WEEKLY_UPDATE_DEFAULT: WeeklyUpdateContent = { subject: "", intro: "", toneGuidance: "", closing: "" };

function coalesceWeeklyUpdate(raw: unknown): WeeklyUpdateContent {
  const c = (raw ?? {}) as Partial<WeeklyUpdateContent>;
  return {
    subject: typeof c.subject === "string" ? c.subject : "",
    intro: typeof c.intro === "string" ? c.intro : "",
    toneGuidance: typeof c.toneGuidance === "string" ? c.toneGuidance : "",
    closing: typeof c.closing === "string" ? c.closing : "",
  };
}
function validateWeeklyUpdate(raw: unknown): WeeklyUpdateContent | null {
  const c = (raw ?? {}) as Record<string, unknown>;
  for (const k of ["subject", "intro", "toneGuidance", "closing"]) {
    if (c[k] !== undefined && typeof c[k] !== "string") return null;
  }
  return {
    subject: typeof c.subject === "string" ? c.subject.trim() : "",
    intro: typeof c.intro === "string" ? c.intro.trim() : "",
    toneGuidance: typeof c.toneGuidance === "string" ? c.toneGuidance.trim() : "",
    closing: typeof c.closing === "string" ? c.closing.trim() : "",
  };
}

export async function resolveWeeklyUpdateContent(agencyId: string | null, progressionBusinessId?: string | null): Promise<WeeklyUpdateContent> {
  const raw = await scopedRow(agencyId, progressionBusinessId, "weekly_update", "default");
  if (raw) return coalesceWeeklyUpdate(raw);
  const platform = await getPlatformRow("weekly_update", "default");
  return platform ? coalesceWeeklyUpdate(platform) : WEEKLY_UPDATE_DEFAULT;
}

// ─── Onward / related nudge (h3xwf6) ──────────────────────────────────────────
// One family, four variants: {onward,related} × {setup,update}. Editable pieces
// are subject/lead/body/cta (the noun is woven in code-side). Defaults come from
// the built-in builder copy so a file with no override renders identically.

export type OnwardNudgeContent = OnwardNudgeCopy;

const ONWARD_NUDGE_VARIANTS = ["onward_setup", "onward_update", "related_setup", "related_update"] as const;
type OnwardNudgeVariant = (typeof ONWARD_NUDGE_VARIANTS)[number];

function parseNudgeVariant(variant: string): { direction: OnwardNudgeDirection; mode: OnwardNudgeMode } {
  const direction: OnwardNudgeDirection = variant.startsWith("related") ? "related" : "onward";
  const mode: OnwardNudgeMode = variant.endsWith("update") ? "update" : "setup";
  return { direction, mode };
}

function onwardNudgeDefaultFor(variant: string): OnwardNudgeContent {
  const { direction, mode } = parseNudgeVariant(variant);
  return onwardNudgeDefaultCopy(direction, mode);
}

function coalesceOnwardNudge(raw: unknown): OnwardNudgeContent {
  const c = (raw ?? {}) as Partial<OnwardNudgeContent>;
  return {
    subject: typeof c.subject === "string" ? c.subject : "",
    lead: typeof c.lead === "string" ? c.lead : "",
    body: typeof c.body === "string" ? c.body : "",
    cta: typeof c.cta === "string" ? c.cta : "",
  };
}

function validateOnwardNudge(raw: unknown): OnwardNudgeContent | null {
  const c = (raw ?? {}) as Record<string, unknown>;
  for (const k of ["subject", "lead", "body", "cta"]) {
    if (c[k] !== undefined && typeof c[k] !== "string") return null;
  }
  return {
    subject: typeof c.subject === "string" ? c.subject.trim() : "",
    lead: typeof c.lead === "string" ? c.lead.trim() : "",
    body: typeof c.body === "string" ? c.body.trim() : "",
    cta: typeof c.cta === "string" ? c.cta.trim() : "",
  };
}

// Send-path resolver: agency override → platform default → built-in copy.
// Returns the editable pieces; the builder falls back per-field for empty ones.
export async function resolveOnwardNudgeContent(
  agencyId: string | null,
  direction: OnwardNudgeDirection,
  mode: OnwardNudgeMode,
  progressionBusinessId?: string | null,
  db: TemplateDb = prisma,
): Promise<OnwardNudgeContent> {
  const variant = `${direction}_${mode}`;
  const raw = await scopedRow(agencyId, progressionBusinessId, "onward_nudge", variant, db);
  if (raw) return coalesceOnwardNudge(raw);
  const platform = await getPlatformRow("onward_nudge", variant, db);
  return platform ? coalesceOnwardNudge(platform) : onwardNudgeDefaultFor(variant);
}

// ─── Generic storage ──────────────────────────────────────────────────────────

// Optional injected client (default: app singleton) so a resolver can read on an
// alternative connection (e.g. the MCP bridge's embedded/restricted transaction). Every
// existing caller passes nothing and is unchanged.
type TemplateDb = Prisma.TransactionClient | typeof prisma;

async function getRow(agencyId: string, templateKey: string, variant: string, db: TemplateDb = prisma): Promise<unknown | null> {
  const row = await db.agencyEmailTemplate.findUnique({
    where: { agencyId_templateKey_variant: { agencyId, templateKey, variant } },
    select: { content: true },
  });
  return row?.content ?? null;
}

// Sales Progressor's own edited default for a template (Command Centre). null =
// no edit, so the built-in code default applies.
async function getPlatformRow(templateKey: string, variant: string, db: TemplateDb = prisma): Promise<unknown | null> {
  const row = await db.platformEmailTemplate.findUnique({
    where: { templateKey_variant: { templateKey, variant } },
    select: { content: true },
  });
  return row?.content ?? null;
}

// A progression business's own override (the business counterpart to getRow).
async function getBusinessRow(progressionBusinessId: string, templateKey: string, variant: string, db: TemplateDb = prisma): Promise<unknown | null> {
  const row = await db.businessEmailTemplate.findUnique({
    where: { progressionBusinessId_templateKey_variant: { progressionBusinessId, templateKey, variant } },
    select: { content: true },
  });
  return row?.content ?? null;
}

// The override row for a file's scope: the business layer when the file is
// progressed by an external business, otherwise the client agency's layer. Null =
// no override at this layer (the send path falls through to the platform default).
// Mirrors the milestone discriminator: progressionBusinessId wins when set.
async function scopedRow(
  agencyId: string | null | undefined,
  progressionBusinessId: string | null | undefined,
  templateKey: string,
  variant: string,
  db: TemplateDb = prisma,
): Promise<unknown | null> {
  if (progressionBusinessId) return getBusinessRow(progressionBusinessId, templateKey, variant, db);
  if (agencyId) return getRow(agencyId, templateKey, variant, db);
  return null;
}

// ─── Send-path resolvers (typed) ──────────────────────────────────────────────

export async function resolveCompletionPackContent(agencyId: string | null, side: CompletionPackSide, progressionBusinessId?: string | null): Promise<CompletionPackContent> {
  const raw = await scopedRow(agencyId, progressionBusinessId, "completion_pack", side);
  if (raw) return coalesceCompletionPack(raw, side);
  const platform = await getPlatformRow("completion_pack", side);
  return platform ? coalesceCompletionPack(platform, side) : COMPLETION_PACK_DEFAULTS[side];
}

export async function resolvePostCompletionContent(agencyId: string | null, side: CompletionPackSide, progressionBusinessId?: string | null): Promise<CompletionPackContent> {
  const raw = await scopedRow(agencyId, progressionBusinessId, "post_completion", side);
  if (raw) return coalescePostCompletion(raw, side);
  const platform = await getPlatformRow("post_completion", side);
  return platform ? coalescePostCompletion(platform, side) : POST_COMPLETION_DEFAULTS[side];
}

export async function resolveExchangeDayClientContent(
  agencyId: string | null,
  progressionBusinessId?: string | null,
): Promise<{ morning: ExchangeDayMorningContent; authority: ExchangeDayAuthorityContent }> {
  const [am, aa, pm, pa] = await Promise.all([
    scopedRow(agencyId, progressionBusinessId, "exchange_day_client", "morning"),
    scopedRow(agencyId, progressionBusinessId, "exchange_day_client", "authority"),
    getPlatformRow("exchange_day_client", "morning"),
    getPlatformRow("exchange_day_client", "authority"),
  ]);
  return {
    morning: am ? coalesceExchangeMorning(am) : pm ? coalesceExchangeMorning(pm) : EXCHANGE_DAY_MORNING_DEFAULT,
    authority: aa ? coalesceExchangeAuthority(aa) : pa ? coalesceExchangeAuthority(pa) : EXCHANGE_DAY_AUTHORITY_DEFAULT,
  };
}

// ─── Portal invite / welcome ──────────────────────────────────────────────────
// The first email a client gets when invited to their portal (sent when a file is
// added + the client is auto-invited, depending on the invite settings). Tokens
// {saleWord} and {address} are filled per send. Editable: subject, headline, the
// body line, the "personal to you" note, and the button label.

export type PortalInviteContent = { subject: string; headline: string; body: string; note: string; cta: string };

export const PORTAL_INVITE_DEFAULT: PortalInviteContent = {
  subject: "Your {saleWord} portal: {address}",
  headline: "Your {saleWord} portal is ready",
  body: "You can now track the progress of your {saleWord} online. Check in any time to see what's been completed, what's coming next, and get updates from your team.",
  note: "This link is personal to you, so please don't share it with others. You can bookmark it and return any time.",
  cta: "Open my portal",
};

function coalescePortalInvite(raw: unknown): PortalInviteContent {
  const c = (raw ?? {}) as Partial<PortalInviteContent>;
  return {
    subject: str(c.subject, PORTAL_INVITE_DEFAULT.subject),
    headline: str(c.headline, PORTAL_INVITE_DEFAULT.headline),
    body: str(c.body, PORTAL_INVITE_DEFAULT.body),
    note: str(c.note, PORTAL_INVITE_DEFAULT.note),
    cta: str(c.cta, PORTAL_INVITE_DEFAULT.cta),
  };
}
export function validatePortalInvite(raw: unknown): PortalInviteContent | null {
  const c = (raw ?? {}) as Record<string, unknown>;
  const f = (k: string) => (typeof c[k] === "string" ? (c[k] as string).trim() : "");
  const subject = f("subject"), headline = f("headline"), body = f("body"), note = f("note"), cta = f("cta");
  if (!subject || !headline || !body || !cta) return null; // note is optional
  return { subject, headline, body, note, cta };
}

export async function resolvePortalInviteContent(agencyId: string | null, progressionBusinessId?: string | null, db: TemplateDb = prisma): Promise<PortalInviteContent> {
  const raw = await scopedRow(agencyId, progressionBusinessId, "portal_invite", "default", db);
  if (raw) return coalescePortalInvite(raw);
  const platform = await getPlatformRow("portal_invite", "default", db);
  return platform ? coalescePortalInvite(platform) : PORTAL_INVITE_DEFAULT;
}

// ─── Registry (drives the generic editor routes) ──────────────────────────────

type FamilyDef = {
  variants: string[];
  defaultFor: (variant: string) => unknown;
  coalesce: (variant: string, raw: unknown) => unknown;
  validate: (variant: string, raw: unknown) => unknown | null;
};

export const TEMPLATE_FAMILIES: Record<string, FamilyDef> = {
  completion_pack: {
    variants: ["vendor", "purchaser"],
    defaultFor: (v) => COMPLETION_PACK_DEFAULTS[v as CompletionPackSide],
    coalesce: (v, raw) => coalesceCompletionPack(raw, v as CompletionPackSide),
    validate: (_v, raw) => validateCompletionPack(raw),
  },
  post_completion: {
    variants: ["vendor", "purchaser"],
    defaultFor: (v) => POST_COMPLETION_DEFAULTS[v as CompletionPackSide],
    coalesce: (v, raw) => coalescePostCompletion(raw, v as CompletionPackSide),
    validate: (_v, raw) => validateCompletionPack(raw),
  },
  exchange_day_client: {
    variants: ["morning", "authority"],
    defaultFor: (v) => (v === "authority" ? EXCHANGE_DAY_AUTHORITY_DEFAULT : EXCHANGE_DAY_MORNING_DEFAULT),
    coalesce: (v, raw) => (v === "authority" ? coalesceExchangeAuthority(raw) : coalesceExchangeMorning(raw)),
    validate: (v, raw) => (v === "authority" ? validateExchangeAuthority(raw) : validateExchangeMorning(raw)),
  },
  client_chase: {
    variants: ["default"],
    defaultFor: () => CLIENT_CHASE_DEFAULT,
    coalesce: (_v, raw) => coalesceClientChase(raw),
    validate: (_v, raw) => validateClientChase(raw),
  },
  weekly_update: {
    variants: ["default"],
    defaultFor: () => WEEKLY_UPDATE_DEFAULT,
    coalesce: (_v, raw) => coalesceWeeklyUpdate(raw),
    validate: (_v, raw) => validateWeeklyUpdate(raw),
  },
  onward_nudge: {
    variants: [...ONWARD_NUDGE_VARIANTS],
    defaultFor: (v) => onwardNudgeDefaultFor(v),
    coalesce: (_v, raw) => coalesceOnwardNudge(raw),
    validate: (_v, raw) => validateOnwardNudge(raw),
  },
  portal_invite: {
    variants: ["default"],
    defaultFor: () => PORTAL_INVITE_DEFAULT,
    coalesce: (_v, raw) => coalescePortalInvite(raw),
    validate: (_v, raw) => validatePortalInvite(raw),
  },
};

// ─── Editor-facing describe / save / reset (generic over the registry) ────────

export type TemplateDescription = { exists: true; source: "agency" | "default"; effective: unknown; base: unknown };

export async function describeTemplate(agencyId: string, templateKey: string, variant: string, db: TemplateDb = prisma): Promise<TemplateDescription | null> {
  const fam = TEMPLATE_FAMILIES[templateKey];
  if (!fam || !fam.variants.includes(variant)) return null;
  // The agency's "Sales Progressor default" (and reset target) is our edited
  // platform default if one exists, else the built-in code default.
  const platformRaw = await getPlatformRow(templateKey, variant, db);
  const base = platformRaw != null ? fam.coalesce(variant, platformRaw) : fam.defaultFor(variant);
  const raw = await getRow(agencyId, templateKey, variant, db);
  if (raw == null) return { exists: true, source: "default", effective: base, base };
  return { exists: true, source: "agency", effective: fam.coalesce(variant, raw), base };
}

// ─── Business (progression business) describe / save / reset ──────────────────
// The business counterpart to the agency functions above. Its "default" (and
// reset target) is the same Sales Progressor platform default. `source: "agency"`
// is reused to mean "the business's own version" so the editor UI is shared.

export async function describeBusinessTemplate(progressionBusinessId: string, templateKey: string, variant: string, db: TemplateDb = prisma): Promise<TemplateDescription | null> {
  const fam = TEMPLATE_FAMILIES[templateKey];
  if (!fam || !fam.variants.includes(variant)) return null;
  const platformRaw = await getPlatformRow(templateKey, variant, db);
  const base = platformRaw != null ? fam.coalesce(variant, platformRaw) : fam.defaultFor(variant);
  const raw = await getBusinessRow(progressionBusinessId, templateKey, variant, db);
  if (raw == null) return { exists: true, source: "default", effective: base, base };
  return { exists: true, source: "agency", effective: fam.coalesce(variant, raw), base };
}

export async function saveBusinessTemplate(progressionBusinessId: string, templateKey: string, variant: string, rawContent: unknown, editorId: string | null, db: TemplateDb = prisma): Promise<{ ok: boolean }> {
  const fam = TEMPLATE_FAMILIES[templateKey];
  if (!fam || !fam.variants.includes(variant)) return { ok: false };
  const content = fam.validate(variant, rawContent);
  if (!content) return { ok: false };
  await db.businessEmailTemplate.upsert({
    where: { progressionBusinessId_templateKey_variant: { progressionBusinessId, templateKey, variant } },
    create: { progressionBusinessId, templateKey, variant, content: content as never, updatedById: editorId },
    update: { content: content as never, updatedById: editorId },
  });
  return { ok: true };
}

export async function resetBusinessTemplate(progressionBusinessId: string, templateKey: string, variant: string, db: TemplateDb = prisma): Promise<{ ok: boolean }> {
  const fam = TEMPLATE_FAMILIES[templateKey];
  if (!fam || !fam.variants.includes(variant)) return { ok: false };
  await db.businessEmailTemplate.deleteMany({ where: { progressionBusinessId, templateKey, variant } });
  return { ok: true };
}

// ─── Platform-default (Command Centre) describe / save / reset ─────────────────
// Edits Sales Progressor's own default (the agencyId-free PlatformEmailTemplate
// layer). "custom" = we've edited the default; "default" = built-in code copy.

export type PlatformTemplateDescription = { source: "custom" | "default"; effective: unknown; base: unknown };

export async function describePlatformTemplate(templateKey: string, variant: string): Promise<PlatformTemplateDescription | null> {
  const fam = TEMPLATE_FAMILIES[templateKey];
  if (!fam || !fam.variants.includes(variant)) return null;
  const codeDefault = fam.defaultFor(variant);
  const raw = await getPlatformRow(templateKey, variant);
  if (raw == null) return { source: "default", effective: codeDefault, base: codeDefault };
  return { source: "custom", effective: fam.coalesce(variant, raw), base: codeDefault };
}

export async function savePlatformTemplate(templateKey: string, variant: string, rawContent: unknown, editorId: string): Promise<{ ok: boolean }> {
  const fam = TEMPLATE_FAMILIES[templateKey];
  if (!fam || !fam.variants.includes(variant)) return { ok: false };
  const content = fam.validate(variant, rawContent);
  if (!content) return { ok: false };
  await prisma.platformEmailTemplate.upsert({
    where: { templateKey_variant: { templateKey, variant } },
    create: { templateKey, variant, content: content as never, updatedById: editorId },
    update: { content: content as never, updatedById: editorId },
  });
  return { ok: true };
}

export async function resetPlatformTemplate(templateKey: string, variant: string): Promise<{ ok: boolean }> {
  const fam = TEMPLATE_FAMILIES[templateKey];
  if (!fam || !fam.variants.includes(variant)) return { ok: false };
  await prisma.platformEmailTemplate.deleteMany({ where: { templateKey, variant } });
  return { ok: true };
}

export async function saveTemplate(
  agencyId: string,
  templateKey: string,
  variant: string,
  rawContent: unknown,
  editor: Editor,
  db: TemplateDb = prisma,
): Promise<{ ok: boolean }> {
  const fam = TEMPLATE_FAMILIES[templateKey];
  if (!fam || !fam.variants.includes(variant)) return { ok: false };
  const content = fam.validate(variant, rawContent);
  if (!content) return { ok: false };
  await db.agencyEmailTemplate.upsert({
    where: { agencyId_templateKey_variant: { agencyId, templateKey, variant } },
    create: { agencyId, templateKey, variant, content: content as never, updatedById: editor.id },
    update: { content: content as never, updatedById: editor.id },
  });
  await recordAgencyEmailEdit({ agencyId, kind: "template", editKey: templateKey, variant, action: "save", contentSnapshot: content, editor }, db);
  return { ok: true };
}

export async function resetTemplate(agencyId: string, templateKey: string, variant: string, editor: Editor, db: TemplateDb = prisma): Promise<{ ok: boolean }> {
  const fam = TEMPLATE_FAMILIES[templateKey];
  if (!fam || !fam.variants.includes(variant)) return { ok: false };
  await db.agencyEmailTemplate.deleteMany({ where: { agencyId, templateKey, variant } });
  await recordAgencyEmailEdit({ agencyId, kind: "template", editKey: templateKey, variant, action: "reset", contentSnapshot: null, editor }, db);
  return { ok: true };
}

// ─── Audit ────────────────────────────────────────────────────────────────────

/** Append-only audit row for any agency email-copy edit (milestone or template). */
export async function recordAgencyEmailEdit(params: {
  agencyId: string;
  kind: "milestone" | "template";
  editKey: string;
  variant: string;
  action: "save" | "reset";
  contentSnapshot: unknown | null;
  editor: Editor;
}, db: TemplateDb = prisma): Promise<void> {
  await db.agencyEmailEdit
    .create({
      data: {
        agencyId: params.agencyId,
        kind: params.kind,
        editKey: params.editKey,
        variant: params.variant,
        action: params.action,
        contentSnapshot: (params.contentSnapshot ?? undefined) as never,
        editedById: params.editor.id,
        editedByName: params.editor.name,
        editedByEmail: params.editor.email,
      },
    })
    .catch(() => {
      // Audit is best-effort: a logging failure must never block the actual save.
    });
}
