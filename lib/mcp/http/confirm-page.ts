// lib/mcp/http/confirm-page.ts
//
// The secure human-approval web flow for MCP-proposed significant actions (send email,
// confirm milestone). It REUSES the existing persistent-approval store + the real TSP
// credential primitives — it is NOT a parallel approval system. Security model:
//
//   • GET is READ-ONLY: it renders a sign-in page (if there's no session) or a review
//     page showing EXACTLY the immutable action bound to the approval. It NEVER mutates
//     approval state, so opening / prefetching / scanning a link has no effect.
//   • Approve/Reject are explicit authenticated POSTs with a CSRF token.
//   • Identity comes from an INDEPENDENT browser session established with real TSP
//     credentials (verifyTspCredentials) — NEVER from an `as` query param, link
//     possession, or the MCP bearer token. The session user must BE the approval's bound
//     actor, enforced in the DB UPDATE (actor_user_id = confirming user).
//   • The displayed content is the `display` stored on the approval at preview time
//     (derived from the same inputs as payload_hash), so what's shown is what executes.

import type { Request, Response } from "express";
import type { PrismaClient } from "@prisma/client";
import { createHmac, timingSafeEqual } from "node:crypto";
import { verifyTspCredentials } from "@/lib/mcp/oauth/credential-auth";
import { activatePersistentApproval, rejectPersistentApproval } from "@/lib/mcp/actions/persistence";

const SESSION_COOKIE = "tsp_confirm_session";
const SESSION_TTL_MS = 30 * 60 * 1000;
const secret = () => process.env.NEXTAUTH_SECRET || "synthetic-dev-only";
const sign = (data: string) => createHmac("sha256", secret()).update(data).digest("base64url");
import { esc, shell } from "./approval-shell";
export function eq(a: string, b: string): boolean { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); }

// ── session (signed cookie) ──────────────────────────────────────────────────
// NOTE: this signed-cookie session + the credential login below are the STANDALONE
// (dev harness / isolated regression) identity path. The IN-APP production path rebases
// the same render + CSRF + bound-actor logic on the genuine NextAuth session — see
// app/confirm-action/* which reuses the exported helpers here with getServerSession.
export interface Session { uid: string; name: string }
function makeSessionCookie(uid: string, name: string): string {
  const payload = Buffer.from(JSON.stringify({ uid, name, exp: Date.now() + SESSION_TTL_MS })).toString("base64url");
  const val = `${payload}.${sign(payload)}`;
  return `${SESSION_COOKIE}=${val}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_MS / 1000}`;
}
function readSession(req: Request): Session | null {
  const raw = (req.headers.cookie ?? "").split(/;\s*/).find((c) => c.startsWith(`${SESSION_COOKIE}=`))?.slice(SESSION_COOKIE.length + 1);
  if (!raw) return null;
  const [payload, mac] = raw.split(".");
  if (!payload || !mac || !eq(mac, sign(payload))) return null;
  try {
    const d = JSON.parse(Buffer.from(payload, "base64url").toString()) as { uid: string; name: string; exp: number };
    if (!d.uid || d.exp < Date.now()) return null;
    return { uid: d.uid, name: d.name };
  } catch { return null; }
}
// CSRF token bound to the session user + the specific approval ref.
export const csrf = (uid: string, ref: string) => sign(`csrf:${uid}:${ref}`);

