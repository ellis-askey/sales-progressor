// lib/mcp/oauth/login.ts
//
// The "Sign in to TSP" seam. In DEPS (real) mode this is a genuine TSP credential
// login — email + password + authenticator code — verified by the same primitives
// as the production NextAuth authorize() (lib/mcp/oauth/credential-auth.ts). In the
// no-deps (synthetic) mode it offers a developer identity picker. Either way the
// AUTHORIZATION SERVER decides who the user is — never the client, never the AI.

import type { Request, Response } from "express";
import type { PrismaClient } from "@prisma/client";
import type { SyntheticOAuthProvider } from "@/lib/mcp/oauth/provider";
import { SYNTHETIC_USERS } from "@/lib/mcp/synthetic/fixtures";
import { verifyTspCredentials } from "@/lib/mcp/oauth/credential-auth";

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

// ── Real TSP credential login (deps mode) ────────────────────────────────────
function credentialPage(pendingId: string, error?: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"/><title>Sign in to The Sales Progressor</title>
  <style>
    body{font-family:system-ui,sans-serif;background:#0f1720;color:#e7edf3;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0}
    .card{background:#141f2b;border:1px solid #24323f;border-radius:16px;padding:28px 32px;max-width:400px;width:100%}
    h1{font-size:18px;margin:0 0 4px} p{color:#90a2b3;font-size:13px;margin:0 0 18px;line-height:1.5}
    label{display:block;font-size:12px;color:#90a2b3;margin:12px 0 4px}
    input{width:100%;box-sizing:border-box;background:#0f1720;color:#e7edf3;border:1px solid #2c3e4f;border-radius:10px;padding:11px 12px;font-size:14px}
    button{margin-top:18px;width:100%;background:#2563eb;color:#fff;border:0;border-radius:10px;padding:12px;font-size:14px;cursor:pointer}
    .err{background:#3a1420;border:1px solid #7a2838;color:#ffb4c0;border-radius:8px;padding:8px 10px;font-size:12px;margin-bottom:8px}
  </style></head>
  <body><div class="card">
    <h1>Sign in to connect Claude to The Sales Progressor</h1>
    <p>Use your existing TSP account. Claude will only ever see the files your account is permitted to see.</p>
    ${error ? `<div class="err">${esc(error)}</div>` : ""}
    <form method="post" action="/tsp-login/complete">
      <input type="hidden" name="pending" value="${esc(pendingId)}" />
      <label>Email</label><input name="email" type="email" autocomplete="username" autofocus />
      <label>Password</label><input name="password" type="password" autocomplete="current-password" />
      <label>Authenticator code (if 2FA is on)</label><input name="totp" inputmode="numeric" autocomplete="one-time-code" />
      <button type="submit">Sign in and authorise</button>
    </form>
  </div></body></html>`;
}

export function handleCredentialLoginGet(_provider: SyntheticOAuthProvider) {
  return (req: Request, res: Response): void => {
    const pending = String(req.query.pending ?? "");
    if (!pending) {
      res.status(400).send("Missing login request.");
      return;
    }
    res.type("html").send(credentialPage(pending));
  };
}

export function handleCredentialLoginComplete(provider: SyntheticOAuthProvider, authDb: PrismaClient) {
  return async (req: Request, res: Response): Promise<void> => {
    const pending = String(req.body?.pending ?? "");
    const email = String(req.body?.email ?? "");
    const password = String(req.body?.password ?? "");
    const totp = String(req.body?.totp ?? "");
    try {
      const principal = await verifyTspCredentials(authDb, { email, password, totp });
      if (!principal) {
        res.status(401).type("html").send(credentialPage(pending, "We couldn't sign you in. Check your email, password and authenticator code."));
        return;
      }
      // completeAuthorization re-asserts the privilege floor; a founder/admin/hybrid
      // identity is refused here with a clear message.
      const { redirectUri, code, state } = provider.completeAuthorization(pending, principal);
      const url = new URL(redirectUri);
      url.searchParams.set("code", code);
      if (state) url.searchParams.set("state", state);
      res.redirect(url.href);
    } catch (err) {
      const msg = (err as Error).message;
      const friendly = /not reachable via MCP|platform\/all/i.test(msg)
        ? "This account type can't be connected to Claude."
        : `Sign-in failed: ${msg}`;
      res.status(403).type("html").send(credentialPage(pending, friendly));
    }
  };
}

// ── Synthetic identity picker (no-deps mode) ─────────────────────────────────
function pickerPage(provider: SyntheticOAuthProvider, pendingId: string): string {
  const rows = provider
    .listLoginIdentities()
    .map(
      (id) => `
      <form method="post" action="/tsp-login/complete" style="margin:0">
        <input type="hidden" name="pending" value="${esc(pendingId)}" />
        <input type="hidden" name="principal" value="${esc(id.key)}" />
        <button type="submit">${esc(id.label)}</button>
      </form>`,
    )
    .join("");
  return `<!doctype html><html><head><meta charset="utf-8"/><title>Sign in to The Sales Progressor</title>
  <style>
    body{font-family:system-ui,sans-serif;background:#0f1720;color:#e7edf3;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0}
    .card{background:#141f2b;border:1px solid #24323f;border-radius:16px;padding:28px 32px;max-width:420px;width:100%}
    h1{font-size:18px;margin:0 0 4px} p{color:#90a2b3;font-size:13px;margin:0 0 18px;line-height:1.5}
    button{display:block;width:100%;text-align:left;background:#1c2b3a;color:#e7edf3;border:1px solid #2c3e4f;border-radius:10px;padding:12px 14px;margin:8px 0;font-size:14px;cursor:pointer}
    button:hover{background:#22364a;border-color:#3a556b}
    .tag{display:inline-block;background:#223;border:1px solid #2c3e4f;color:#88b;border-radius:6px;padding:2px 8px;font-size:11px;margin-bottom:14px}
  </style></head>
  <body><div class="card">
    <div class="tag">SYNTHETIC — local dev</div>
    <h1>Sign in to connect Claude to The Sales Progressor</h1>
    <p>In production this is your normal TSP login. For this local foundation, choose a test identity — the server will only expose the files that identity is permitted to see.</p>
    ${rows}
  </div></body></html>`;
}

export function handleLoginGet(provider: SyntheticOAuthProvider) {
  return (req: Request, res: Response): void => {
    const pending = String(req.query.pending ?? "");
    if (!pending) {
      res.status(400).send("Missing login request.");
      return;
    }
    res.type("html").send(pickerPage(provider, pending));
  };
}

export function handleLoginComplete(provider: SyntheticOAuthProvider) {
  return (req: Request, res: Response): void => {
    const pending = String(req.body?.pending ?? "");
    const principalKey = String(req.body?.principal ?? "");
    try {
      const user = SYNTHETIC_USERS[principalKey];
      if (!user) throw new Error("unknown identity");
      const { redirectUri, code, state } = provider.completeAuthorization(pending, { ...user });
      const url = new URL(redirectUri);
      url.searchParams.set("code", code);
      if (state) url.searchParams.set("state", state);
      res.redirect(url.href);
    } catch (err) {
      res.status(400).send(`Sign-in failed: ${(err as Error).message}`);
    }
  };
}
