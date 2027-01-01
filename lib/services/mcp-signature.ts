import "server-only";
import type { EmailSignatureMode, Prisma } from "@prisma/client";
import { parseFragment, type DefaultTreeAdapterMap } from "parse5";
import { textToHtml } from "@/lib/chase/rich-text";
import { extractFirstName } from "@/lib/contacts/displayName";
import { isNonDeliverableRecipient, isSuppressed, sendEmail } from "@/lib/email";
import { resolveAgencySender } from "@/lib/email/agency-sender";
import { renderClientSignoff } from "@/lib/email/client-signoff";
import { MAX_SIGNATURE_HTML, sanitizeSignatureHtml } from "@/lib/email/sanitize-signature";
import { normalizeSignOff, shouldAddSignOff, SIGN_OFF_CHOICES } from "@/lib/email/sign-off";
import { resolveEmailSignature } from "@/lib/email/signature";
import { normalizeBySource } from "@/lib/email/signature-source";
import { clientSignatureTest, londonGreeting, personalSignatureTest } from "@/lib/email/signature-test";
import type { AccountPlan, SignatureChange } from "@/lib/mcp/actions/account-requests";
import { hashPayload } from "@/lib/mcp/actions/approval";
import type { Membership } from "@/lib/mcp/oauth/permissions";
import { activityCopy, safeActivityInput } from "@/lib/mcp/secure-copy";
import { prisma } from "@/lib/prisma";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import { getAgencyLogoUrl, getSignatureImageUrl } from "@/lib/supabase-storage";
import { agencyLogoHeaderHtml } from "@/lib/email/logo-header";
import { buildInHouseSignoff } from "@/lib/email/in-house-signoff";
import { buildSignatureStyleOptions } from "@/lib/email/signature-options";
import type { LogoScale, LogoAlign } from "@/lib/image/logo";
import { scopeOwnershipWhere } from "@/lib/security/access-scope";
import { currentSale, type SaleClient } from "./mcp-reviewed-sale";
import { getMcpDeliveryMode } from "./mcp-controls";

type Db = Prisma.TransactionClient;
type Actor = Membership & { id: string };

// Only text nodes. Neither image URLs, HTML attributes, inline data nor
// formatting code belong in an assistant response or persistent approval.
function words(html: string) {
  function visit(node: DefaultTreeAdapterMap["childNode"]): string {
    if ("value" in node) return node.value;
    if (!("tagName" in node) || ["img", "script", "style", "template", "svg", "noscript"].includes(node.tagName)) return "";
    const end = ["p", "br", "tr", "div", "li", "td"].includes(node.tagName) ? "\n" : "";
    return node.childNodes.map(visit).join("") + end;
  }
  const visible = parseFragment(html).childNodes.map(visit).join("").replace(/\s*\n\s*/g, "\n").trim();
  return activityCopy(visible).slice(0, 2000);
}

async function settings(db: Db, me: Actor, clientRef?: string) {
  if (clientRef && (!progressionBusinessesEnabled() || me.role !== "sales_progressor" ||
      me.agencyId || me.progressionBusinessRole !== "owner" || !me.progressionBusinessId)) throw new Error();
  const user = await db.user.findFirstOrThrow({
    where: { id: me.id, agencyId: me.agencyId, progressionBusinessId: me.progressionBusinessId, deactivatedAt: null },
    select: { email: true, name: true, phone: true, directMobile: true, emailSignOff: true, emailSignatureMode: true,
      emailSignatureImagePath: true, emailSignatureHtml: true,
      agency: { select: { name: true, logoPath: true, logoScale: true, logoTileColor: true, logoAlign: true } } },
  });
  const link = clientRef ? await db.progressionBusinessClient.findFirstOrThrow({
    where: { progressionBusinessId: me.progressionBusinessId!, agencyId: clientRef, removedAt: null },
    select: { id: true, agency: { select: { name: true } }, signatureMode: true,
      signatureHtml: true, signatureImagePath: true, signOff: true },
  }) : null;
  const mode = link ? link.signatureMode : user.emailSignatureMode;
  const image = getSignatureImageUrl(link ? link.signatureImagePath : user.emailSignatureImagePath);
  const custom = link ? link.signatureHtml : user.emailSignatureHtml;
  const phrase = normalizeSignOff(link ? link.signOff : user.emailSignOff);
  const identity = { name: user.name ?? "", company: link?.agency.name ?? "", phone: user.directMobile ?? user.phone };
  const render = async (requested: EmailSignatureMode, customHtml = custom, footer = false) => {
    if (link) {
      const result = renderClientSignoff({ mode: requested, imageUrl: image, customHtml, identity });
      return { ...result, mode: result.custom ? requested : "BASIC" as const, missing: [] as string[] };
    }
    const agency = user.agency ? { ...user.agency, name: footer ? null : user.agency.name } : null;
    return resolveEmailSignature({ userId: me.id, agency, fallbackName: user.name, override: { mode: requested, customHtml } }, db);
  };
  const current = await render(mode);
  const describe = (s: typeof current) => ({ effectiveMode: s.mode, missing: s.missing,
    addSignOff: shouldAddSignOff(s.html), wording: s.mode === "IMAGE" ? "Image kept in TSP" : words(s.html) });
  const available: EmailSignatureMode[] = ["BASIC"];
  if (image) available.push("IMAGE");
  if (custom?.trim()) available.push("CUSTOM");
  const label = activityCopy(link ? link.agency.name : user.name || "Your own profile");
  return { user, link, label, mode, phrase, image, custom, current, identity, render, describe, available,
    version: hashPayload({ me, user, link, current }) };
}

