import "server-only";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import type { AccountStep } from "@/lib/mcp/comms-tools-canonical";
import { NAV_ITEMS } from "@/lib/agent/search-shortcuts";
import { agencyUserHasSelfManagedFiles } from "@/lib/agent/self-managed-nav";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import type { AccessScope } from "@/lib/security/access-scope";
import { mcpActivityScope } from "./mcp-bell";
import { businessHasClients, getClientAgenciesForBusiness, resolveBusinessMember } from "./progression-clients";
import { WRITE } from "@/lib/mcp/oauth/permissions";

// Search offers destinations. A shortcut never grants access to a page, a file
// or a write operation. Only explain the entry conditions, never sample files.
export async function readPageShortcuts(mcp: McpPrisma, scope: AccessScope, userId: string,
  baseUrl: string, query: string) {
  const { live, session } = await mcpActivityScope(mcp, scope, userId);
  if (!["director", "negotiator", "sales_progressor"].includes(live.role)) throw new Error("Unavailable");
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = NAV_ITEMS.filter(({ label, sub, href }) => {
    const other = href === "/agent/transactions" && live.role === "director" ? "All Files" :
      href === "/agent/work-queue" ? "work queue chasing" : "";
    const text = [label, sub, other].join(" ").toLowerCase();
    return terms.every(term => text.includes(term));
  });
  return Promise.all(matches.map(async ({ label, sub, href }) => {
    const page = new URL(href, baseUrl).href;
    if (href === "/agent/work-queue") {
      const eligible = await agencyUserHasSelfManagedFiles(live.role, userId, live.agencyId);
      if (!eligible) {
        const required = live.role === "director" ? "Your agency needs a sale it has progressed in-house." :
          "You need an in-house sale you agreed or were assigned to progress. Seeing a colleague’s sale is not enough.";
        return { label, page: null, state: "needsHistory",
          note: required + " Completed and withdrawn sales count. Drafts, demos and outsourced sales do not. For an outsourced sale, check Reminders on its file." };
      }
      return { label, page, state: "shortcut",
        note: "You can open Reminders. Check filters and delayed reminders if the list looks empty." };
    }
    if (href === "/agent/transactions/new" && live.role === "sales_progressor") {
      const member = await resolveBusinessMember(session);
      if (!member || member.businessId !== live.progressionBusinessId ||
          member.isOwner !== (live.progressionBusinessRole === "owner")) throw new Error("Unavailable");
      if (!await businessHasClients(member.businessId)) {
        return { label, state: "needsClient",
          page: new URL(member.isOwner ? "/agent/clients" : "/agent/hub", baseUrl).href,
          note: member.isOwner ? "Add a client agency in Clients before starting a sale." :
            "Ask your business owner to add a client agency. TSP takes you back to the Hub." };
      }
    }
    return { label, page, state: "shortcut", note: sub };
  }));
}

// The Hub can look empty because of a filter or because nobody has assigned
// this person a file yet. Check their complete permitted list under RLS. Never
// infer whether colleagues have files, or treat a failed read as an empty list.
async function firstSale(mcp: McpPrisma, scope: AccessScope, userId: string, baseUrl: string,
  access: Awaited<ReturnType<typeof mcpActivityScope>>, write: boolean) {
  const { files, vis, live } = access;
  const agency = scope.kind === "agency";
  const owner = live.progressionBusinessRole === "owner";
  const target = (state: string, path: string, note: string, canPreviewInChat = false) => ({
    accountStep: "firstSale", state, page: new URL(path, baseUrl).href, actionTaken: false, canPreviewInChat, note,
  });
  const visible = (where: typeof files, id?: string) => mcp.withScopeAndActor(scope, userId, db =>
    db.propertyTransaction.findFirst({ where: { ...where, id, isDemo: false, status: { not: "draft" } },
      select: { id: true } }));
  const file = await visible(files);
  if (file) {
    // TSP's welcome card is personal, even when the whole agency is visible.
    const claim = agency ? await (await import("./hub")).getClaimedFirstSale(vis) : null;
    const fresh = await mcpActivityScope(mcp, scope, userId);
    if (!await visible(fresh.files, claim?.id ?? file.id)) throw new Error("Check file access");
    if (claim) return target("claimedFile", "/agent/transactions/" + encodeURIComponent(claim.id),
      "You already claimed this sale. Open the file and check File setup before adding anything. Avoid creating the same sale twice.");
    return target("existingFiles", "/agent/transactions",
      "You can already see real sales. Check the file list and its filters, including completed and withdrawn sales. Check for an existing file before adding another.");
  }
  const sample = "Hub examples are for practice. Drafts and demos do not count as real sales. ";
  const start = "/agent/transactions/new";
  if (agency) return target("newSale", start, sample +
    "No real sales are visible to you. If you expected a file, check your assignment with the director. For a new instruction, use New sale." +
    (write ? " You can ask for a preview of a sale your agency will progress in-house. Check for duplicates and approve in TSP." : ""), write);
  if ((scope.kind !== "business" && scope.kind !== "assigned") || !scope.businessId) throw new Error("Unavailable");
  const clients = await getClientAgenciesForBusiness(scope.businessId);
  if (!clients.length) return owner
    ? target("needsClient", "/agent/clients", sample + "Add or connect your first client agency in Clients before starting a sale.")
    : target("askOwner", "/agent/hub", sample + "Ask your business owner to add or connect a client agency first.");
  if (!clients.some(client => client.feeSet)) return target("needsRate", owner ? "/agent/clients" : "/agent/hub",
    owner ? "Set the client agency’s rate in Clients before starting a sale." : "Ask your business owner to set the client agency’s rate first.");
  const preview = write && scope.kind === "business";
  return target("newSale", start, sample +
    "No real sales are visible to you. Check your assignments if you expected a file. For a new instruction, choose a client with a rate in New sale. TSP checks the business account." +
    (preview ? " You can ask for a preview for an eligible client. Confirm the client and review any charges in TSP." : ""), preview);
}

