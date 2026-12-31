import "server-only";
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
