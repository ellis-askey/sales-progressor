import "server-only";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { FileRefusal, fileReply } from "@/lib/mcp/actions/reviewed-file";
import { liveContacts } from "@/lib/mcp/repo/current-buyer";
import { resolveMcpIdentity } from "@/lib/mcp/oauth/identity";
import { aiEnabled } from "@/lib/ai/enabled";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { stepConfirmFileEmailsAllowed } from "@/lib/email/step-confirm-emails";
import { currentSale, reviewSaleChange, type SaleDb, type SaleClient, type SaleReview } from "./mcp-reviewed-sale";

const display = { showPortalKeyDates: true, showPortalProgressPercent: true, showPortalWelcomeSheet: true,
  showPortalCosts: true, aiExplainEmailEnabled: true } as const;
export const clientSetting = z.discriminatedUnion("type", [
  z.object({ type: z.literal("stepEmails"), enabled: z.boolean(),
    contactRef: z.string().min(1).max(128).optional().describe("Omit only to change the step confirmation switch for the entire file.") }).strict(),
  z.object({ type: z.literal("keyDates"), side: z.enum(["seller", "buyer"]),
    visibility: z.enum(["show", "hide", "inherit"]) }).strict(),
]);
type Choice = z.infer<typeof clientSetting>;
const denied = () => new FileRefusal("Check Client settings, the current people and who manages this sale in TSP.");
const sideName = (side: string) => side === "vendor" ? "seller" : "buyer";
const show = (v: boolean) => v ? "shown" : "hidden";
const on = (v: boolean) => v ? "On" : "Off";
const dateChoice = (override: boolean | null, fallback: boolean) => ({
  visibility: override === null ? "inherit" : override ? "show" : "hide",
  shown: override ?? fallback,
});

// Match the file header and Client settings controls, including the master
// switch that disables individual controls. No client-supplied ownership data.
async function settings(db: SaleDb, ctx: SaleClient, saleRef: string) {
  const { sale, who } = await currentSale(db, ctx, saleRef);
  if (who.role !== "sales_progressor" && sale.serviceType !== "self_managed") throw denied();
  const state = await db.propertyTransaction.findUniqueOrThrow({ where: { id: sale.id }, select: {
    suppressPortalConfirmEmails: true, suppressPortalConfirmEmailsSetAt: true,
    portalKeyDatesOverrideVendor: true, portalKeyDatesOverridePurchaser: true, portalKeyDatesOverrideSetAt: true,
    agency: { select: { ...display, stepConfirmEmailsEnabled: true } },
    progressionBusiness: { select: display },
    clientEmailsPaused: true, enquiryChasePaused: true,
    vendorSolicitorEmailsPaused: true, purchaserSolicitorEmailsPaused: true,
    vendorSolicitorFirm: { select: { name: true } }, purchaserSolicitorFirm: { select: { name: true } },
    contacts: {
      where: { email: { not: null }, roleType: { in: ["vendor", "purchaser"] }, ...liveContacts(sale.activeBuyerRoundId) },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, name: true, roleType: true, buyerRoundId: true, email: true, emailsPausedAt: true,
        stepConfirmPausedAt: true, unsubscribedAt: true, emailBouncedAt: true },
    },
  } });
  // The drawer labels inheritance with the agency default. The client portal
  // resolves it from the managing business when there is one. Retain both.
  const agencyDefault = state.agency?.showPortalKeyDates ?? true;
  const fromBusiness = !!sale.progressionBusinessId;
  const portalDefault = fromBusiness ? state.progressionBusiness?.showPortalKeyDates ?? true : agencyDefault;
  const fileAllowed = stepConfirmFileEmailsAllowed(state);
  const defaults = fromBusiness ? state.progressionBusiness : state.agency;
  // These are the portal rules, not a claim that a particular client has
  // already opened a card, or that a milestone is complete.
  const portal = {
    managedBy: fromBusiness ? "progression_business" : "agency",
    buyerCosts: defaults?.showPortalCosts ?? true,
    progressFigure: defaults?.showPortalProgressPercent ?? true,
    firstVisitWelcome: defaults?.showPortalWelcomeSheet ?? true,
    emailExplanation: !!((defaults?.aiExplainEmailEnabled ?? true) && await aiEnabled()),
    appliesWhen: "Costs are for buyers with a recorded price before completion. The welcome is for a first visit. The percentage is on Progress. Email explanations stop at completion. See keyDates for each side.",
  };
  const result = {
    saleRef, status: sale.status, serviceType: sale.serviceType, portal,
    stepEmails: { fileEnabled: !state.suppressPortalConfirmEmails, agencyEnabled: state.agency?.stepConfirmEmailsEnabled !== false,
      fileAndAgencyAllow: fileAllowed },
    keyDates: { agencyDefault, portalDefault, defaultFrom: fromBusiness ? "progression_business" : "agency",
      seller: dateChoice(state.portalKeyDatesOverrideVendor, portalDefault),
      buyer: dateChoice(state.portalKeyDatesOverridePurchaser, portalDefault) },
    contacts: state.contacts.map(c => ({ contactRef: c.id, name: c.name, side: sideName(c.roleType),
      stepEmailsEnabled: !c.stepConfirmPausedAt, chasesPaused: !!c.emailsPausedAt,
      stepEmailBlock: !fileAllowed ? "file_or_agency" : c.stepConfirmPausedAt ? "contact" :
        !c.email || c.unsubscribedAt || c.emailBouncedAt ? "address_unavailable" :
        ["withdrawn", "completed"].includes(sale.status) ? "file_status" : null })),
    chases: { clientEmailsPaused: state.clientEmailsPaused, enquiryChasePaused: state.enquiryChasePaused,
      sellerSolicitor: state.vendorSolicitorFirm && { name: state.vendorSolicitorFirm.name, paused: state.vendorSolicitorEmailsPaused },
      buyerSolicitor: state.purchaserSolicitorFirm && { name: state.purchaserSolicitorFirm.name, paused: state.purchaserSolicitorEmailsPaused } },
  };
  return { result, sale, state };
}

