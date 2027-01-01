// lib/mcp/http/server.ts
//
// The synthetic REMOTE MCP server: Streamable HTTP transport + OAuth 2.1 (via the
// SDK's maintained auth router) in front of the bearer-protected /mcp endpoint.
// Reuses the P-D isolation layer (scope + tools + fixtures) unchanged — the only
// new thing is the transport + authentication. Synthetic, local-only, prod-
// disabled. The user connects by URL and authenticates with their (synthetic)
// TSP identity — no hand-pasted tokens, no edited config files.

import express from "express";
import { ProfessionalMcpServer } from "@/lib/mcp/http/professional-server";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { mcpAuthRouter, getOAuthProtectedResourceMetadataUrl } from "@modelcontextprotocol/sdk/server/auth/router.js";
import { requireBearerAuth } from "@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js";
import { SyntheticOAuthProvider } from "@/lib/mcp/oauth/provider";
import { handleLoginGet, handleLoginComplete, handleCredentialLoginGet, handleCredentialLoginComplete } from "@/lib/mcp/oauth/login";
import { activateApproval } from "@/lib/mcp/actions/approval";
import { resolveScope } from "@/lib/mcp/scope";
import { resolveMcpIdentity, McpIdentityError } from "@/lib/mcp/oauth/identity";
import { CanonicalSaleReader } from "@/lib/mcp/repo/sale-reader";
import { registerReadTools } from "@/lib/mcp/tools";
import { registerWriteTools } from "@/lib/mcp/write-tools";
import { registerCanonicalWriteTools } from "@/lib/mcp/write-tools-canonical";
import { registerCanonicalCommsTools } from "@/lib/mcp/comms-tools-canonical";
import { registerCanonicalChainTools } from "@/lib/mcp/chain-tools-canonical";
import { registerCanonicalCorrespondenceTools } from "@/lib/mcp/correspondence-tools-canonical";
import { registerCanonicalMilestoneReverseTools } from "@/lib/mcp/milestone-reverse-tools-canonical";
import { registerCanonicalExchangeTools } from "@/lib/mcp/exchange-tools-canonical";
import { registerCanonicalBookingTools } from "@/lib/mcp/booking-tools-canonical";
import { registerCanonicalStatusTools } from "@/lib/mcp/status-tools-canonical";
import { handleConfirmGet, handleConfirmLogin, handleConfirmDecide } from "@/lib/mcp/http/confirm-page";
import { registerCommsTools } from "@/lib/mcp/comms-tools";
import { allSyntheticSales } from "@/lib/mcp/synthetic/fixtures";
import { SERVER_INSTRUCTIONS } from "@/lib/mcp/server-instructions";
import type { SyntheticPrincipal } from "@/lib/mcp/auth";
import type { PrismaClient } from "@prisma/client";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";

import { READ, WRITE } from "@/lib/mcp/oauth/permissions";

// Canonical-integration dependencies (I-2+). When present, the server authenticates
// with REAL TSP credentials (authDb) and resolves every request's identity + data
// through the RESTRICTED role (mcpDb). Absent = the synthetic foundation path.
export interface CanonicalDeps {
  authDb: PrismaClient; // authentication-server credential-store reader (login only)
  mcpDb: McpPrisma; // restricted role — per-request identity + canonical data
  // Isolated credential-login tests may persist the local SDK registration.
  // Never infer a grant from a user alone or from a tool argument.
  testConnections?: ReadonlyMap<string, { userId: string; grantId: string }>;
}

