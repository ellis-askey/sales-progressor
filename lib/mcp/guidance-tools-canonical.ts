import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { McpIdentityRow } from "@/lib/mcp/oauth/identity";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { recordPersistentAudit } from "./actions/persistence";
import { fileReply, type FileContext } from "./actions/reviewed-file";
import { scopeOwnershipWhere } from "@/lib/security/access-scope";
import { sessionForIdentity } from "./oauth/identity";

type Context = FileContext & { identity: McpIdentityRow };
const page = { offset: z.number().int().min(0).optional(), limit: z.number().int().min(1).max(20).optional() };
function slice<T>(items: T[], offset: number, limit: number) {
  return { items: items.slice(offset, offset + limit), total: items.length,
    nextOffset: items.length > offset + limit ? offset + limit : null };
}

export function registerGuidanceTools(server: McpServer, ctx: Context) {
  async function read(tool: string, work: () => Promise<ReturnType<typeof fileReply>>) {
    const correlationId = randomUUID();
    const audit = (outcome: string) => recordPersistentAudit(ctx.mcp, { correlationId, tool, outcome,
      actorUserId: ctx.actor.userId, agencyId: ctx.identity.progressionBusinessId ?? ctx.actor.agency });
    try {
      if (!ctx.actor.grantId || ctx.actor.userId !== ctx.identity.id) throw new Error("Unavailable");
      const response = await work();
      await audit("ok");
      return response;
    } catch {
      await audit("denied").catch(() => {});
      return fileReply("This information is unavailable.", { available: false });
    }
  }

  server.registerTool("get_recent_updates", {
    description: "Read published TSP product updates for this account, newest first. Does not mark anything read. Images stay in TSP.",
    inputSchema: page,
  }, async ({ offset = 0, limit = 10 }) => read("get_recent_updates", async () => {
    const { getVisibleUpdates } = await import("@/lib/platform-updates/feed");
    const posts = await getVisibleUpdates({ isBusinessMember: !!ctx.identity.progressionBusinessId,
      isInternalStaff: ctx.identity.role === "sales_progressor" }, false);
    const visible = posts.map(({ title, body, category, publishedAt }) => ({ title, body, category, publishedAt }));
    return fileReply("Product updates for your account.", { ...slice(visible, offset, limit),
      page: posts.length ? new URL("/agent/whats-new", ctx.baseUrl).href : null });
  }));

  server.registerTool("search_help", {
    description: "Search published TSP professional Help using your account’s permissions. Optionally use an accessible sale for relevant file guidance. Does not open a support conversation.",
    inputSchema: { ...page, query: z.string().trim().max(240).optional(), saleRef: z.string().min(1).max(100).optional() },
  }, async ({ query = "", saleRef, offset = 0, limit = 5 }) => read("search_help", async () => {
    const { readLibraryForSession } = await import("@/lib/help/library");
    const { searchHelp } = await import("@/lib/help/reader");
    let path = "/agent/help";
    if (saleRef) {
      const file = await ctx.mcp.withScope(ctx.scope, tx => tx.propertyTransaction.findFirst({
        where: scopeOwnershipWhere(ctx.scope, saleRef), select: { id: true, agentUserId: true, assignedUserId: true },
      }));
      if (!file || !await ctx.canOpen(file)) throw new Error("Unavailable");
      path = "/agent/transactions/" + encodeURIComponent(file.id);
    }
    const items = await readLibraryForSession(path, sessionForIdentity(ctx.identity), ctx.scope);
    if (!items) throw new Error("Unavailable");
    const matches = searchHelp(items, query).map(({ id, version, title, answer, steps, retry, href }) => ({
      id, version, title, answer, steps, retry,
      page: href?.startsWith("/agent/") ? new URL(href, ctx.baseUrl).href : null,
    }));
    return fileReply("Published guidance available to you. Use TSP to contact support.", slice(matches, offset, limit));
  }));
}
