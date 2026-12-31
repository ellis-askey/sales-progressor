import "server-only";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import type { AccountStep } from "@/lib/mcp/comms-tools-canonical";
import { NAV_ITEMS } from "@/lib/agent/search-shortcuts";
import { agencyUserHasSelfManagedFiles } from "@/lib/agent/self-managed-nav";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import type { AccessScope } from "@/lib/security/access-scope";
import { mcpActivityScope } from "./mcp-bell";
import { businessHasClients, resolveBusinessMember } from "./progression-clients";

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

// A destination, never an action. Do not accept invitation or recovery
// links from an assistant or reproduce them in a response.
export async function accountDestination(mcp: McpPrisma, scope: AccessScope, userId: string,
  baseUrl: string, step: AccountStep) {
  const { live, session } = await mcpActivityScope(mcp, scope, userId);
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
  return security
    ? target(prefix + "/security", "Check sign-in security and active sessions in TSP. Keep passwords, codes and recovery details there.")
    : target(prefix + "/notifications", "Open Notifications on the device you want to use. Complete installation and any permission prompts there.");
}