export function buildApp(baseUrl: string, deps?: CanonicalDeps, opts?: { publicHardening?: boolean }): express.Express {
  const base = new URL(baseUrl);
  const resource = new URL("/mcp", base); // the MCP resource identifier (token audience)
  const provider = new SyntheticOAuthProvider({ resource: resource.href });

  const app = express();
  app.disable("x-powered-by");

  // Public-exposure hardening (opt-in — ONLY the temporary tunnelled demo passes this;
  // the local test harnesses do NOT, so their rapid request bursts are unaffected).
  // A lightweight, dependency-free, per-IP fixed-window rate limiter, strictest on the
  // credential endpoint, plus no-store headers. There are NO other routes to expose:
  // the app mounts only the OAuth standards surface, the sign-in seam, the one-time
  // confirm link, and the bearer-gated /mcp — no admin or diagnostic endpoints.
  if (opts?.publicHardening) {
    // Behind the cloudflare tunnel the client IP arrives via X-Forwarded-For /
    // cf-connecting-ip. Trust exactly ONE upstream hop (cloudflared) — a numeric count,
    // NOT `true` — so req.ip resolves to the real client without being trivially
    // spoofable, and the SDK's rate-limiter validations stay quiet. Our own limiter
    // below additionally keys on cf-connecting-ip (which cloudflare sets and a client
    // cannot forge through the edge), so IP rate-limiting is spoof-resistant regardless.
    app.set("trust proxy", 1);
    const hits = new Map<string, { n: number; resetAt: number }>();
    const bump = (key: string, max: number, windowMs: number): boolean => {
      const now = Date.now();
      const e = hits.get(key);
      if (!e || e.resetAt < now) { hits.set(key, { n: 1, resetAt: now + windowMs }); return true; }
      e.n++; return e.n <= max;
    };
    app.use((req, res, next) => {
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("X-Content-Type-Options", "nosniff");
      const ip = (req.headers["cf-connecting-ip"] as string) || req.ip || "unknown";
      const p = req.path;
      let bucket = "misc", max = 60, win = 5 * 60_000;
      if (p.startsWith("/tsp-login")) { bucket = "login"; max = 12; win = 10 * 60_000; } // credential attempts
      else if (p === "/authorize" || p === "/token" || p === "/register" || p.startsWith("/.well-known")) { bucket = "oauth"; max = 40; win = 5 * 60_000; }
      else if (p === "/mcp") { bucket = "mcp"; max = 300; win = 5 * 60_000; }
      if (!bump(`${ip}:${bucket}`, max, win)) { res.status(429).type("text/plain").send("Too many requests — please slow down."); return; }
      next();
    });
  }

  // OAuth 2.1 standards surface (metadata, PKCE, DCR, /authorize, /token, /revoke)
  // — the SDK's maintained router, not hand-rolled.
  app.use(
    mcpAuthRouter({
      provider,
      issuerUrl: base,
      baseUrl: base,
      resourceServerUrl: resource,
      scopesSupported: [READ, WRITE],
      resourceName: "The Sales Progressor (synthetic)",
    }),
  );

  // The federation seam. With deps: a REAL TSP credential login (email + password +
  // 2FA, same checks as the web). Without: the synthetic identity picker.
  if (deps) {
    app.get("/tsp-login", handleCredentialLoginGet(provider));
    app.post("/tsp-login/complete", express.urlencoded({ extended: false }), handleCredentialLoginComplete(provider, deps.authDb));
  } else {
    app.get("/tsp-login", handleLoginGet(provider));
    app.post("/tsp-login/complete", express.urlencoded({ extended: false }), handleLoginComplete(provider));
  }

  // The INDEPENDENT human-approval surface for significant actions (ADR-010).
  // DEPS mode = the secure web flow: a READ-ONLY GET review page (requires an
  // independently-authenticated TSP session, NOT the `as` param or the MCP token), with
  // explicit CSRF-protected Approve/Reject POSTs. GET never mutates. The AI has no tool
  // that can approve — Claude cannot approve its own proposed action.
  if (deps) {
    app.get("/confirm-action", handleConfirmGet(deps.authDb));
    app.post("/confirm-action/login", express.urlencoded({ extended: false }), handleConfirmLogin(deps.authDb));
    app.post("/confirm-action/decide", express.urlencoded({ extended: false }), handleConfirmDecide(deps.authDb));
  } else {
    // Synthetic (no-deps) path keeps the in-memory dev activation for the local tests.
    app.get("/confirm-action", (req, res) => {
      try {
        activateApproval(String(req.query.ref ?? ""), String(req.query.as ?? ""));
        res.type("html").send(`<!doctype html><meta charset="utf-8"><body style="font-family:system-ui;padding:40px"><h2>Action confirmed (synthetic)</h2></body>`);
      } catch (err) {
        res.status(400).type("html").send(`<!doctype html><meta charset="utf-8"><body style="font-family:system-ui;padding:40px"><h2>Could not confirm</h2><p>${(err as Error).message}</p></body>`);
      }
    });
  }

  const resourceMetadataUrl = getOAuthProtectedResourceMetadataUrl(resource);

  // The bearer-protected, audience-bound MCP endpoint (stateless).
  app.post(
    "/mcp",
    requireBearerAuth({ verifier: provider, requiredScopes: [READ], resourceMetadataUrl, expectedResource: resource }),
    express.json(),
    async (req, res) => {
      const principal = (req.auth?.extra as { principal?: SyntheticPrincipal } | undefined)?.principal;
      if (!principal) {
        res.status(401).json({ jsonrpc: "2.0", error: { code: -32001, message: "No principal on token" }, id: null });
        return;
      }

      const server = new ProfessionalMcpServer({ name: "tsp-connected-intelligence-synthetic", version: "0.1.0" }, { instructions: SERVER_INSTRUCTIONS }, req.auth?.scopes);

      if (deps) {
        // REAL identity: re-resolve from the live User row via the restricted role on
        // EVERY request (enforces suspension / role / agency / revocation). Fail closed.
        let scope, actor;
        try {
          ({ scope, actor } = await resolveMcpIdentity(deps.mcpDb, principal.userId, principal.sessionVersion));
          if (deps.testConnections) {
            const link = deps.testConnections.get(req.auth!.clientId);
            if (!link || link.userId !== principal.userId) throw new Error("Missing test connection");
            actor = { ...actor, grantId: link.grantId };
          }
        } catch (err) {
          const forbidden = err instanceof McpIdentityError;
          res.status(forbidden ? 403 : 401).json({ jsonrpc: "2.0", error: { code: forbidden ? -32003 : -32001, message: forbidden ? (err as Error).message : "Identity verification failed" }, id: null });
          return;
        }
        // Canonical reads (all 7) + canonical writes (notes/calls/tasks/reminders +
        // the grounded milestone preview + milestone confirmation) + canonical comms
        // (prepare/preview/send_email against the real OutboundEmailQueue) — all via
        // the restricted role. No synthetic/privileged fallback.
        registerReadTools(server, scope, [], actor, new CanonicalSaleReader(deps.mcpDb, scope, actor.userId, base.href));
        registerCanonicalWriteTools(server, scope, actor, deps.mcpDb, base.href);
        registerCanonicalCommsTools(server, scope, actor, deps.mcpDb, base.href);
        registerCanonicalChainTools(server, scope, actor, deps.mcpDb);
        registerCanonicalCorrespondenceTools(server, scope, actor, deps.mcpDb, base.href);
        registerCanonicalMilestoneReverseTools(server, scope, actor, deps.mcpDb, base.href); // Phase 4 Batch 4A
        registerCanonicalExchangeTools(server, scope, actor, deps.mcpDb, base.href); // Phase 4 Batch 4B
        registerCanonicalBookingTools(server, scope, actor, deps.mcpDb, base.href); // Phase 4 Batch 4C
        registerCanonicalStatusTools(server, scope, actor, deps.mcpDb, base.href);
      } else {
        let scope;
        try {
          scope = resolveScope(principal); // synthetic path — re-assert the floor
        } catch {
          res.status(403).json({ jsonrpc: "2.0", error: { code: -32003, message: "Forbidden scope" }, id: null });
          return;
        }
        const actor = { userId: principal.userId, agency: principal.agencyId || "(TSP internal)", scopeKind: scope.kind };
        registerReadTools(server, scope, allSyntheticSales(), actor);
        registerWriteTools(server, scope, allSyntheticSales(), actor);
        registerCommsTools(server, scope, allSyntheticSales(), actor);
      }

      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
      res.on("close", () => {
        void transport.close();
        void server.close();
      });
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    },
  );

  // Stateless server — no server-initiated stream.
  app.get("/mcp", (_req, res) => {
    res.status(405).json({ jsonrpc: "2.0", error: { code: -32000, message: "Method Not Allowed (stateless server)" }, id: null });
  });

  app.get("/", (_req, res) => {
    res.type("text").send("TSP Connected Intelligence — synthetic MCP server. MCP endpoint: /mcp (OAuth protected).");
  });

  return app;
}

export function startHttpServer(): void {
  if (process.env.NODE_ENV === "production" || process.env.VERCEL) {
    throw new Error("MCP is disabled in production.");
  }
  const dbUrl = process.env.DATABASE_URL ?? "";
  if (/supabase|pooler\.supabase/i.test(dbUrl)) {
    throw new Error("Refusing to run with a real-looking DATABASE_URL.");
  }
  const port = Number(process.env.MCP_PORT ?? 3399);
  const baseUrl = process.env.MCP_BASE_URL ?? `http://localhost:${port}`;
  const app = buildApp(baseUrl);
  app.listen(port, () => {
    process.stderr.write(`[mcp-http] synthetic remote MCP server listening on ${baseUrl}\n`);
    process.stderr.write(`[mcp-http] MCP endpoint (OAuth-protected): ${baseUrl}/mcp\n`);
    process.stderr.write(`[mcp-http] AS metadata: ${baseUrl}/.well-known/oauth-authorization-server\n`);
  });
}
