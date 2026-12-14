/**
 * Business OS Batch 8E — separate outreach Outlook OAuth connection workflow.
 * Mocked Graph/token responses + mocked DB only; no live Microsoft calls exist
 * in this batch by authorisation. Covers: the outreach scope set, the signed
 * state purpose marker, superadmin gating (static), callback storage semantics
 * (scope validation, member identity, filing isolation, single-connection
 * upsert), the scoped disconnect, the status → next-action derivation, the
 * manual read-only first sync, and no-fallback/no-regression statics.
 */
import fs from "fs";
import path from "path";
import {
  OUTREACH_OUTLOOK_SCOPES,
  OUTREACH_OUTLOOK_SCOPE_STRING,
  OUTLOOK_SCOPES,
} from "@/lib/integrations/outlook/config";
import { createOutlookState, verifyOutlookState } from "@/lib/integrations/outlook/state";
import {
  storeOutreachConnection,
  hasRequiredOutreachScopes,
  MISSING_SHARED_SCOPES_ERROR,
  type OutreachConnectDb,
} from "@/lib/integrations/outlook/outreach-connect";
import { deriveOutreachConnectionStatus } from "@/lib/outreach/connection-status";
import { syncOutreachMailbox, type DispatchDb, type GraphMailClient } from "@/lib/outreach/graph-dispatch";
import { decryptSecret } from "@/lib/security/token-crypto";

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, ...p.split("/")), "utf8");