// A destination, never an action. Do not accept invitation or recovery
// links from an assistant or reproduce them in a response.
export async function accountDestination(mcp: McpPrisma, scope: AccessScope, userId: string,
  baseUrl: string, step: AccountStep, permissions: readonly string[] = []) {
  const access = await mcpActivityScope(mcp, scope, userId);
  const { live, session } = access;
  const agency = scope.kind === "agency" && !!live.agencyId &&
    scope.agencyIds.length === 1 && scope.agencyIds[0] === live.agencyId &&
    (live.role === "director" || live.role === "negotiator");
  const target = (path: string | null, note: string) => ({
    accountStep: step, page: path ? new URL(path, baseUrl).href : null,
    actionTaken: false, note,
  });
  const denied = () => target(null, "This destination is unavailable for the connected account.");
  if (!["director", "negotiator", "sales_progressor"].includes(live.role)) return denied();
  switch (step) {
    case "register":
      return target("/register", "Open registration while signed out. If invited, use the original invitation to avoid creating another organisation.");
    case "signIn":
      return target("/login", "Sign in on TSP with the method for your account. A browser already signed in can take you straight to TSP.");
    case "password":
      return target("/forgot-password", "Request recovery in TSP. Use the private link from your own email. For a provider sign-in, use that provider.");
    case "providerSignup":
      return target("/signup/complete", "Continue in the same browser after signing in with your provider. TSP checks for a pending request.");
    case "moveInvite":
      if (!(await import("@/lib/auth/move-invites")).moveInvitesEnabled()) return denied();
      return target(null, "Use the original move invitation and the intended account. Check the destination agency and consequences in TSP.");
    case "directorInvite":
    case "teamInvite":
      return target(null, "Open the original invitation in your own email. Check the organisation and invited address. Ask the inviter for a replacement if it expired.");
    case "chainInvite":
      return target(null, "Open the original chain invitation. Check the sale and invitation in TSP before accepting or declining.");
    case "cookies":
      return target(null, "Open Cookie settings in TSP on the browser you want to change. This connection cannot see the browser’s choice.");
    case "data":
      return agency ? target("/agent/account/profile",
        "Use your own account in TSP for any data export or closure request. Review the effect there. This does not cancel a business plan.") : denied();
  }
  const security = step === "security";
  let prefix: string;
  if (agency) prefix = "/agent/account";
  else {
    if (!progressionBusinessesEnabled() || (scope.kind !== "business" &&
        (scope.kind !== "assigned" || scope.userId !== userId || !scope.businessId))) return denied();
    const member = await resolveBusinessMember(session);
    if (!member || member.businessId !== scope.businessId || member.businessId !== live.progressionBusinessId ||
        member.isOwner !== (live.progressionBusinessRole === "owner")) return denied();
    prefix = "/agent/settings";
  }
  if (step === "firstSale") return firstSale(mcp, scope, userId, baseUrl, access, permissions.includes(WRITE));
  return security
    ? target(prefix + "/security", "Check sign-in security and active sessions in TSP. Keep passwords, codes and recovery details there.")
    : target(prefix + "/notifications", "Open Notifications on the device you want to use. Complete installation and any permission prompts there.");
}
