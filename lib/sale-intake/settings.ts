import { getAgencyLogoUrl } from "@/lib/supabase-storage";
import { prisma } from "@/lib/prisma";
import { describeTemplate, describeBusinessTemplate } from "@/lib/agency-email/templates";
import { shouldHoldAgentIntake } from "@/lib/progression/card-nudge";
import { validatedFeeTerms } from "@/lib/progression/client-fees";
import { getProgressorsForAgency } from "@/lib/progression/inviting";
import { outsourcedIntakeEnabled } from "@/lib/progression/flags";
import {
  CURRENT_PRICING_VERSION,
  PRICING_VERSION_FLAT_FIFTY,
  WELCOME_EXCHANGE_VERSION,
} from "@/lib/billing/pricing-version";
import type { BusinessMember } from "@/lib/services/progression-clients";

const mask = (...flags: boolean[]) => flags.reduce((bits, on, i) => bits | (on ? 1 << i : 0), 0);
async function businessSettings(id: string) {
  const row = await prisma.progressionBusiness.findUniqueOrThrow({
    where: { id },
    select: {
      chaseClientsEnabled: true,
      chaseSolicitorsEnabled: true,
      chaseEnquiriesEnabled: true,
      weeklyClientUpdatesEnabled: true,
      chainUpdatesEnabled: true,
      autoInviteOnOwnAdd: true,
      autoInviteOnAgentAdd: true,
      autoChainInvitesEnabled: true,
      emailTheme: true,
    },
  });
  return {
    mask: mask(
      row.chaseClientsEnabled,
      row.chaseSolicitorsEnabled,
      row.chaseEnquiriesEnabled,
      row.weeklyClientUpdatesEnabled,
      row.chainUpdatesEnabled,
    ),
    agentAdd: row.autoInviteOnAgentAdd,
    ownAdd: row.autoInviteOnOwnAdd,
    blockAgents: !row.autoChainInvitesEnabled,
    theme: row.emailTheme,
  };
}
async function templates(id: string, business: boolean) {
  const describe = business ? describeBusinessTemplate : describeTemplate;
  const [portal, chase, weekly] = await Promise.all(
    ["portal_invite", "client_chase", "weekly_update"].map((key) => describe(id, key, "default")),
  );
  const content = chase?.effective as { outro?: string };
  return {
    portal: portal?.effective,
    chase: { ...content, closing: content?.outro ?? "" },
    weekly: weekly?.effective,
  };
}
export async function saleSettings(agencyId: string | null, member: BusinessMember | null, tsp: boolean) {
  if (member) {
    const id = member.businessId;
    const [mail, design, clients] = await Promise.all([
      businessSettings(id),
      templates(id, true),
      prisma.progressionBusinessClient.findMany({
        where: { progressionBusinessId: id, removedAt: null },
        select: { feeModel: true, agency: { select: { id: true, name: true } } },
        orderBy: { agency: { name: "asc" } },
      }),
    ]);
    return {
      clients: clients.map((r) => ({
        id: r.agency.id,
        agency: r.agency.name,
        rate: validatedFeeTerms(r.feeModel),
      })),
      firms: [],
      canDesign: member.isOwner,
      mail: { ...mail, design: { ...design, theme: mail.theme } },
      allowance: false,
      solicitors: [],
    };
  }
  if (!agencyId) throw Error("Missing agency");
  const [row, offer, providers, design] = await Promise.all([
    prisma.agency.findUniqueOrThrow({
      where: { id: agencyId },
      select: {
        name: true,
        feeTier: true,
        logoPath: true,
        logoTileColor: true,
        emailTheme: true,
        chaseEmailsEnabled: true,
        solicitorChaseEnabled: true,
        enquiryRaiseChaseEnabled: true,
        enquiryReplyChaseEnabled: true,
        weeklyClientUpdatesEnabled: true,
        chainNeighbourUpdatesEnabled: true,
        autoInviteClientsOnAdd: true,
      },
    }),
    prisma.agencyExchangeOffer.findUnique({ where: { agencyId }, select: { awardedSaleId: true } }),
    getProgressorsForAgency(agencyId),
    templates(agencyId, false),
  ]);
  const mail = {
    mask: mask(
      row.chaseEmailsEnabled,
      row.solicitorChaseEnabled,
      row.enquiryRaiseChaseEnabled && row.enquiryReplyChaseEnabled,
      row.weeklyClientUpdatesEnabled,
      row.chainNeighbourUpdatesEnabled,
    ),
    agentAdd: row.autoInviteClientsOnAdd,
    blockAgents: false,
    design: {
      ...design,
      theme: row.emailTheme,
      logoUrl: getAgencyLogoUrl(row.logoPath),
      tileColor: row.logoTileColor,
    },
  };
  const firms = await Promise.all(
    providers.map(async (p) => {
      const [held, settings] = await Promise.all([
        shouldHoldAgentIntake(p.businessId),
        businessSettings(p.businessId),
      ]);
      return {
        id: p.businessId,
        agency: p.name,
        rate: p.feeModel,
        held,
        mail: { ...settings, design: { theme: row.emailTheme || settings.theme } },
      };
    }),
  );
  const enrolled = !!offer && row.feeTier === "standard";
  const recommended = await prisma.agencyRecommendedSolicitor.findMany({
    where: { agencyId },
    select: {
      defaultReferralFeePence: true,
      solicitorFirm: { select: { id: true, name: true } },
    },
  });
  return {
    clients: [{ id: agencyId, agency: row.name }],
    firms: firms.length || !tsp ? firms : [{ id: "tsp", agency: "TSP", rate: { type: "flat" }, mail }],
    mail,
    allowance: enrolled && !offer.awardedSaleId,
    pricingVersion: enrolled
      ? WELCOME_EXCHANGE_VERSION
      : outsourcedIntakeEnabled()
        ? CURRENT_PRICING_VERSION
        : PRICING_VERSION_FLAT_FIFTY,
    solicitors: recommended.map((r) => ({
      ...r.solicitorFirm,
      preferred: true,
      fee: r.defaultReferralFeePence == null ? "" : String(r.defaultReferralFeePence / 100),
    })),
  };
}
