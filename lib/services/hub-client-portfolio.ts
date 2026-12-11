import type { Session } from "next-auth";
import type { ClientsView } from "@/app/dev/components/align/hub/lower/types";
import type { AgentVisibility } from "@/lib/services/agent";
import { prisma } from "@/lib/prisma";
import { calculateClientFee, parseFeeModel } from "@/lib/progression/client-fees";
import { activeClientPortfolioWhere } from "@/lib/progression/client-portfolio";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import { getAgencyLogoUrl } from "@/lib/supabase-storage";
import { resolveBusinessMember } from "@/lib/services/progression-clients";

export async function getFutureGlassClientPortfolio(session: Session, vis: AgentVisibility): Promise<ClientsView | null> {
  if (!progressionBusinessesEnabled() || session.user.id !== vis.userId || !vis.businessId) return null;
  const member = await resolveBusinessMember(session);
  if (!member || member.businessId !== vis.businessId || (!member.isOwner && !session.user.canViewAllFiles)) return null;
  const [sales, links, connectedAgencyCount] = await Promise.all([
    prisma.propertyTransaction.findMany({
      where: activeClientPortfolioWhere(member.businessId),
      select: { agencyId: true, purchasePrice: true, tenure: true, agency: {
        select: { name: true, logoPath: true, logoTileColor: true, emailTheme: true },
      } },
    }),
    member.isOwner ? prisma.progressionBusinessClient.findMany({
      where: { progressionBusinessId: member.businessId },
      select: { agencyId: true, feeModel: true, removedAt: true },
    }) : Promise.resolve([]),
    prisma.progressionBusinessClient.count({ where: { progressionBusinessId: member.businessId, removedAt: null } }),
  ]);
  const rates = new Map(links.map(({ agencyId, feeModel }) => [agencyId, parseFeeModel(feeModel)]));
  const activeLinks = new Set(links.filter(({ removedAt }) => removedAt === null).map(({ agencyId }) => agencyId));
  const rows = new Map<string, ClientsView["rows"][number]>();
  for (const sale of sales) {
    const { agencyId, agency, purchasePrice, tenure } = sale;
    const rate = rates.get(agencyId) ?? null;
    let row = rows.get(agencyId);
    if (!row) {
      const color = (agency.emailTheme as { buttonColor?: unknown } | null)?.buttonColor;
      row = {
        agencyId, agencyName: agency.name, logoUrl: getAgencyLogoUrl(agency.logoPath),
        logoTileColor: agency.logoTileColor,
        brandColor: typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color) ? color : null,
        activeSales: 0, pipelinePence: 0, pricedSales: 0,
        filesHref: `/agent/transactions?${new URLSearchParams({ clientAgency: agencyId })}`,
        ...(member.isOwner ? { fee: rate
          ? { kind: "estimated", pence: 0, calculatedSales: 0 }
          : { kind: "missing", ...(activeLinks.has(agencyId) ? { href: `/agent/clients/${agencyId}#client-progression-fees` } : {}) } } : {}),
      };
      rows.set(agencyId, row);
    }
    row.activeSales += 1;
    if (purchasePrice != null) {
      row.pricedSales += 1;
      row.pipelinePence += purchasePrice;
    }
    if (row.fee?.kind === "estimated") {
      const fee = calculateClientFee(rate, purchasePrice, tenure);
      if (fee != null) {
        row.fee.pence += fee;
        row.fee.calculatedSales += 1;
      }
    }
  }
  return {
    kind: "clients",
    connectedAgencyCount,
    ...(member.isOwner ? { agenciesHref: "/agent/clients" } : {}),
    rows: [...rows.values()].sort((a, b) => b.activeSales - a.activeSales),
  };
}
