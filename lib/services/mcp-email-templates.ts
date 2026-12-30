import "server-only";
import type { Prisma, EmailTemplate } from "@prisma/client";
import type { Session } from "next-auth";
import { parseFragment, type DefaultTreeAdapterMap } from "parse5";
import { isHtmlEmpty, textToHtml } from "@/lib/chase/rich-text";
import { templateVisibilityWhere, canViewTemplate, canEditTemplate, canManageCompanyTemplates,
  getTemplateCompany } from "@/lib/email/templates/access";
import { isTemplateVarKey, varTokenHtml, TEMPLATE_VAR_KEYS, type TemplateVarValues } from "@/lib/email/templates/variables";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import type { AccountPlan, TemplateChange } from "@/lib/mcp/actions/account-requests";

type Tx = Prisma.TransactionClient;
type Scope = "personal" | "company";

// Plain text in, with only TSP's own variable names turned into token spans.
// The assistant cannot introduce HTML attributes, links, tracking or images.
function compose(message: string) {
  const html = textToHtml(message.trim()).replace(/\{\{([^{}]*)\}\}/g, (_, key: string) => {
    if (!isTemplateVarKey(key)) throw new Error();
    return varTokenHtml(key);
  });
  if (/\{\{|\}\}/.test(html) || isHtmlEmpty(html)) throw new Error();
  return html;
}

// Read existing rich templates as text. Only native data-token spans are
// resolved. Attribute values, private assets and markup never reach the client.
function wording(html: string, values?: TemplateVarValues) {
  const missing = new Set<string>();
  const variables = new Set<string>();
  let formatted = false;
  const visit = (node: DefaultTreeAdapterMap["childNode"]): string => {
    if ("value" in node) return node.value;
    if (!("tagName" in node)) return "";
    const tag = node.tagName;
    const key = node.attrs.find(a => a.name === "data-token")?.value;
    if (key && isTemplateVarKey(key)) {
      variables.add(key);
      if (values) {
        const replacement = values[key];
        if (replacement?.trim()) return replacement;
        missing.add(key);
      }
      return "{{" + key + "}}";
    }
    if (!["p", "br"].includes(tag) || node.attrs.length) formatted = true;
    if (["style", "script", "noscript", "template"].includes(tag)) return "";
    if (tag === "br") return "\n";
    const content = node.childNodes.map(visit).join("");
    return tag === "p" ? content + "\n\n" : ["li", "div", "tr"].includes(tag) ? content + "\n" : content;
  };
  const message = parseFragment(html).childNodes.map(visit).join("").trim();
  return { message, variables: [...variables], missing: [...missing], formatted };
}

function rules(session: Session, scope: Scope) {
  const company = getTemplateCompany(session);
  if (!company || (company.kind === "business" && !progressionBusinessesEnabled()) ||
      (scope === "company" && !canManageCompanyTemplates(session))) throw new Error();
  const ownership = company.kind === "agency"
    ? { agencyId: company.agencyId, progressionBusinessId: null }
    : { agencyId: null, progressionBusinessId: company.progressionBusinessId };
  const where: Prisma.EmailTemplateWhereInput = { AND: [templateVisibilityWhere(session),
    ...(scope === "company" ? [{ ...ownership, scope: "company" as const }] : [])] };
  return { where, ownership };
}

export async function readTemplates(db: Tx, session: Session, scope: Scope, options: {
  templateRef?: string; offset?: number; query?: string;
}, values?: TemplateVarValues) {
  const { where } = rules(session, scope);
  const summary = (t: Omit<EmailTemplate, "body">) => ({
    templateRef: t.id, scope: t.scope, name: t.name, description: t.description, subject: t.subject,
    mine: t.createdByUserId === session.user.id, canEdit: canEditTemplate(session, t),
    updatedAt: t.updatedAt.toISOString(),
  });
  if (options.templateRef) {
    const template = await db.emailTemplate.findFirstOrThrow({ where: { ...where, id: options.templateRef } });
    if (!canViewTemplate(session, template)) throw new Error();
    return { template: { ...summary(template), ...wording(template.body, values), filePreview: !!values } };
  }
  if (values) throw new Error();
  const offset = options.offset ?? 0;
  const filter: Prisma.EmailTemplateWhereInput = options.query ? { ...where, OR: [
    { name: { contains: options.query, mode: "insensitive" } },
    { description: { contains: options.query, mode: "insensitive" } },
    { subject: { contains: options.query, mode: "insensitive" } },
  ] } : where;
  const rows = await db.emailTemplate.findMany({ where: filter, orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    skip: offset, take: 26, omit: { body: true } });
  return { templates: rows.slice(0, 25).map(summary), nextOffset: rows.length > 25 ? offset + 25 : null,
    variables: TEMPLATE_VAR_KEYS };
}