// ── approval row ─────────────────────────────────────────────────────────────
interface ApprovalDisplayRow { label: string; value: string }
// R3 (obs #10): optional grounding correspondence shown on the approval page so the human can INSPECT
// the evidence — both the original and any correcting email, each with its source identity, subject and
// received date. `role` distinguishes them ("Original" / "Correction" / "Evidence").
interface ApprovalEvidenceItem { role: string; from: string | null; subject: string | null; receivedAt: string | null }
export interface ApprovalDisplay {
  stepReview?: { snapshot: string };
  portalInvitation?: import("@/lib/services/mcp-invite").InviteSelection & { stateVersion: string };
  replacementReview?: {request:import("../replacement-tools-canonical").ReplacementRequest;snapshot:string};
  partyEdit?: { request: import("../actions/sale-parties").PartyRequest; snapshot: string };
  enquiryProgress?: { request: import("@/lib/services/mcp-enquiry-progress").EnquiryProgress; snapshot: string };
  enquiryClose?: { code: string; snapshot: string };
  referralEdit?: { request: import("@/lib/services/mcp-referral-fees").ReferralChange; snapshot: string };
  professionalEdit?: { request: import("../actions/professional-directory").ProfessionalRequest; snapshot: string };
  contactRemoval?: { request: import("../actions/sale-parties").RemovalRequest; snapshot: string };
  fileAssignment?: { request: import("@/lib/services/mcp-file-assignment").FileAssignment; snapshot: string };
  chainCompose?: { request: import("@/lib/services/mcp-composed-mail").ComposedChainEmail; snapshot: string };
  chainMail?: { request: import("../actions/chain-agent-mail").ChainMail; snapshot: string };
  chaseReview?: { request: import("@/lib/services/mcp-chase-steps").ChaseReview; snapshot: string };
  taskHandover?: { request: import("@/lib/services/mcp-task-requests").TaskReview; snapshot: string };
  detailsReview?: { saleRef: string; snapshot: string };
  setupChoice?: { request: import("@/lib/services/mcp-sale-setup").SetupChoice; snapshot: string };
  queueEdit?: { request: import("@/lib/services/mcp-mail-preview").QueueEdit; snapshot: string };
  feeReply?: { request: import("@/lib/services/mcp-billing-adjustment").FeeReply; snapshot: string };
  emailDecision?: { request: import("../actions/email-decision").EmailDecision; snapshot: string };
  activityChange?: { request: import("../actions/activity-entry").ActivityChange; snapshot: string };
  exchangePlan?: { request: import("@/lib/mcp/actions/exchange-plan").ExchangePlanAction; snapshot: string };
  personMatch?: { request: import("@/lib/services/mcp-linked-people").PersonMatch; snapshot: string };
  writingStyleReview?: { snapshot: string };
  photoReview?: { version:string };
  mailReview?: { change: import("../actions/account-requests").UnfiledMail | import("../actions/account-requests").SyncInbox | import("../actions/account-requests").DisconnectInbox | import("../actions/account-requests").StopSending | import("../actions/account-requests").SenderAction; snapshot: string };
  requestReview?: { change: Extract<import("../actions/account-requests").PersonalChange, {operation: "taskRequest"}>; snapshot: string };
  taskReview?: { change: import("../actions/account-requests").PrivateTaskChange; snapshot: string };
  directoryReview?: import("@/lib/services/professional-selection").DirectoryChoice | null;
  supportFileReview?: { ref: import("../actions/account-requests").SupportFile; stateVersion: string };
  memoReview?: { ref: import("../actions/sale-draft-requests").DraftMemo; stateVersion: string };
  importReview?: { change: import("../actions/sale-import").SaleImport; state: string };
  clientImportReview?: { change: import("../actions/sale-import").ClientImport; state: string };
  draftReview?: { change: import("../actions/sale-draft-requests").DraftChange; snapshot: string };
  designReview?: { change: import("../actions/account-requests").DesignChange; snapshot: string };
  signatureReview?: { change: import("../actions/account-requests").SignatureChange; snapshot: string };
  wordingReview?: { change: import("../actions/account-requests").WordingChange; snapshot: string };
  clientReview?: { change: import("../actions/account-requests").ClientChange; snapshot: string };
  agencyMemberReview?: { change: Extract<import("../actions/account-requests").BusinessChange, { operation: "agencyMember" | "cancelTeamInvitation" | "teamInvitation" | "progressionMember" }>; snapshot: string };
  invoiceReview?: { change: Extract<import("../actions/account-requests").BusinessChange, { operation: "invoicePayment" | "invoiceOption" | "removeInvoiceLogo" | "sendClientInvoice" }>; snapshot: string };
  connectionReview?: { change: Extract<import("../actions/account-requests").BusinessChange, { operation: "connectionResponse" }>; snapshot: string };
  feedbackReview?: { change: import("../actions/account-requests").HelpFeedback; snapshot: string };
  crmReview?: { change: Extract<import("../actions/account-requests").SupportChange, { operation: "requestCrm" }>; snapshot: string };
  portalReview?: { change: Extract<import("../actions/account-requests").BusinessChange, { operation: "portal" | "invitationMode" }>; snapshot: string };
  partnerReview?: { change: import("../actions/account-requests").PartnerChange; snapshot: string };
  kind: "email" | "milestone" | "chain_resolution" | "account"; propertyAddress: string; heading: string; rows: ApprovalDisplayRow[]; body?: string; bodyLabel?: string; evidence?: ApprovalEvidenceItem[] }
