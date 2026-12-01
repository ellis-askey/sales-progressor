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
const esc = (s: string) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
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
export interface ApprovalDisplay { kind: "email" | "milestone" | "chain_resolution"; propertyAddress: string; heading: string; rows: ApprovalDisplayRow[]; body?: string; bodyLabel?: string; evidence?: ApprovalEvidenceItem[] }
export interface ApprovalRecord { id: string; actor_user_id: string; status: string; display: ApprovalDisplay | null; expires_at: Date; confirmed_at: Date | null }
export async function loadApproval(authDb: PrismaClient, ref: string): Promise<ApprovalRecord | null> {
  const rows = await authDb.$queryRaw<ApprovalRecord[]>`SELECT id, actor_user_id, status, display, expires_at, confirmed_at FROM "McpApproval" WHERE id = ${ref}`;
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

// ── branded pages ────────────────────────────────────────────────────────────
const CORAL = "#FF6B4A";
function shell(title: string, inner: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>${esc(title)}</title>
  <style>
    :root{color-scheme:light}
    body{font-family:-apple-system,system-ui,Segoe UI,sans-serif;background:#f3f4f6;margin:0;color:#111827;display:flex;min-height:100vh;align-items:flex-start;justify-content:center;padding:32px 16px}
    .card{background:#fff;border:1px solid #e5e7eb;border-radius:16px;max-width:560px;width:100%;overflow:hidden;box-shadow:0 10px 40px rgba(0,0,0,.08)}
    .bar{height:4px;background:${CORAL}}
    .pad{padding:26px 30px}
    .brand{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#6b7280;margin:0 0 2px}
    h1{font-size:20px;margin:0 0 6px}
    p{color:#4b5563;font-size:14px;line-height:1.55;margin:0 0 14px}
    .addr{font-size:13px;color:#6b7280;margin:0 0 18px}
    .kv{border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;margin:0 0 16px}
    .kv div{display:flex;gap:12px;padding:10px 14px;font-size:13px;border-top:1px solid #f0f1f3}
    .kv div:first-child{border-top:0}
    .kv .k{color:#6b7280;flex:0 0 120px}
    .kv .v{color:#111827;word-break:break-word}
    .msg{white-space:pre-wrap;background:#f9fafb;border:1px solid #e5e7eb;border-radius:12px;padding:14px;font-size:13px;line-height:1.6;margin:0 0 18px}
    .lbl{font-size:12px;color:#6b7280;margin:0 0 6px}
    label{display:block;font-size:12px;color:#6b7280;margin:12px 0 4px}
    input{width:100%;box-sizing:border-box;border:1px solid #d1d5db;border-radius:10px;padding:11px 12px;font-size:14px}
    .row{display:flex;gap:10px;margin-top:20px}
    button{flex:1;border:0;border-radius:10px;padding:13px;font-size:14px;font-weight:600;cursor:pointer}
    .approve{background:${CORAL};color:#fff}
    .reject{background:#fff;color:#b91c1c;border:1px solid #e5b4b4}
    .signin{background:${CORAL};color:#fff;width:100%}
    .err{background:#fef2f2;border:1px solid #fecaca;color:#b91c1c;border-radius:8px;padding:9px 11px;font-size:13px;margin:0 0 10px}
    .note{font-size:12px;color:#9ca3af;margin-top:16px}
    .big{font-size:15px;font-weight:600;margin:0 0 6px}
    .staging{background:#fef3c7;border:1px solid #fcd34d;color:#92400e;border-radius:8px;padding:8px 11px;font-size:12px;font-weight:600;margin:0 0 14px}
    .ev{border:1px solid #e5e7eb;border-radius:12px;margin:0 0 16px;overflow:hidden}
    .ev h2{font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:#6b7280;margin:0;padding:10px 14px;background:#f9fafb;border-bottom:1px solid #f0f1f3}
    .ev .item{padding:10px 14px;font-size:13px;border-top:1px solid #f0f1f3}
    .ev .item:first-of-type{border-top:0}
    .ev .role{font-weight:600;color:#111827}
    .ev .meta{color:#6b7280;font-size:12px;margin-top:2px}
    .exec{background:#eff6ff;border:1px solid #bfdbfe;color:#1e40af;border-radius:8px;padding:9px 11px;font-size:12px;line-height:1.5;margin:0 0 4px}
  </style></head><body><div class="card"><div class="bar"></div><div class="pad">${inner}</div></div></body></html>`;
}

// R3 (obs #10): identify a non-production (staging/preview) approval page so a reviewer never mistakes
// a staging confirmation for a live one. Production shows no banner.
function isStagingEnv(): boolean {
  const v = process.env.VERCEL_ENV;
  if (v) return v !== "production";
  const base = (process.env.MCP_PUBLIC_BASE_URL || process.env.NEXT_PUBLIC_BASE_URL || "").toLowerCase();
  return base.includes("staging") || base.includes("preview") || base.includes("localhost");
}
const stagingBanner = () => (isStagingEnv() ? `<div class="staging">STAGING — this is a test environment. Approving here affects staging data only.</div>` : "");
function loginPage(ref: string, error?: string): string {
  return shell("Sign in to approve", `
    <p class="brand">The Sales Progressor</p>
    <h1>Sign in to review this action</h1>
    <p>Claude has asked you to authorise an action. Sign in with your TSP account to see exactly what it is and approve or reject it. Claude cannot approve its own actions.</p>
    ${error ? `<div class="err">${esc(error)}</div>` : ""}
    <form method="post" action="/confirm-action/login?ref=${encodeURIComponent(ref)}">
      <label>Email</label><input name="email" type="email" autocomplete="username" autofocus/>
      <label>Password</label><input name="password" type="password" autocomplete="current-password"/>
      <label>Authenticator code (if 2FA is on)</label><input name="totp" inputmode="numeric" autocomplete="one-time-code"/>
      <div class="row"><button class="signin" type="submit">Sign in</button></div>
    </form>`);
}
export function reviewPage(a: ApprovalRecord, sess: Session): string {
  const d = a.display;
  // Defensive: a display missing or lacking a well-formed rows array must NEVER throw (which SSRs as a
  // raw HTTP 500). Render a graceful notice instead. Every action type must supply { heading,
  // propertyAddress, rows[] }; anything else is treated as undisplayable.
  if (!d || !Array.isArray(d.rows)) return outcomePage("This action can no longer be displayed. Please ask Claude to prepare it again.", false);
  const rows = d.rows.map((r) => `<div><span class="k">${esc(r?.label)}</span><span class="v">${esc(r?.value)}</span></div>`).join("");
  const body = d.body ? `<p class="lbl">${esc(d.bodyLabel ?? "Details")}</p><div class="msg">${esc(d.body)}</div>` : "";
  // R3: grounding correspondence, so the human can inspect the evidence (both original + correction) —
  // source identity, subject, received date — before authorising.
  const evidence = Array.isArray(d.evidence) && d.evidence.length
    ? `<div class="ev"><h2>Evidence</h2>${d.evidence.map((e) => `<div class="item"><div class="role">${esc(e.role)}${e.from ? ` · ${esc(e.from)}` : ""}</div><div class="meta">${esc(e.subject ?? "(no subject)")}${e.receivedAt ? ` — received ${esc(e.receivedAt)}` : ""}</div></div>`).join("")}</div>`
    : "";
  const heading = d.heading || "Review this action";
  const token = csrf(sess.uid, a.id);
  return shell(heading, `
    ${stagingBanner()}
    <p class="brand">The Sales Progressor · signed in as ${esc(sess.name)}</p>
    <h1>${esc(heading)}</h1>
    <p class="addr">${esc(d.propertyAddress ?? "")}</p>
    <p class="big">Please review exactly what you are authorising:</p>
    <div class="kv">${rows}</div>
    ${evidence}
    ${body}
    <div class="exec">You are <strong>approving</strong> this action. Nothing happens now — after you approve, Claude <strong>executes</strong> exactly this, once. Approval and execution are separate steps; you can reject instead.</div>
    <form method="post" action="/confirm-action/decide">
      <input type="hidden" name="ref" value="${esc(a.id)}"/>
      <input type="hidden" name="csrf" value="${esc(token)}"/>
      <div class="row">
        <button class="reject" type="submit" name="decision" value="reject">Reject</button>
        <button class="approve" type="submit" name="decision" value="approve">Approve this action</button>
      </div>
    </form>
    <p class="note">Approving authorises exactly the above. Nothing is sent or changed until you approve.</p>`);
}
export function outcomePage(message: string, ok: boolean): string {
  return shell(ok ? "Done" : "Notice", `
    <p class="brand">The Sales Progressor</p>
    <h1>${ok ? "All set" : "Notice"}</h1>
    <p>${esc(message)}</p>
    <p class="note">You can close this tab and return to your Claude conversation.</p>`);
}

// ── handlers ───────────────────────────────────────────────────────────────
// GET /confirm-action?ref=… — READ-ONLY. Sign-in page or review page; never mutates.
export function handleConfirmGet(authDb: PrismaClient) {
  return async (req: Request, res: Response): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    const ref = String(req.query.ref ?? "");
    const a = ref ? await loadApproval(authDb, ref) : null;
    if (!a) { res.status(404).type("html").send(outcomePage("This approval link is not valid.", false)); return; }
    const state = lifecycle(a);
    if (state !== "pending") { res.type("html").send(outcomePage(`This action has already been ${state === "approved" ? "approved" : state}.`, state === "approved")); return; }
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
    if (!sess) { res.status(401).type("html").send(loginPage(ref, "Your session expired — please sign in again.")); return; }
    if (!ref || !eq(token, csrf(sess.uid, ref))) { res.status(403).type("html").send(outcomePage("Security check failed. Please reopen the approval link.", false)); return; }
    const a = await loadApproval(authDb, ref);
    if (!a || lifecycle(a) !== "pending") { res.type("html").send(outcomePage("This action is no longer pending.", false)); return; }
    if (a.actor_user_id !== sess.uid) { res.status(403).type("html").send(outcomePage("This approval was requested by a different user, so you can't action it.", false)); return; }
    if (decision === "approve") {
      const ok = await activatePersistentApproval(exec, ref, sess.uid);
      res.type("html").send(outcomePage(ok ? "Approved. Claude can now carry out this action." : "This action could not be approved (it may have expired).", ok));
    } else {
      const ok = await rejectPersistentApproval(exec, ref, sess.uid);
      res.type("html").send(outcomePage(ok ? "Rejected. Claude will not carry out this action." : "This action could not be rejected (it may have expired).", true));
    }
  };
}