export async function templatePlan(db: Tx, session: Session, scope: Scope, change: TemplateChange,
  personalAccess: boolean): Promise<AccountPlan> {
  const move = change.operation === "templateVisibility";
  const duplicate = change.operation === "duplicateTemplate";
  const remove = change.operation === "removeTemplate";
  if ((move && (scope !== "company" || !personalAccess || !canManageCompanyTemplates(session))) ||
      (duplicate && scope !== "personal")) throw new Error();
  const { where, ownership } = rules(session, move ? "personal" : scope);
  const original = change.templateRef
    ? await db.emailTemplate.findFirstOrThrow({ where: { ...where, id: change.templateRef } }) : null;
  if (original && (!canViewTemplate(session, original) || (!duplicate && !canEditTemplate(session, original)) ||
      (!duplicate && !move && original.scope !== scope))) throw new Error();
  const target = move ? change.visibility : scope;
  if (move && (!original || original.scope === target || original.agencyId !== ownership.agencyId ||
      original.progressionBusinessId !== ownership.progressionBusinessId)) throw new Error();
  if (!original && change.operation !== "saveTemplate") throw new Error();

  const edit = change.operation === "saveTemplate" ? change : undefined;
  const name = duplicate ? ("Copy of " + original!.name).slice(0, 120) : edit?.name ?? original?.name;
  const body = edit?.message !== undefined ? compose(edit.message) : original?.body;
  if (!name || !body || (!remove && !duplicate && isHtmlEmpty(body))) throw new Error();
  const description = edit?.description === undefined ? original?.description ?? null : edit.description || null;
  const subject = edit?.subject === undefined ? original?.subject ?? null : edit.subject || null;
  const fields = { name, body, subject, description, scope: target };
  if (edit && original && original.name === name && original.body === body &&
      original.description === description && original.subject === subject) throw new Error();
  const view = wording(body);
  const team = target === "company";
  const audience = team ? "Whole company" : move && original?.createdByUserId !== session.user.id
    ? "Original creator only" : "Only you";
  const effect = remove ? "Remove this template. Sent messages stay unchanged."
    : duplicate ? "Create a personal copy. Keep the original and its formatting."
    : move ? "Change visibility. The original creator keeps ownership."
    : edit?.message && original ? "Replace the message and its formatting with the wording below."
    : "Save this reusable email template.";
  // The visibility review must include all markup that would become shared,
  // even links or formatting omitted from the assistant's text-only view.
  const fullReview = move && view.formatted;
  return {
    heading: remove ? "Remove an email template" : duplicate ? "Copy an email template"
      : move ? "Change who can use an email template" : "Save an email template",
    rows: [
      ...(original ? [{ label: "Current template", value: original.name },
        { label: "Current access", value: original.scope === "company" ? "Whole company" : "Only you" }] : []),
      { label: "Name", value: name }, { label: "Access", value: audience },
      { label: "Description", value: description ?? "None" }, { label: "Subject", value: subject ?? "None" },
      { label: "Effect", value: effect + " No email will be sent." },
    ],
    state: { original, target, ownership },
    body: fullReview ? "Review the full stored message below.\n" + body : view.message,
    bodyLabel: fullReview ? "Stored message including formatting" : "Template wording",
    apply: async () => {
      const paths: [string][] = [[session.user.progressionBusinessId ?
        "/agent/settings/email-templates" : "/agent/account/email-templates"]];
      if (remove) {
        const result = await db.emailTemplate.deleteMany({ where: { ...where, id: original!.id, updatedAt: original!.updatedAt } });
        if (result.count !== 1) throw new Error();
        return { paths };
      }
      if (original && !duplicate) {
        const result = await db.emailTemplate.updateMany({ where: { ...where, id: original.id, updatedAt: original.updatedAt }, data: fields });
        if (result.count !== 1) throw new Error();
        return { paths, templateRef: original.id };
      }
      const row = await db.emailTemplate.create({ data: { ...ownership, ...fields,
        createdByUserId: session.user.id, createdByName: session.user.name ?? null }, select: { id: true } });
      return { paths, templateRef: row.id };
    },
  };
}