export interface ApprovalRecord { id: string; grant_id?: string | null; actor_user_id: string; status: string; display: ApprovalDisplay | null; expires_at: Date; confirmed_at: Date | null }
export async function loadApproval(authDb: PrismaClient, ref: string): Promise<ApprovalRecord | null> {
  const rows = await authDb.$queryRaw<ApprovalRecord[]>`SELECT id, grant_id, actor_user_id, status, display, expires_at, confirmed_at FROM "McpApproval" WHERE id = ${ref}`;
  return rows[0] ?? null;
}
// Effective lifecycle for display (does NOT mutate).
export function lifecycle(a: ApprovalRecord): "pending" | "approved" | "rejected" | "expired" | "executed" {
  if (a.status === "proposed") return new Date(a.expires_at).getTime() < Date.now() ? "expired" : "pending";
  if (a.status === "rejected") return "rejected";
  if (a.status === "executed") return "executed";
  if (a.status === "approved") return "approved";
  return "expired";
}

// The approval and OAuth review pages share the same authentication shell.

// R3 (obs #10): identify a non-production (staging/preview) approval page so a reviewer never mistakes
// a staging confirmation for a live one. Production shows no banner.
export function isStagingEnv(): boolean {
  const v = process.env.VERCEL_ENV;
  if (v) return v !== "production";
  const base = (process.env.MCP_PUBLIC_BASE_URL || process.env.NEXT_PUBLIC_BASE_URL || "").toLowerCase();
  return base.includes("staging") || base.includes("preview") || base.includes("localhost");
}
const stagingBanner = () => (isStagingEnv() ? `<div class="staging">STAGING · test environment</div>` : "");

export function loginPage(ref: string, error?: string): string {
  return shell("Approval waiting", `
    ${stagingBanner()}
    <h1>An action is waiting for your approval</h1>
    <p class="sub">Sign in with your Sales Progressor account to see exactly what it is and approve or reject it. The assistant cannot approve its own actions.</p>
    ${error ? `<div class="err" style="margin-top:14px">${esc(error)}</div>` : ""}
    <form method="post" action="/confirm-action/login?ref=${encodeURIComponent(ref)}">
      <label>Email</label><input name="email" type="email" autocomplete="username" autofocus/>
      <label>Password</label><input name="password" type="password" autocomplete="current-password"/>
      <label>Authenticator code (if 2FA is on)</label><input name="totp" inputmode="numeric" autocomplete="one-time-code"/>
      <div class="actions"><button class="btn btn-primary" type="submit">Sign in</button></div>
    </form>`);
}

// Canonical email presentation for an email approval: sender header + message/signature body,
// mirroring how the email itself reads. For non-email actions the message (if any) renders in a
// quiet panel under its label.
function bodyBlock(d: ApprovalDisplay): string {
  if (!d.body) return "";
  if (d.kind === "email") {
    const from = d.rows.find((r) => /^(from|sender)$/i.test(r.label))?.value;
    const to = d.rows.find((r) => /^(to|recipient)$/i.test(r.label))?.value;
    const head = from || to ? `<div class="efrom">${from ? `From <b>${esc(from)}</b>` : ""}${from && to ? " · " : ""}${to ? `To ${esc(to)}` : ""}</div>` : "";
    return `<p class="seclabel">${esc(d.bodyLabel ?? "Message")}</p><div class="email">${head}<div class="ebody">${esc(d.body)}</div></div>`;
  }
  return `<p class="seclabel">${esc(d.bodyLabel ?? "Details")}</p><div class="msg">${esc(d.body)}</div>`;
}