export async function readClientSettings(mcp: McpPrisma, actorId: string, saleRef: string) {
  const who = await mcp.readIdentity(actorId);
  if (!who) return null;
  const live = await resolveMcpIdentity(mcp, actorId, who.sessionVersion);
  try {
    return (await settings(prisma, { ...live, mcp }, saleRef)).result;
  } catch (e) {
    if (e instanceof FileRefusal) return null;
    throw e;
  }
}

async function plan(db: SaleDb, ctx: SaleClient, saleRef: string, choice: Choice): Promise<SaleReview> {
  const { sale, state, result } = await settings(db, ctx, saleRef);
  const rows = [{ label: "Property", value: sale.propertyAddress }];
  const snapshot = { sale, state };
  const userId = ctx.actor.userId;
  const resultAfter = async () => ({ note: "Saved in Client settings. Check the current switches below.",
    result: { changed: true, settings: (await settings(db, ctx, saleRef)).result } });
  if (choice.type === "keyDates") {
    const vendor = choice.side === "seller";
    const dates = result.keyDates;
    const was = dates[choice.side];
    if (was.visibility === choice.visibility) throw new FileRefusal("That side already has this key dates setting.");
    const next = choice.visibility === "inherit" ? null : choice.visibility === "show";
    const label = (value: boolean) => show(value) + " on the " + choice.side + " portal";
    rows.push({ label: "Current", value: was.visibility + " · " + label(was.shown) },
      { label: "New", value: choice.visibility + " · " + label(next ?? dates.portalDefault) },
      { label: "Agency default", value: show(dates.agencyDefault) });
    if (dates.defaultFrom === "progression_business") {
      rows.push({ label: "Default used by this portal", value: "Progression business · " + show(dates.portalDefault) });
    }
    return {
      heading: "Change key dates for the " + choice.side, rows, state: snapshot,
      body: "Changes the key dates card for this side only. The other side and the actual dates stay the same.",
      async save() {
        await db.propertyTransaction.update({ where: { id: saleRef }, data: {
          ...(vendor ? { portalKeyDatesOverrideVendor: next } : { portalKeyDatesOverridePurchaser: next }),
          portalKeyDatesOverrideSetAt: new Date(), portalKeyDatesOverrideSetById: userId,
        } });
        return resultAfter();
      },
    };
  }
  const contact = state.contacts.find(c => c.id === choice.contactRef);
  if (choice.contactRef && (!contact || state.suppressPortalConfirmEmails)) throw denied();
  const prior = contact ? !contact.stepConfirmPausedAt : !state.suppressPortalConfirmEmails;
  if (prior === choice.enabled) throw new FileRefusal("That step confirmation switch already has this setting.");
  rows.push({ label: "Applies to", value: contact
    ? [contact.name, sideName(contact.roleType), contact.email].join(" · ") : "All buyers and sellers on this sale" },
    { label: "Step confirmation emails", value: on(prior) + " to " + on(choice.enabled) },
    { label: "Agency switch", value: on(result.stepEmails.agencyEnabled) });
  return {
    heading: "Change step confirmation emails", rows, state: snapshot,
    body: "Only future step confirmation settings change. Individual choices, agency restrictions and address checks still apply. This does not send a message or change chasing. Check queued messages separately.",
    async save() {
      if (contact) {
        const saved = await db.contact.updateMany({ where: { id: contact.id, propertyTransactionId: saleRef },
          data: { stepConfirmPausedAt: choice.enabled ? null : new Date() } });
        if (saved.count !== 1) throw denied();
      } else {
        await db.propertyTransaction.update({ where: { id: saleRef }, data: {
          suppressPortalConfirmEmails: !choice.enabled, suppressPortalConfirmEmailsSetAt: choice.enabled ? null : new Date(),
          suppressPortalConfirmEmailsSetById: choice.enabled ? null : userId,
        } });
      }
      return resultAfter();
    },
  };
}

export async function changeClientSettings(ctx: SaleClient, args: Record<string, unknown>, approvalRef?: string) {
  const parsed = z.object({ saleRef: z.string().min(1), clientSetting, approvalRef: z.string().optional() }).strict().safeParse(args);
  if (!parsed.success) return fileReply("Review one Client settings change separately from other sale changes.", { executed: false });
  const { saleRef, clientSetting: choice } = parsed.data;
  const response = await reviewSaleChange(ctx, "amend_sale_details", { saleRef, clientSetting: choice }, approvalRef,
    (db, live) => plan(db, live, saleRef, choice));
  if (approvalRef && JSON.parse(response.content[1].text).executed === true) {
    try { revalidatePath("/agent/transactions/" + saleRef); } catch { /* No Next cache in local checks. */ }
  }
  return response;
}
