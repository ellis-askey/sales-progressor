import "server-only";
import type { Prisma } from "@prisma/client";
import type { Membership } from "@/lib/mcp/oauth/permissions";
import type { AccountPlan, WordingChange, WordingTarget } from "@/lib/mcp/actions/account-requests";
import { hashPayload } from "@/lib/mcp/actions/approval";
import { safeActivityInput } from "@/lib/mcp/secure-copy";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import {
  describeTemplate, describeBusinessTemplate, saveTemplate, resetTemplate, saveBusinessTemplate,
  resetBusinessTemplate, recordAgencyEmailEdit, TEMPLATE_FAMILIES,
} from "@/lib/agency-email/templates";
import { buildStepList } from "@/lib/milestone-emails/steps";
import { renderPreview } from "@/lib/milestone-emails/preview";
import { getMilestoneCopy, type RecipientEmailCopy } from "@/lib/portal-copy";
import { getOverridesForCode, pickBest, toCopy, type OverrideRow } from "./milestone-copy-overrides";

type Tx = Prisma.TransactionClient;
type Operator = Membership & { id: string };
type Template = Extract<WordingTarget, { kind: "template" }>;
type Step = Extract<WordingTarget, { kind: "step" }>;
type Fields = Record<string, string | string[] | null>;
type Edits = Extract<WordingChange["edit"], { type: "save" }>;
const names: Record<Template["templateKey"], string> = {
  completion_pack: "Contracts exchanged", post_completion: "Post-completion", exchange_day_client: "Exchange day",
  client_chase: "Chase reminder", weekly_update: "Weekly update", portal_invite: "Portal invite", onward_nudge: "Onward or related move",
};
const variants: Record<string, string> = {
  vendor: "Sellers", purchaser: "Buyers", morning: "Morning update for clients", authority: "Authority reminder for clients",
  default: "Buyers and sellers", onward_setup: "Sellers adding a purchase", onward_update: "Sellers updating a purchase",
  related_setup: "Buyers adding a sale", related_update: "Buyers updating a sale",
};
const notes: Partial<Record<Template["templateKey"], string>> = {
  post_completion: "TSP saves this wording. Automatic delivery is currently off for this email.",
  weekly_update: "The weekly report is written separately. Guidance affects its tone. Empty fields use the usual behaviour.",
  client_chase: "TSP still builds the list of outstanding steps. Leave the subject empty for the usual choice.",
  onward_nudge: "Empty fields use TSP’s built-in wording.",
};
const labels: Record<string, string> = {
  subject: "Subject", opening: "Opening", bullets: "Checklist", paragraphs: "Paragraphs", intro: "Introduction",
  closing: "Closing", outro: "Closing", toneGuidance: "Tone guidance", lead: "Opening", body: "Message", cta: "Button",
  headline: "Headline", note: "Note", heroLabel: "Heading", whatHappened: "What happened", whatNext: "What happens next", action: "Button",
};
const effect = "Applies to future email preparation. This does not send an email or change any schedules.";
const steps = () => buildStepList().map(s => ({ ...s, sides: s.sides.filter(x => x === "vendor" || x === "purchaser") }))
  .filter(s => s.sides.length);

function scope(me: Operator) {
  if (me.role === "director" && me.agencyId && !me.progressionBusinessId)
    return { agencyId: me.agencyId, progressionBusinessId: null };
  if (me.role === "sales_progressor" && me.progressionBusinessRole === "owner" &&
      me.progressionBusinessId && !me.agencyId && progressionBusinessesEnabled())
    return { agencyId: null, progressionBusinessId: me.progressionBusinessId };
  throw new Error();
}
type Scope = ReturnType<typeof scope>;
async function editor(db: Tx, me: Operator) {
  const row = await db.user.findFirstOrThrow({ where: { ...scope(me), id: me.id, deactivatedAt: null },
    select: { id: true, name: true, email: true } });
  return { id: row.id, name: row.name ?? "", email: row.email ?? "" };
}

