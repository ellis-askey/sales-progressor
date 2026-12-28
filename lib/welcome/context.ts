import { prisma } from "@/lib/prisma";
import { getAgencyLogoUrl } from "@/lib/supabase-storage";
import type { EmailThemeInput } from "@/lib/email/brand-theme";
import { effectiveLogoMode } from "@/lib/email/studio-render";
import { outsourcedIntakeEnabled, progressionBusinessesEnabled } from "@/lib/progression/flags";
import { getInvitingProgressor, getClientAgenciesForBusiness } from "@/lib/services/progression-clients";
import { isSetup, nextStep, preferenceMask, type WelcomeContext } from "./model";
import type { Session } from "next-auth";

export const welcomeEnabled = () => process.env.WELCOME_JOURNEY !== "false";
export async function welcomeContext(session: Session): Promise<WelcomeContext | null> {
  const u = session.user;
  if (
    !welcomeEnabled() ||
    u.viewAsOperatorId ||
    u.demoSandboxTransactionIds?.length ||
    !["director", "negotiator", "sales_progressor"].includes(u.role)
  )
    return null;
  const user = await prisma.user.findUnique({
    where: { id: u.id },
    select: {
      role: true,
      agentPreferences: true,
      name: true,
      email: true,
      progressionBusinessRole: true,
      hasSeenAgentWelcome: true,
      hasSeenProgressorWelcome: true,
      agency: {
        select: {
          id: true,
          name: true,
          logoPath: true,
          logoTileColor: true,
          emailTheme: true,
          feeTier: true,
          chaseEmailsEnabled: true,
          solicitorChaseEnabled: true,
          enquiryRaiseChaseEnabled: true,
          enquiryReplyChaseEnabled: true,
          weeklyClientUpdatesEnabled: true,
          chainNeighbourUpdatesEnabled: true,
        },
      },
      progressionBusiness: {
        select: {
          id: true,
          isTsp: true,
          name: true,
          chaseClientsEnabled: true,
          chaseSolicitorsEnabled: true,
          chaseEnquiriesEnabled: true,
          weeklyClientUpdatesEnabled: true,
          chainUpdatesEnabled: true,
        },
      },
    },
  });
  if (!user || user.role !== u.role) return null;
  const agency = user.agency,
    biz = user.progressionBusiness;
  const personal = (user.agentPreferences || {}) as Record<string, unknown>;
  const workspace = agency?.id || biz?.id;
  if (!workspace) return null;
  const checkpoint = personal.welcomeJourney as
    { workspace?: string; step?: string; deferred?: boolean; draft?: number } | undefined;
  const saved = checkpoint?.workspace === workspace ? checkpoint : null;
  const fresh = personal.welcomeRecommendations === workspace;
  let kind: WelcomeContext["kind"],
    mask = 0,
    firstClient = false,
    needsClientFee = false,
    offer = false;
  let seen = user.hasSeenAgentWelcome;
  const ownAgency = agency && agency.id === u.agencyId && ["director", "negotiator"].includes(u.role);
  if (ownAgency) {
    const linked = await getInvitingProgressor(agency.id);
    kind = linked ? "linked" : u.role === "negotiator" ? "member" : fresh ? "agency" : "existing";
    mask = preferenceMask({
      client: agency.chaseEmailsEnabled,
      solicitor: agency.solicitorChaseEnabled,
      enquiries: agency.enquiryRaiseChaseEnabled && agency.enquiryReplyChaseEnabled,
      weekly: agency.weeklyClientUpdatesEnabled,
      chain: agency.chainNeighbourUpdatesEnabled,
    });
    if (kind === "agency" && !outsourcedIntakeEnabled() && agency.feeTier === "standard")
      offer = !!(await prisma.agencyExchangeOffer.count({
        where: { agencyId: agency.id, awardedSaleId: null },
      }));
  } else if (
    biz &&
    !biz.isTsp &&
    progressionBusinessesEnabled() &&
    u.role === "sales_progressor" &&
    user.progressionBusinessRole
  ) {
    const owner = user.progressionBusinessRole === "owner";
    kind = owner ? (fresh ? "owner" : "existing") : "team";
    if (owner) seen = user.hasSeenProgressorWelcome;
    if (owner && kind === "owner" && !seen) {
      const clients = await getClientAgenciesForBusiness(biz.id);
      firstClient = !clients.length;
      needsClientFee = !firstClient && !clients.some((c) => c.feeSet);
    }
    mask = preferenceMask({
      client: biz.chaseClientsEnabled,
      solicitor: biz.chaseSolicitorsEnabled,
      enquiries: biz.chaseEnquiriesEnabled,
      weekly: biz.weeklyClientUpdatesEnabled,
      chain: biz.chainUpdatesEnabled,
    });
  } else return null;
  const step = seen ? "complete" : nextStep(saved?.step, isSetup(kind));
  const liveMask = mask;
  const proposed = (step === "intro" || step === "choices") && isSetup(kind);
  if (proposed) mask = typeof saved?.draft === "number" ? saved.draft : mask || 31;
  const verified =
    isSetup(kind) &&
    !!user.email &&
    !!(await prisma.userVerifiedEmail.count({
      where: { userId: u.id, email: user.email, status: "verified", verifiedAt: { not: null } },
    }));
  // Respect a deliberate wordmark or monogram selection even if a logo
  // is still stored. Never borrow an agency's artwork for a progressor.
  const showLogo = ownAgency && !!agency.logoPath &&
    effectiveLogoMode(agency.emailTheme as EmailThemeInput | null, true) === "logo";
  return {
    userId: u.id,
    workspace,
    company: ownAgency ? agency.name : biz!.name,
    logoUrl: showLogo ? getAgencyLogoUrl(agency.logoPath) : null,
    logoTile: showLogo ? agency.logoTileColor : null,
    name: user.name || "there",
    kind,
    mask,
    liveMask,
    firstClient,
    needsClientFee,
    step,
    offer,
    verified,
    accountEmail: user.email || "",
    deferred: !!saved?.deferred,
  };
}