export function reviewPage(a: ApprovalRecord, sess: Session): string {
  if (a.actor_user_id !== sess.uid) return invalidLinkPage();
  const d = a.display;
  // Defensive: a display missing or lacking a well-formed rows array must NEVER throw (which SSRs as a
  // raw HTTP 500). Render a graceful notice instead. Every action type must supply { heading,
  // propertyAddress, rows[] }; anything else is treated as undisplayable.
  if (!d || !Array.isArray(d.rows)) return outcomePage("This action can no longer be displayed. Ask the assistant to prepare it again.", false, { heading: "Can't display this", tone: "neutral" });
  // For email approvals the recipient/subject stay in the key-value facts; the message itself renders in
  // the canonical email block below, so the From line isn't duplicated.
  const factRows = d.kind === "email" ? d.rows.filter((r) => !/^(from|sender)$/i.test(r.label)) : d.rows;
  const facts = factRows.length ? `<div class="kv">${factRows.map((r) => `<div><span class="k">${esc(r?.label)}</span><span class="v">${esc(r?.value)}</span></div>`).join("")}</div>` : "";
  // R3: grounding correspondence, so the human can inspect the evidence (original + any correction):
  // source identity, subject, received date, before authorising.
  const evidence = Array.isArray(d.evidence) && d.evidence.length
    ? `<p class="seclabel">Evidence</p><div class="ev">${d.evidence.map((e) => `<div class="item"><div class="role">${esc(e.role)}${e.from ? ` · ${esc(e.from)}` : ""}</div><div class="meta">${esc(e.subject ?? "(no subject)")}${e.receivedAt ? ` · received ${esc(e.receivedAt)}` : ""}</div></div>`).join("")}</div>`
    : "";
  const heading = d.heading || "Review this action";
  const token = csrf(sess.uid, a.id);
  // Expiry: a live, reduced-motion-safe countdown (compact variant of the canonical countdown's
  // presentation: tabular digits + label). Server-rendered initial value so it reads correctly even
  // before the inline tick runs; no external dependency.
  const expMs = new Date(a.expires_at).getTime();
  const initLeft = Math.max(0, Math.round((expMs - Date.now()) / 1000));
  const initMMSS = `${Math.floor(initLeft / 60)}:${String(initLeft % 60).padStart(2, "0")}`;
  return shell(heading, `
    ${stagingBanner()}
    <h1>${esc(heading)}</h1>
    ${d.propertyAddress ? `<p class="addr">${esc(d.propertyAddress)}</p>` : ""}
    <p class="id">Signed in as ${esc(sess.name)}</p>
    <p class="lead">Please review exactly what you are authorising.</p>
    ${facts}
    ${bodyBlock(d)}
    ${evidence}
    <div class="consent">You are <b>approving</b> this action. Nothing happens yet. After you approve, the assistant carries out exactly this, once. Approving and carrying out are separate steps, and you can reject instead.</div>
    <p class="exp" data-exp="${expMs}">Expires in <span class="exp-v">${esc(initMMSS)}</span></p>
    <form method="post" action="/confirm-action/decide">
      <input type="hidden" name="ref" value="${esc(a.id)}"/>
      <input type="hidden" name="csrf" value="${esc(token)}"/>
      <div class="actions">
        <button class="btn btn-ghost" type="submit" name="decision" value="reject">Reject</button>
        <button class="btn btn-primary" type="submit" name="decision" value="approve">Approve</button>
      </div>
    </form>
    <p class="note">Nothing is sent or changed until you approve.</p>
    <script>(function(){var e=document.querySelector('.exp[data-exp]');if(!e)return;var t=+e.getAttribute('data-exp'),v=e.querySelector('.exp-v');function p(n){return(n<10?'0':'')+n}function f(){var s=Math.max(0,Math.round((t-Date.now())/1000));if(s<=0){v.textContent='expired';e.classList.remove('exp-soon');e.firstChild.textContent='Approval ';return}v.textContent=Math.floor(s/60)+':'+p(s%60);if(s<=120)e.classList.add('exp-soon');setTimeout(f,(t-Date.now())%1000||1000)}f()})();</script>`);
}

// Every terminal state (approved / executed / rejected / expired / invalid / identity / error) renders
// through this one minimal card. `tone` sets the status dot; `heading` is the provider-independent
// headline. Wording never implies execution for an approve-only outcome.
type OutcomeTone = "positive" | "neutral" | "negative";
export function outcomePage(message: string, ok: boolean, opts?: { heading?: string; tone?: OutcomeTone }): string {
  const tone: OutcomeTone = opts?.tone ?? (ok ? "positive" : "neutral");
  const heading = opts?.heading ?? (ok ? "Done" : "Notice");
  const glyph = tone === "positive" ? "&#10003;" : tone === "negative" ? "!" : "&#8226;";
  return shell(heading, `
    ${stagingBanner()}
    <div class="state state-${tone}"><span class="dot" aria-hidden="true">${glyph}</span><h1>${esc(heading)}</h1></div>
    <p class="sub">${esc(message)}</p>
    <p class="note">Return to your conversation to continue.</p>`, true);
}