export async function readSignature(db: Db, me: Actor, clientRef?: string) {
  const s = await settings(db, me, clientRef);
  const choices = await Promise.all(s.available.map(async mode => s.describe(await s.render(mode))));
  return { signature: { for: s.label, savedMode: s.mode, signOff: s.phrase, phrases: SIGN_OFF_CHOICES,
    current: s.describe(s.current), choices, ...(clientRef ? {} : {
      templateFooter: { signOff: s.phrase, ...s.describe(await s.render(s.mode, s.custom, true)) } }),
    note: "Text preview only. Check layout, images and links in TSP. A file may use a different sign-off. Never add a second signature to the template." } };
}

// The Compose and Chase preview routes both prefer the file's client
// relationship. This is a read of one file, never a grant to manage a client.
export async function fileSignatures(db: Db, ctx: SaleClient, ref: string) {
  const { sale, who } = await currentSale(db, ctx, ref);
  const file = await db.propertyTransaction.findFirstOrThrow({
    where: { AND: [scopeOwnershipWhere(ctx.scope, ref), { progressionBusinessId: sale.progressionBusinessId }] },
    select: { agencyId: true, agency: { select: { name: true, logoPath: true, logoTileColor: true, logoScale: true, logoAlign: true } } },
  });
  const u = await db.user.findUniqueOrThrow({ where: { id: who.id },
    select: { name: true, phone: true, directMobile: true, emailSignOff: true, emailSignatureMode: true,
      emailSignatureImagePath: true, emailSignatureHtml: true } });
  const agency = file.agency;
  const personal = !sale.progressionBusinessId;
  if (!personal && !progressionBusinessesEnabled()) throw new Error();
  const link = !personal ? await db.progressionBusinessClient.findFirstOrThrow({
    where: { progressionBusinessId: sale.progressionBusinessId!, agencyId: file.agencyId, removedAt: null },
    select: { signatureMode: true, signatureHtml: true, signatureImagePath: true, signOff: true },
  }) : null;
  const signOff = normalizeSignOff(link ? link.signOff : u.emailSignOff);
  const savedMode = link ? link.signatureMode : u.emailSignatureMode;
  const imagePath = link ? link.signatureImagePath : u.emailSignatureImagePath;
  const customHtml = link ? link.signatureHtml : u.emailSignatureHtml;
  const { options, selected } = buildSignatureStyleOptions({ savedMode, hasLogo: !!agency?.logoPath,
    hasImage: !!imagePath, hasCustom: !!customHtml });
  const identity = { name: u.name ?? "", company: agency?.name ?? "", phone: u.directMobile ?? u.phone };
  const previews = await Promise.all(options.map(async ({ key: style, label }) => {
    const sig = link ? renderClientSignoff({ mode: savedMode, imageUrl: getSignatureImageUrl(imagePath),
      identity, style, customHtml, logoBandHtml: agencyLogoHeaderHtml({
        logoUrl: getAgencyLogoUrl(agency?.logoPath), tileColor: agency?.logoTileColor,
        scale: (agency?.logoScale ?? null) as LogoScale | null, align: (agency?.logoAlign ?? null) as LogoAlign | null,
      }) }) : await resolveEmailSignature({ userId: who.id, agency, signatureStyle: style }, db);
    return { style, label, wording: style === "image" ? "Image kept in TSP" : words(sig.html),
      addSignOff: shouldAddSignOff(sig.html), missing: "missing" in sig ? sig.missing : [] };
  }));
  const chase = { source: link ? "client" : "personal", signOff, selected, previews };
  const basic = !link && who.role === "sales_progressor" ? buildInHouseSignoff({
    name: identity.name, agency: identity.company, phone: identity.phone,
  }) : null;
  const compose = basic ? { source: "inhouse", signOff, selected: "basic", previews: [{
    style: "basic", label: "Basic", wording: words(basic.html), addSignOff: shouldAddSignOff(basic.html), missing: [],
  }] } : chase;
  return { saleRef: ref, compose, chase, note: "Text previews for this file. Check the layout and any image in TSP. No email sent." };
}

type Settings = Awaited<ReturnType<typeof settings>>;
async function testDetails(me: Actor, s: Settings) {
  const to = s.user.email;
  if (!to || !/^[^,;\s<>@]+@[^,;\s<>@]+$/.test(to)) throw new Error();
  const greeting = londonGreeting();
  const personFirstName = s.user.name ? extractFirstName(s.user.name) : undefined;
  const { from, replyTo } = await resolveAgencySender(s.link ? null : me.agencyId, personFirstName ? { personFirstName } : undefined);
  const copy = s.link ? clientSignatureTest(greeting, s.current, s.identity) : personalSignatureTest(greeting, s.current);
  const mail = { to, from, replyTo, ...copy, emailType: "signature_test" as const };
  const live = await getMcpDeliveryMode() === "live";
  return { mail, live, version: hashPayload({ settings: s.version, mail, live }) };
}