const KEY = "ab".repeat(32); // 64 hex chars — token-crypto + state signing key
const saved: Record<string, string | undefined> = {};
beforeAll(() => {
  for (const k of ["ADMIN_TOTP_ENCRYPTION_KEY", "OUTREACH_MAILBOX_ADDRESS"]) saved[k] = process.env[k];
  process.env.ADMIN_TOTP_ENCRYPTION_KEY = KEY;
});
afterAll(() => {
  for (const k of Object.keys(saved)) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

const now = new Date("2026-12-14T10:00:00Z");
const ME = { id: "ms-member-1", email: "founder@salesprogressorapp.co.uk", displayName: "Ellis Askey" };
const FULL_SCOPE = "offline_access User.Read Mail.ReadWrite.Shared Mail.Send.Shared";
const INSUFFICIENT_SCOPE = "offline_access User.Read Mail.Read Mail.Send"; // consent not admin-granted
function tokens(scope: string) {
  return { access_token: "at-1", refresh_token: "rt-1", expires_in: 3600, scope, token_type: "Bearer" };
}

// ─── 1. Scope-string content ──────────────────────────────────────────────────

describe("outreach scope set (doc 11 Phase A/B)", () => {
  it("is EXACTLY the four agreed scopes", () => {
    expect([...OUTREACH_OUTLOOK_SCOPES]).toEqual([
      "offline_access",
      "User.Read",
      "Mail.ReadWrite.Shared",
      "Mail.Send.Shared",
    ]);
    expect(OUTREACH_OUTLOOK_SCOPE_STRING).toBe("offline_access User.Read Mail.ReadWrite.Shared Mail.Send.Shared");
  });

  it("adds NO plain Mail.Read / Mail.Send (the outreach token must not reach the member's own mail)", () => {
    expect(OUTREACH_OUTLOOK_SCOPES).not.toContain("Mail.Read");
    expect(OUTREACH_OUTLOOK_SCOPES).not.toContain("Mail.Send");
    expect(OUTREACH_OUTLOOK_SCOPES).not.toContain("Mail.ReadWrite");
    // and the filing scope set is untouched
    expect([...OUTLOOK_SCOPES]).toEqual(["offline_access", "User.Read", "Mail.Read", "Mail.Send"]);
  });

  it("granted-scope validation matches whole scope names, never substrings", () => {
    expect(hasRequiredOutreachScopes(FULL_SCOPE)).toBe(true);
    expect(hasRequiredOutreachScopes(FULL_SCOPE.toLowerCase())).toBe(true);
    expect(hasRequiredOutreachScopes("https://graph.microsoft.com/Mail.ReadWrite.Shared https://graph.microsoft.com/Mail.Send.Shared offline_access")).toBe(true);
    expect(hasRequiredOutreachScopes(INSUFFICIENT_SCOPE)).toBe(false);
    expect(hasRequiredOutreachScopes("Mail.ReadWrite Mail.Send.Shared")).toBe(false); // ReadWrite ≠ ReadWrite.Shared
    expect(hasRequiredOutreachScopes("")).toBe(false);
    expect(hasRequiredOutreachScopes(null)).toBe(false);
  });
});

// ─── 2. Signed state carries the purpose marker safely ───────────────────────

describe("OAuth state purpose marker (CSRF-safe branch selector)", () => {
  it("round-trips purpose:'outreach' inside the signed payload", () => {
    const { state, cookieValue } = createOutlookState("user-1", null, "outreach");
    const v = verifyOutlookState(cookieValue, state, "user-1");
    expect(v).toEqual({ ok: true, agencyId: null, purpose: "outreach" });
  });

  it("legacy payloads still verify, with purpose null (states in flight across a deploy)", () => {
    const plain = createOutlookState("user-1"); // 4-part, no purpose
    expect(verifyOutlookState(plain.cookieValue, plain.state, "user-1")).toEqual({ ok: true, agencyId: null, purpose: null });
    const withAgency = createOutlookState("user-1", "agency-9");
    expect(verifyOutlookState(withAgency.cookieValue, withAgency.state, "user-1")).toEqual({ ok: true, agencyId: "agency-9", purpose: null });
  });

  it("a tampered purpose breaks the HMAC — a filing state can never become an outreach store", () => {
    const plain = createOutlookState("user-1");
    const parts = plain.cookieValue.split(".");
    // forge: splice a purpose segment into the signed region, keep the old sig
    const forged = [parts[0], parts[1], "outreach", parts[2], parts[3]].join(".");
    expect(verifyOutlookState(forged, plain.state, "user-1").ok).toBe(false);
    // and the wrong user still fails even with a valid outreach state
    const o = createOutlookState("user-1", null, "outreach");
    expect(verifyOutlookState(o.cookieValue, o.state, "user-2").ok).toBe(false);
  });

  it("rejects a purpose that could break the dot-delimited payload", () => {
    expect(() => createOutlookState("user-1", null, "out.reach")).toThrow();
  });
});

// ─── 3. Routes: superadmin gating + no fallback (static guards) ──────────────

describe("route gating + no-fallback statics", () => {
  it("connect-outreach is superadmin-gated with the /api/command guard and sends the outreach scopes", () => {
    const src = read("app/api/integrations/outlook/connect-outreach/route.ts");
    expect(src).toContain("hasSuperAdminPowers");
    expect(src).toContain("status: 403");
    // the guard runs before the redirect is built
    expect(src.indexOf("hasSuperAdminPowers")).toBeLessThan(src.indexOf("buildAuthorizeUrl"));
    expect(src).toContain('createOutlookState(session.user.id, null, "outreach")');
    expect(src).toContain("OUTREACH_OUTLOOK_SCOPE_STRING");
    expect(src).toContain("outreachOAuthConfig");
  });

  it("the callback branches on the SIGNED state's purpose, re-checks superadmin, and stores the member identity", () => {
    const src = read("app/api/integrations/outlook/callback/route.ts");
    const branch = src.slice(src.indexOf('verified.purpose === "outreach"'));
    expect(branch.length).toBeGreaterThan(0);
    expect(branch).toContain("hasSuperAdminPowers(session)");
    expect(branch).toContain("fetchGraphMe");
    expect(branch).toContain("storeOutreachConnection");
    expect(branch.indexOf("hasSuperAdminPowers")).toBeLessThan(branch.indexOf("exchangeCodeForTokens"));
    expect(branch.indexOf("fetchGraphMe")).toBeLessThan(branch.indexOf("storeOutreachConnection"));
  });

  it("neither route touches SendGrid or the legacy outreach send path (code, not prose)", () => {
    for (const p of [
      "app/api/integrations/outlook/connect-outreach/route.ts",
      "app/api/integrations/outlook/callback/route.ts",
      "lib/integrations/outlook/outreach-connect.ts",
    ]) {
      const src = read(p);
      // No SendGrid import/client in any form (the word may appear in comments
      // documenting its absence — that is prose, not a call path).
      expect(src).not.toMatch(/@sendgrid|sgMail|sendViaSendGrid|SENDGRID_API_KEY/);
      expect(src).not.toContain("sendProspectOutreach");
      expect(src).not.toMatch(/from\s+"@\/lib\/email"/);
    }
  });

  it("the dispatch kill-switch + gates read unchanged (connection work altered no dispatch semantics)", () => {
    const src = read("lib/outreach/graph-dispatch.ts");
    expect(src).toContain('process.env.OUTREACH_DISPATCH_ENABLED === "true"');
    expect(src).toContain("kill_switch_off");
    expect(src).toContain("no_outreach_connection");
    expect(src).toContain("connection_needs_reconnect");
    expect(src).toContain("sync_stale");
    expect(src).toContain('purpose: "outreach"');
    expect(src).not.toContain("outreach-connect"); // dispatch never imports the connect flow
  });
});

// ─── 4. Callback storage semantics (mocked token exchange results) ───────────

type Call = { method: string; args: unknown };
function makeDb(opts: {
  filingSameAccount?: boolean;
  existingOutreach?: { id: string; microsoftUserId: string } | null;
}) {
  const calls: Call[] = [];
  const db = {
    outlookConnection: {
      findFirst: jest.fn(async (q: { where?: { purpose?: string } }) => {
        calls.push({ method: "findFirst", args: q });
        if (q.where?.purpose === "filing") return opts.filingSameAccount ? { id: "filing-1" } : null;
        if (q.where?.purpose === "outreach") return opts.existingOutreach ?? null;
        return null;
      }),
      update: jest.fn(async (q: { where: { id: string } }) => {
        calls.push({ method: "update", args: q });
        return { id: q.where.id };
      }),
      create: jest.fn(async (q: unknown) => {
        calls.push({ method: "create", args: q });
        return { id: "new-conn" };
      }),
      deleteMany: jest.fn(async (q: unknown) => {
        calls.push({ method: "deleteMany", args: q });
        return { count: 0 };
      }),
    },
  };
  return { db: db as unknown as OutreachConnectDb, mock: db.outlookConnection, calls };
}

describe("storeOutreachConnection (the callback's outreach store)", () => {
  it("SUFFICIENT scopes → one healthy purpose:'outreach' row with the MEMBER identity and encrypted tokens", async () => {
    const { db, mock } = makeDb({ existingOutreach: null });
    const res = await storeOutreachConnection(db, { userId: "user-1", me: ME, tokens: tokens(FULL_SCOPE), grantedScopeFallback: OUTREACH_OUTLOOK_SCOPE_STRING, now });
    expect(res).toEqual({ ok: true, connectionId: "new-conn", scopesOk: true });
    expect(mock.create).toHaveBeenCalledTimes(1);
    const data = (mock.create.mock.calls[0][0] as { data: Record<string, unknown> }).data;
    expect(data.purpose).toBe("outreach");
    expect(data.needsReconnect).toBe(false);
    expect(data.lastError).toBeNull();
    expect(data.email).toBe(ME.email); // the member's address — expected and correct
    expect(data.microsoftUserId).toBe(ME.id);
    expect(data.scope).toBe(FULL_SCOPE);
    expect(data.agencyId).toBeNull();
    // tokens are stored encrypted (round-trip proves it), never plaintext
    expect(data.accessToken).not.toBe("at-1");
    expect(decryptSecret(data.accessToken as string)).toBe("at-1");
    expect(decryptSecret(data.refreshToken as string)).toBe("rt-1");
    expect(mock.update).not.toHaveBeenCalled();
  });

  it("INSUFFICIENT scopes (consent not admin-granted) → stored UNUSABLE: needsReconnect + the honest Entra next-action", async () => {
    const { db, mock } = makeDb({ existingOutreach: null });
    const res = await storeOutreachConnection(db, { userId: "user-1", me: ME, tokens: tokens(INSUFFICIENT_SCOPE), grantedScopeFallback: OUTREACH_OUTLOOK_SCOPE_STRING, now });
    expect(res).toEqual({ ok: true, connectionId: "new-conn", scopesOk: false });
    const data = (mock.create.mock.calls[0][0] as { data: Record<string, unknown> }).data;
    expect(data.needsReconnect).toBe(true);
    expect(data.lastError).toBe(MISSING_SHARED_SCOPES_ERROR);
    expect(data.lastError).toContain("grant admin consent for Mail.ReadWrite.Shared and Mail.Send.Shared in Entra");
    expect(data.scope).toBe(INSUFFICIENT_SCOPE); // the GRANTED scopes recorded truthfully
  });

  it("NEVER touches a filing connection: same member account already filed → refuse, zero writes", async () => {
    const { db, mock } = makeDb({ filingSameAccount: true });
    const res = await storeOutreachConnection(db, { userId: "user-1", me: ME, tokens: tokens(FULL_SCOPE), grantedScopeFallback: OUTREACH_OUTLOOK_SCOPE_STRING, now });
    expect(res).toEqual({ ok: false, reason: "account_connected_for_filing" });
    expect(mock.create).not.toHaveBeenCalled();
    expect(mock.update).not.toHaveBeenCalled();
    expect(mock.deleteMany).not.toHaveBeenCalled();
  });

  it("single-connection upsert: a second connect UPDATES the existing outreach row in place (ledger FK preserved)", async () => {
    const { db, mock } = makeDb({ existingOutreach: { id: "oc-1", microsoftUserId: ME.id } });
    const res = await storeOutreachConnection(db, { userId: "user-1", me: ME, tokens: tokens(FULL_SCOPE), grantedScopeFallback: OUTREACH_OUTLOOK_SCOPE_STRING, now });
    expect(res).toEqual({ ok: true, connectionId: "oc-1", scopesOk: true });
    expect(mock.create).not.toHaveBeenCalled();
    const upd = mock.update.mock.calls[0][0] as { where: { id: string }; data: Record<string, unknown> };
    expect(upd.where).toEqual({ id: "oc-1" });
    // same credential reconnecting → delta cursors preserved
    expect(upd.data.inboxDeltaLink).toBeUndefined();
    expect(upd.data.lastInboxSyncAt).toBeUndefined();
    // the at-most-one sweep is scoped to outreach rows only
    const del = mock.deleteMany.mock.calls[0][0] as { where: Record<string, unknown> };
    expect(del.where.purpose).toBe("outreach");
    expect(del.where.id).toEqual({ not: "oc-1" });
  });

  it("a DIFFERENT member credential replacing the old one resets the delta baseline (no unearned freshness)", async () => {
    const { db, mock } = makeDb({ existingOutreach: { id: "oc-1", microsoftUserId: "ms-OLD-member" } });
    await storeOutreachConnection(db, { userId: "user-2", me: ME, tokens: tokens(FULL_SCOPE), grantedScopeFallback: OUTREACH_OUTLOOK_SCOPE_STRING, now });
    const upd = mock.update.mock.calls[0][0] as { where: { id: string }; data: Record<string, unknown> };
    expect(upd.data.inboxDeltaLink).toBeNull();
    expect(upd.data.sentDeltaLink).toBeNull();
    expect(upd.data.lastInboxSyncAt).toBeNull();
  });

  it("no write it makes can reach a filing row: every mutation is keyed by outreach id or filtered purpose:'outreach'", async () => {
    const { db, calls } = makeDb({ existingOutreach: { id: "oc-1", microsoftUserId: ME.id } });
    await storeOutreachConnection(db, { userId: "user-1", me: ME, tokens: tokens(FULL_SCOPE), grantedScopeFallback: OUTREACH_OUTLOOK_SCOPE_STRING, now });
    for (const c of calls) {
      if (c.method === "update") expect((c.args as { where: { id: string } }).where).toEqual({ id: "oc-1" });
      if (c.method === "deleteMany") expect((c.args as { where: { purpose: string } }).where.purpose).toBe("outreach");
      const printed = JSON.stringify(c.args);
      if (c.method !== "findFirst") expect(printed).not.toContain('"filing"');
    }
  });
});

// ─── 5. Disconnect + manual first sync (superadmin actions) ──────────────────

describe("disconnect + manual first sync actions", () => {
  const actionsSrc = read("app/actions/outreach-admin.ts");

  it("disconnect deletes purpose:'outreach' rows ONLY, behind requireSuperAdmin", () => {
    const fn = actionsSrc.slice(
      actionsSrc.indexOf("export async function disconnectOutreachMailboxAction"),
      actionsSrc.indexOf("export async function runOutreachFirstSyncAction"),
    );
    expect(fn).toContain("await requireSuperAdmin()");
    expect(fn).toContain('deleteMany({ where: { purpose: "outreach" } })');
    expect(fn).not.toContain('"filing"');
    // the guard runs before the delete
    expect(fn.indexOf("requireSuperAdmin")).toBeLessThan(fn.indexOf("deleteMany"));
  });

  it("the manual first sync calls syncOutreachMailbox and NOTHING that sends", () => {
    const fn = actionsSrc.slice(actionsSrc.indexOf("export async function runOutreachFirstSyncAction"));
    const body = fn.slice(0, fn.indexOf("\n}"));
    expect(body).toContain("await requireSuperAdmin()");
    expect(body).toContain("syncOutreachMailbox(commandDb, client)");
    expect(body).not.toContain("runGraphDispatchCycle");
    expect(body).not.toContain("createGraphTransport");
    expect(body).not.toContain("processExperimentSends");
    expect(body).not.toContain("sendDraft");
  });

  it("syncOutreachMailbox is read-only mailbox ingestion: never createDraft / sendDraft (mock client asserts)", async () => {
    process.env.OUTREACH_MAILBOX_ADDRESS = "hello@salesprogressorapp.co.uk";
    const mustNotSend = jest.fn(() => {
      throw new Error("MUST NOT SEND during sync");
    });
    const client: GraphMailClient = {
      createDraft: mustNotSend as never,
      sendDraft: mustNotSend as never,
      createReplyDraft: mustNotSend as never,
      getMessage: async () => null,
      getMessageContent: async () => null,
      listDelta: jest.fn(async (_mb: string, folder: string) => ({
        messages: [
          {
            id: `msg-${folder}`,
            conversationId: "conv-1",
            subject: "hi",
            receivedDateTime: now.toISOString(),
            from: { emailAddress: { address: "someone@agency.example" } },
          },
        ],
        cursor: `delta-${folder}`,
        reset: false,
      })),
    };
    const db = {
      outlookConnection: {
        findFirst: jest.fn(async () => ({ id: "oc-1", inboxDeltaLink: null, sentDeltaLink: null })),
        updateMany: jest.fn(async () => ({ count: 1 })),
        update: jest.fn(async () => ({})),
      },
      outreachMailboxMessage: {
        createMany: jest.fn(async (q: { data: unknown[] }) => ({ count: q.data.length })),
        findMany: jest.fn(async () => []),
      },
    } as unknown as DispatchDb;

    const res = await syncOutreachMailbox(db, client, now);
    expect(res).toEqual({ ok: true, ingestedSent: 1, ingestedInbox: 1, cursorAdvanced: true });
    expect(mustNotSend).not.toHaveBeenCalled();
    expect((client.listDelta as jest.Mock).mock.calls.map((c: unknown[]) => c[1])).toEqual(["sentitems", "inbox"]);
    expect((client.listDelta as jest.Mock).mock.calls.every((c: unknown[]) => c[0] === "hello@salesprogressorapp.co.uk")).toBe(true);
    delete process.env.OUTREACH_MAILBOX_ADDRESS;
  });
});

// ─── 6. Status → next-action derivation (all states) ─────────────────────────

describe("deriveOutreachConnectionStatus — the honest next-action table", () => {
  const MAILBOX = "hello@salesprogressorapp.co.uk";
  const base = {
    email: ME.email,
    scope: FULL_SCOPE,
    needsReconnect: false,
    lastError: null as string | null,
    lastInboxSyncAt: new Date(now.getTime() - 5 * 60 * 1000),
  };

  it("not_configured_env: OUTREACH_MAILBOX_ADDRESS missing → 'Set OUTREACH_MAILBOX_ADDRESS'", () => {
    const s = deriveOutreachConnectionStatus(null, { mailboxAddress: null }, now);
    expect(s.status).toBe("not_configured_env");
    expect(s.nextAction).toBe("Set OUTREACH_MAILBOX_ADDRESS");
    expect(s.showConnect).toBe(false);
  });

  it("not_connected → 'Connect outreach mailbox'", () => {
    const s = deriveOutreachConnectionStatus(null, { mailboxAddress: MAILBOX }, now);
    expect(s.status).toBe("not_connected");
    expect(s.nextAction).toBe("Connect outreach mailbox");
    expect(s.showConnect).toBe(true);
    expect(s.showRunFirstSync).toBe(false);
  });

  it("missing_scopes → the Entra consent instruction (wins over needs_reconnect: reconnecting alone cannot fix it)", () => {
    const s = deriveOutreachConnectionStatus(
      { ...base, scope: INSUFFICIENT_SCOPE, needsReconnect: true, lastError: MISSING_SHARED_SCOPES_ERROR, lastInboxSyncAt: null },
      { mailboxAddress: MAILBOX },
      now,
    );
    expect(s.status).toBe("missing_scopes");
    expect(s.nextAction).toBe("Grant admin consent for Mail.ReadWrite.Shared and Mail.Send.Shared in Entra, then reconnect");
    expect(s.detail).toBe(MISSING_SHARED_SCOPES_ERROR);
    expect(s.showReconnect).toBe(true);
    expect(s.showRunFirstSync).toBe(false);
  });

  it("needs_reconnect → 'Sign in again'", () => {
    const s = deriveOutreachConnectionStatus({ ...base, needsReconnect: true }, { mailboxAddress: MAILBOX }, now);
    expect(s.status).toBe("needs_reconnect");
    expect(s.nextAction).toBe("Sign in again");
    expect(s.showReconnect).toBe(true);
  });

  it("unhealthy (lastError) → the error shown verbatim as the next action", () => {
    const s = deriveOutreachConnectionStatus({ ...base, lastError: "outreach sync failed: 429 throttled" }, { mailboxAddress: MAILBOX }, now);
    expect(s.status).toBe("unhealthy");
    expect(s.nextAction).toBe("outreach sync failed: 429 throttled");
    expect(s.showRunFirstSync).toBe(true);
  });

  it("never_synced → the manual read-only 'Run first sync now' affordance (the cron sync is kill-switch-blocked)", () => {
    const s = deriveOutreachConnectionStatus({ ...base, lastInboxSyncAt: null }, { mailboxAddress: MAILBOX }, now);
    expect(s.status).toBe("never_synced");
    expect(s.nextAction).toBe("Run first sync now");
    expect(s.showRunFirstSync).toBe(true);
    expect(s.detail).toContain("kill-switch");
    expect(s.detail).toContain("sends nothing");
  });

  it("a sync older than 35 minutes is NOT healthy — unhealthy with a run-sync affordance", () => {
    const s = deriveOutreachConnectionStatus(
      { ...base, lastInboxSyncAt: new Date(now.getTime() - 36 * 60 * 1000) },
      { mailboxAddress: MAILBOX },
      now,
    );
    expect(s.status).toBe("unhealthy");
    expect(s.showRunFirstSync).toBe(true);
  });

  it("healthy: synced within 35 minutes — and the detail still says connection ≠ sending", () => {
    const s = deriveOutreachConnectionStatus(base, { mailboxAddress: MAILBOX }, now);
    expect(s.status).toBe("healthy");
    expect(s.showConnect).toBe(false);
    expect(s.showReconnect).toBe(false);
    expect(s.showDisconnect).toBe(true);
    expect(s.detail).toContain("sends nothing");
  });
});