// Restrict the editor to the existing fields. Never pass stored HTML, bearer
// links, private details, multiline headers or invisible direction overrides.
function checked(raw: unknown): Fields {
  const fields = raw as Fields;
  if (JSON.stringify(fields).length > 24000) throw new Error();
  for (const [key, value] of Object.entries(fields)) {
    if (!Object.hasOwn(labels, key)) throw new Error();
    if (value === null && (key === "action" || key === "whatNext")) continue;
    for (const item of Array.isArray(value) ? value : [value]) {
      if (typeof item !== "string" || !safeActivityInput(item) || /[<>\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(item) ||
          (key === "subject" && /[\r\n\u2028\u2029]/.test(item))) throw new Error();
    }
  }
  return fields;
}

function editFields(before: Fields, edit: Edits) {
  const next = { ...before };
  const seen = new Set<string>();
  for (const { field, value } of edit.fields) {
    if (!Object.hasOwn(before, field) || seen.has(field) || Array.isArray(before[field]) !== Array.isArray(value)) throw new Error();
    seen.add(field);
    next[field] = value;
  }
  return checked(next);
}

function reviewRows(fields: Fields, label: string) {
  return Object.entries(fields).map(([key, value]) => ({
    label: label + " · " + labels[key],
    value: Array.isArray(value) ? value.map((v, i) => (i + 1) + ". " + v).join("\n") : value || "No custom text",
  }));
}

async function templateState(db: Tx, tenant: Scope, target: Template) {
  const { templateKey, variant } = target;
  const family = TEMPLATE_FAMILIES[templateKey];
  if (!Object.hasOwn(names, templateKey) || !family.variants.includes(variant) || !Object.hasOwn(variants, variant)) throw new Error();
  const desc = tenant.agencyId
    ? await describeTemplate(tenant.agencyId, templateKey, variant, db)
    : await describeBusinessTemplate(tenant.progressionBusinessId!, templateKey, variant, db);
  if (!desc) throw new Error();
  const select = { updatedAt: true };
  const key = { templateKey, variant };
  const revision = tenant.agencyId
    ? await db.agencyEmailTemplate.findFirst({ where: { agencyId: tenant.agencyId, ...key }, select })
    : await db.businessEmailTemplate.findFirst({ where: { progressionBusinessId: tenant.progressionBusinessId!, ...key }, select });
  const platform = await db.platformEmailTemplate.findFirst({ where: key, select });
  const state = { wording: target, title: names[templateKey], audience: variants[variant], customised: desc.source === "agency",
    effective: checked(desc.effective), resetTo: checked(desc.base), note: notes[templateKey] ?? effect };
  return { ...state, version: hashPayload({ tenant, state, revision, platform }) };
}

async function templatePlan(db: Tx, me: Operator, tenant: Scope, target: Template, change: WordingChange): Promise<AccountPlan> {
  const current = await templateState(db, tenant, target);
  if (change.version !== current.version) throw new Error();
  const { templateKey, variant } = target;
  const family = TEMPLATE_FAMILIES[templateKey];
  const reset = change.edit.type === "reset";
  const raw = change.edit.type === "save" ? family.validate(variant, editFields(current.effective, change.edit)) : null;
  if (reset ? !current.customised : !raw) throw new Error();
  const next = reset ? current.resetTo : checked(family.coalesce(variant, raw));
  if (!reset && hashPayload(current.effective) === hashPayload(next)) throw new Error();
  const author = await editor(db, me);
  return {
    heading: reset ? "Reset this automated email" : "Save this automated email",
    state: { current, next, author },
    rows: [
      { label: "Email", value: current.title }, { label: "For", value: current.audience },
      { label: "Effect", value: effect }, ...(notes[templateKey] ? [{ label: "Details", value: current.note }] : []),
      ...reviewRows(current.effective, "Now"), ...reviewRows(next, reset ? "After reset" : "After saving"),
    ],
    async apply() {
      const saved = tenant.agencyId
        ? reset ? await resetTemplate(tenant.agencyId, templateKey, variant, author, db)
          : await saveTemplate(tenant.agencyId, templateKey, variant, raw, author, db)
        : reset ? await resetBusinessTemplate(tenant.progressionBusinessId!, templateKey, variant, db)
          : await saveBusinessTemplate(tenant.progressionBusinessId!, templateKey, variant, raw, me.id, db);
      if (!saved.ok) throw new Error();
      return {};
    },
  };
}

const custom = (r: OverrideRow) => r.agencyId !== null || r.progressionBusinessId !== null;
function cell(rows: OverrideRow[], target: Step, base: RecipientEmailCopy) {
  const best = pickBest(rows, target.side, target);
  const effective = best ? toCopy(best) : base;
  const matched = best && custom(best) ? { tenure: best.tenure, method: best.purchaseType } : null;
  return { effective: checked(effective), matched, preview: renderPreview(effective, target.code, target) };
}

// TSP saves one any/any version, even though the example is one scenario.
// Reset removes the matching local row. A less specific local version can
// still take precedence over the platform default afterwards.
async function stepState(db: Tx, tenant: Scope, target: Step) {
  const { code, side } = target;
  const step = steps().find(s => s.code === code && s.sides.includes(side));
  if (!step || (step.leaseholdOnly && target.tenure === "freehold") || (step.mortgageOnly && target.method === "cash")) throw new Error();
  const base = getMilestoneCopy(code).emailCopy?.[side];
  if (!base) throw new Error();
  const cases = (["freehold", "leasehold"] as const).flatMap(tenure =>
    (["mortgage", "cash"] as const).map(method => ({ ...target, tenure, method })))
    .filter(c => !(step.leaseholdOnly && c.tenure === "freehold") && !(step.mortgageOnly && c.method === "cash"));
  const rows = (await getOverridesForCode(code, tenant, db)).filter(r => r.side === side);
  const mine = rows.filter(custom);
  if (new Set(mine.map(r => r.tenure + "/" + r.purchaseType)).size !== mine.length) throw new Error();
  const best = pickBest(mine, side, target);
  const effective = cell(rows, target, base);
  const view = {
    wording: target, title: step.label, audience: variants[side], ...effective, customised: !!best,
    defaultText: cell(rows.filter(r => !custom(r)), target, base).effective,
    resetTo: best ? cell(rows.filter(r => r !== best), target, base).effective : null,
    note: "Example only. Saving replaces the general wording for this step and recipient. More specific versions still apply. Reset removes only the matched version.",
  };
  const revision = rows.map(hashPayload).sort();
  return { cases, best, base, rows, current: { ...view, version: hashPayload({ tenant, view, revision }) } };
}

function stepCopy(before: Fields, edit: Edits): RecipientEmailCopy {
  const next = editFields(before, edit);
  function text(key: string) {
    const value = next[key];
    if (typeof value !== "string" || !value.trim()) throw new Error();
    return value;
  }
  const optional = (key: string) => typeof next[key] === "string" && next[key].trim() ? next[key] : null;
  return { subject: text("subject"), heroLabel: text("heroLabel"), opening: text("opening"),
    whatHappened: text("whatHappened"), whatNext: optional("whatNext"), action: optional("action") };
}

async function stepPlan(db: Tx, me: Operator, tenant: Scope, target: Step, change: WordingChange): Promise<AccountPlan> {
  const { current, cases, best, base, rows } = await stepState(db, tenant, target);
  if (change.version !== current.version) throw new Error();
  const { code, side } = target;
  const copy = change.edit.type === "save" ? stepCopy(current.effective, change.edit) : null;
  if (!copy && !best) throw new Error();
  const tenure = copy ? "any" : best!.tenure;
  const purchaseType = copy ? "any" : best!.purchaseType;
  const key = { ...tenant, code, side, tenure, purchaseType };
  const existing = rows.find(r => custom(r) && r.tenure === tenure && r.purchaseType === purchaseType);
  const remaining = rows.filter(r => r !== existing);
  const replacement = copy && { ...key, ...copy, updatedAt: new Date(0) };
  const proposed = replacement ? [...remaining, replacement] : remaining;
  const comparisons: AccountPlan["rows"] = [];
  const groups = new Map<string, { names: string[]; before: Fields; after: Fields }>();
  const unchanged: string[] = [];
  for (const scenario of cases) {
    const name = scenario.tenure + " " + scenario.method;
    const winner = (list: OverrideRow[]) => pickBest(list, side, scenario);
    if (copy ? winner(proposed) !== replacement : winner(rows) !== existing) {
      unchanged.push(name);
      continue;
    }
    const before = cell(rows, scenario, base).effective;
    const after = cell(proposed, scenario, base).effective;
    const group = hashPayload({ before, after });
    const entry = groups.get(group) ?? { names: [], before, after };
    entry.names.push(name);
    groups.set(group, entry);
  }
  if (!groups.size || (copy && [...groups.values()].every(g => hashPayload(g.before) === hashPayload(g.after)))) throw new Error();
  for (const { names, before, after } of groups.values()) {
    comparisons.push({ label: "Affects", value: names.join(", ") },
      ...reviewRows(before, "Now"), ...reviewRows(after, copy ? "After saving" : "After reset"));
  }
  const author = await editor(db, me);
  return {
    heading: copy ? "Save this step update" : "Reset this step update",
    state: { current, key, author, comparisons },
    rows: [
      { label: "Step", value: current.title + " (" + code + ")" }, { label: "For", value: current.audience },
      { label: "Version", value: (tenure === "any" ? "All tenures" : tenure) + " · " + (purchaseType === "any" ? "all funding" : purchaseType) },
      { label: "Effect", value: effect },
      ...(unchanged.length ? [{ label: "Unchanged", value: unchanged.join(", ") }] : []), ...comparisons,
    ],
    async apply() {
      const model = db.milestoneEmailOverride;
      if (existing) {
        const where = { ...key, updatedAt: existing.updatedAt };
        const result = copy
          ? await model.updateMany({ where, data: { ...copy, updatedById: me.id } })
          : await model.deleteMany({ where });
        if (result.count !== 1) throw new Error();
      } else {
        if (!copy) throw new Error();
        await model.create({ data: { ...key, ...copy, updatedById: me.id } });
      }
      if (tenant.agencyId) await recordAgencyEmailEdit({
        agencyId: tenant.agencyId, kind: "milestone", editKey: code,
        variant: [side, tenure, purchaseType].join(" · "), action: copy ? "save" : "reset",
        contentSnapshot: copy, editor: author,
      }, db);
      return {};
    },
  };
}

export async function readAutomatedWording(db: Tx, me: Operator, target?: WordingTarget) {
  const tenant = scope(me);
  if (!target) return {
    templates: (Object.keys(names) as Template["templateKey"][]).map(templateKey => ({
      templateKey, title: names[templateKey], variants: TEMPLATE_FAMILIES[templateKey].variants, note: notes[templateKey] ?? effect,
    })),
    steps: steps(), note: "Vendor means seller and purchaser means buyer. Choose a listed step and case or a template and variant. Keep private details and links in TSP.",
  };
  return { automatedWording: target.kind === "template" ? await templateState(db, tenant, target)
    : (await stepState(db, tenant, target)).current };
}

export async function wordingPlan(db: Tx, me: Operator, change: WordingChange): Promise<AccountPlan> {
  const tenant = scope(me);
  return change.wording.kind === "template" ? templatePlan(db, me, tenant, change.wording, change)
    : stepPlan(db, me, tenant, change.wording, change);
}