// Canonical copy for a non-pending (terminal) lifecycle state — shared by the standalone handler
// and the in-app route so the wording is identical. Provider-independent; never implies execution
// for an approve-only outcome.
export function terminalOutcomePage(state: "approved" | "rejected" | "expired" | "executed"): string {
  switch (state) {
    case "approved": return outcomePage("This action is approved. The assistant can now carry it out.", true, { heading: "Action approved", tone: "positive" });
    case "executed": return outcomePage("This action has already been carried out.", true, { heading: "Already completed", tone: "neutral" });
    case "rejected": return outcomePage("This action was rejected and will not be carried out.", true, { heading: "Action rejected", tone: "neutral" });
    case "expired": return outcomePage("This request is no longer valid. Ask the assistant to prepare it again.", false, { heading: "Approval expired", tone: "neutral" });
  }
}
export const invalidLinkPage = () => outcomePage("This approval link isn't valid. Ask the assistant to prepare the action again.", false, { heading: "Link not valid", tone: "neutral" });

// ── handlers ───────────────────────────────────────────────────────────────
// GET /confirm-action?ref=… — READ-ONLY. Sign-in page or review page; never mutates.
export function handleConfirmGet(authDb: PrismaClient) {
  return async (req: Request, res: Response): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    const ref = String(req.query.ref ?? "");
    const a = ref ? await loadApproval(authDb, ref) : null;
    if (!a) { res.status(404).type("html").send(invalidLinkPage()); return; }
    const state = lifecycle(a);
    if (state !== "pending") { res.type("html").send(terminalOutcomePage(state)); return; }
    const sess = readSession(req);
    if (!sess) { res.type("html").send(loginPage(ref)); return; }
    res.type("html").send(reviewPage(a, sess));
  };
}

// POST /confirm-action/login?ref=… — establish the session, then back to the review.
export function handleConfirmLogin(authDb: PrismaClient) {
  return async (req: Request, res: Response): Promise<void> => {
    const ref = String(req.query.ref ?? "");
    const principal = await verifyTspCredentials(authDb, { email: String(req.body?.email ?? ""), password: String(req.body?.password ?? ""), totp: String(req.body?.totp ?? "") });
    if (!principal) { res.status(401).type("html").send(loginPage(ref, "We couldn't sign you in. Check your email, password and authenticator code.")); return; }
    res.setHeader("Set-Cookie", makeSessionCookie(principal.userId, principal.name));
    res.redirect(`/confirm-action?ref=${encodeURIComponent(ref)}`);
  };
}

// POST /confirm-action/decide — the ONLY mutating endpoint. Authenticated session +
// CSRF + bound-actor (the DB UPDATE requires actor_user_id = the session user).
export function handleConfirmDecide(authDb: PrismaClient) {
  const exec = async (sql: string, params: unknown[]) => (await authDb.$queryRawUnsafe(sql, ...(params as unknown[]))) as Array<Record<string, unknown>>;
  return async (req: Request, res: Response): Promise<void> => {
    const sess = readSession(req);
    const ref = String(req.body?.ref ?? "");
    const decision = String(req.body?.decision ?? "");
    const token = String(req.body?.csrf ?? "");
    if (!sess) { res.status(401).type("html").send(loginPage(ref, "Your session expired. Please sign in again.")); return; }
    if (!ref || !eq(token, csrf(sess.uid, ref))) { res.status(403).type("html").send(outcomePage("This link didn't check out. Reopen the approval from your conversation.", false, { heading: "Couldn't continue", tone: "negative" })); return; }
    const a = await loadApproval(authDb, ref);
    if (!a || lifecycle(a) !== "pending") { res.type("html").send(outcomePage("This action has already been dealt with.", false, { heading: "No longer pending", tone: "neutral" })); return; }
    if (a.actor_user_id !== sess.uid) { res.status(403).type("html").send(outcomePage("This request was made for a different account. Sign in as that person to review it.", false, { heading: "Different account", tone: "negative" })); return; }
    if (decision === "approve") {
      const ok = await activatePersistentApproval(exec, ref, sess.uid);
      res.type("html").send(ok ? terminalOutcomePage("approved") : outcomePage("This action couldn't be approved. It may have expired.", false, { heading: "Couldn't approve", tone: "neutral" }));
    } else {
      const ok = await rejectPersistentApproval(exec, ref, sess.uid);
      res.type("html").send(ok ? terminalOutcomePage("rejected") : outcomePage("This action couldn't be rejected. It may have expired.", false, { heading: "Couldn't reject", tone: "neutral" }));
    }
  };
}