export async function finishSignatureTest(change: SignatureChange, expected: { version: string; live: boolean },
  reload: () => Promise<Actor>) {
  if (!expected.live) return "held" as const;
  const me = await reload();
  const s = await settings(prisma, me, change.operation === "clientSignature" ? change.clientRef : undefined);
  const { mail, live, version } = await testDetails(me, s);
  if (!live || expected.version !== version || change.option.type !== "sendTest" || isNonDeliverableRecipient(mail.to)) return "blocked" as const;
  const result = await sendEmail(mail);
  return isSuppressed(result) ? "suppressed" as const : result ? "accepted" as const : "unconfirmed" as const;
}

export async function signaturePlan(db: Db, me: Actor, change: SignatureChange): Promise<AccountPlan> {
  const clientRef = change.operation === "clientSignature" ? change.clientRef : undefined;
  const s = await settings(db, me, clientRef);
  const rows = [{ label: s.link ? "Client agency" : "Your profile", value: s.label },
    { label: "Current signature", value: s.current.mode }, { label: "Current sign-off", value: s.phrase }];
  const opt = change.option;
  if (opt.type === "sendTest") {
    const { mail, version, live } = await testDetails(me, s);
    rows.push({ label: "To your own account", value: mail.to }, { label: "From", value: mail.from },
      { label: "Subject", value: mail.subject },
      { label: "Delivery", value: live ? "One test email to you. No client email." : "Held. No email will leave TSP." });
    return { heading: "Test your saved signature?", rows, body: words(mail.html), bodyLabel: "Email text without images",
      state: version, apply: async () => ({ signatureTest: { version, live } }) };
  }
  let mode = s.mode;
  let custom = s.custom;
  let phrase = s.phrase;
  if (opt.type === "signOff") {
    if (normalizeSignOff(opt.phrase) !== opt.phrase || phrase === opt.phrase) throw new Error();
    phrase = opt.phrase;
  } else if (opt.type === "select") {
    if (!s.available.includes(opt.mode) || mode === opt.mode) throw new Error();
    mode = opt.mode;
  } else if (opt.type === "text") {
    if (!safeActivityInput(opt.text) || /[<>\u0000-\u0008\u000b-\u001f\u007f]/.test(opt.text)) throw new Error();
    mode = "CUSTOM";
    custom = normalizeBySource(sanitizeSignatureHtml(textToHtml(opt.text)), "other");
    if (!words(custom) || custom.length > MAX_SIGNATURE_HTML || (s.mode === mode && s.custom === custom)) throw new Error();
    rows.push({ label: "Custom signature", value: "Replace the saved custom wording and formatting with this text." });
  } else {
    if (!s.custom) throw new Error();
    custom = normalizeBySource(sanitizeSignatureHtml(s.custom), opt.source);
    if (!custom || custom === s.custom || custom.length > MAX_SIGNATURE_HTML || words(custom) !== words(s.custom)) throw new Error();
    rows.push({ label: "Format saved custom signature for", value: opt.source });
  }
  const rendered = await s.render(mode, custom);
  const preview = s.describe(rendered);
  rows.push({ label: "New signature", value: preview.effectiveMode }, { label: "New sign-off", value: phrase },
    { label: "Applies to", value: s.link ? "Future email using this client agency’s sign-off." : "Future email using your signature." },
    { label: "Delivery", value: "No email will be sent now." });
  if (!preview.addSignOff) rows.push({ label: "Sign-off", value: "This signature already includes a sign-off." });
  return { heading: s.link ? "Change the client sign-off?" : "Change your email signature?",
    rows, bodyLabel: "Signature text without images", body: preview.wording || "Check the signature in TSP.",
    state: { version: s.version, mode, phrase, custom: hashPayload(custom), rendered: hashPayload(rendered) },
    apply: async () => {
      if (s.link && clientRef) {
        const changed = await db.progressionBusinessClient.updateMany({
          where: { id: s.link.id, progressionBusinessId: me.progressionBusinessId!, agencyId: clientRef, removedAt: null },
          data: { ...(phrase !== s.phrase ? { signOff: phrase } : {}), ...(mode !== s.mode ? { signatureMode: mode } : {}),
            ...(custom !== s.custom ? { signatureHtml: custom } : {}) },
        });
        if (changed.count !== 1) throw new Error();
        return { paths: [["/agent/clients/" + clientRef]] };
      }
      if (clientRef || s.link) throw new Error();
      await db.user.update({ where: { id: me.id }, data: {
        ...(phrase !== s.phrase ? { emailSignOff: phrase } : {}), ...(mode !== s.mode ? { emailSignatureMode: mode } : {}),
        ...(custom !== s.custom ? { emailSignatureHtml: custom } : {}),
      } });
      return { paths: [["/agent/account/profile"], ["/agent", "layout"]] };
    } };
}
