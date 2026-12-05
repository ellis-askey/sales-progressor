"use client";

// ─────────────────────────────────────────────────────────────────────────────
// SAFE PREVIEW SANDBOX — hard client-side isolation for /dev/components.
//
// The gallery mounts REAL production components. Many wire their controls to
// real Next.js server actions (POST to the route with a `Next-Action` header),
// mutating `/api/*` calls, file uploads, or external services (Stripe, etc.).
// A session guard does NOT protect an authenticated, authorised viewer — their
// session passes, so clicking Save / Delete / Invite / Send / Connect would hit
// real data. This guard blocks those transports in the browser before any
// request leaves the tab.
//
// ── What it covers ──
//   • window.fetch — blocks server actions (Next-Action header), mutating
//     (POST/PUT/PATCH/DELETE) same-origin /api/** calls, and ALL cross-origin
//     requests; returns a benign stub.
//   • XMLHttpRequest — same classification (upload libraries / older code).
//   • navigator.sendBeacon — blocked for the same targets.
//   • Native <form> submissions — a document-level capture listener cancels a
//     form POST whose resolved action is cross-origin or a mutating /api/**
//     (covers non-JS / navigation-based submits that never touch fetch).
//   • WebSocket — cross-origin sockets are blocked (same-origin left alone so
//     HMR keeps working).
//   Reads (GET/HEAD), RSC navigation and HMR pass through untouched.
//
// ── Honest limitations (this is defence-in-depth, NOT an absolute boundary) ──
//   1. It is a CLIENT safeguard, not a server-side authorization boundary. The
//      real protection against unauthorised mutation remains the server-side
//      session/permission checks; this adds a hard block so even an *authorised*
//      viewer can't accidentally mutate from a preview.
//   2. A reference to the native fetch captured BEFORE install (e.g. a module
//      that did `const f = window.fetch` at eval time) would bypass the fetch
//      patch. Direct `fetch(...)` calls resolve `window.fetch` at call time and
//      ARE caught; no mounted preview is known to capture an early reference.
//   3. A cross-origin *scripted* iframe has its own context and is not patched.
//      No mounted preview runs one (EmailPreviewFrame is sandboxed WITHOUT
//      allow-scripts, so it cannot fetch).
//   4. Mutating GET requests pass (reads are allowed by REST convention). No
//      mounted preview is known to mutate on GET.
//   5. The guard installs in a layout effect, so a child's ON-MOUNT request may
//      fire before install. Those are status READS (harmless); user-triggered
//      MUTATIONS always happen after mount, i.e. after the guard is live. No
//      mounted preview mutates on mount.
//   Where a preview could defeat these, it is catalogued as a representation
//   instead of a live mount.
//
// Dev-only + confined to app/dev/components/**. Changes NO production component,
// server action or permission, and fully restores the native transports on
// unmount.
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useLayoutEffect, type ReactNode } from "react";
import { classifyRequest, headerHas, type BlockKind, type Classified } from "./sandbox-classify";

function classify(url: string, method: string, hasNextAction: boolean): Classified {
  return classifyRequest(url, method, hasNextAction, typeof window !== "undefined" ? window.location.origin : "");
}

function stubResponse(kind: BlockKind): Response {
  if (kind === "server-action") {
    // Minimal React-Flight stream: row 0 (the action's return value) = null, so
    // the action client resolves to null instead of throwing a parse error.
    return new Response("0:null\n", { status: 200, headers: { "Content-Type": "text/x-component" } });
  }
  if (kind === "mutating-api") {
    return new Response(JSON.stringify({ ok: true, sandbox: true }), { status: 200, headers: { "Content-Type": "application/json" } });
  }
  return new Response("", { status: 204 });
}

type SandboxWindow = typeof window & { __spSandbox?: boolean; __spSandboxRestore?: () => void };

function install(onBlock: (kind: string, target: string) => void): void {
  const w = window as SandboxWindow;
  if (w.__spSandbox) return; // idempotent (StrictMode re-invoke / Fast Refresh)
  w.__spSandbox = true;

  const origFetch = window.fetch.bind(window);
  const origBeacon = navigator.sendBeacon?.bind(navigator);
  const OrigXHROpen = XMLHttpRequest.prototype.open;
  const OrigXHRSend = XMLHttpRequest.prototype.send;
  const OrigWebSocket = window.WebSocket;

  // ── fetch ──
  window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    try {
      const isReq = typeof Request !== "undefined" && input instanceof Request;
      const url = isReq ? (input as Request).url : String(input);
      const method = init?.method ?? (isReq ? (input as Request).method : "GET");
      const hasNextAction = headerHas(init?.headers, "next-action") || (isReq && (input as Request).headers.has("next-action"));
      const c = classify(url, method, hasNextAction);
      if (c.block) { onBlock(c.kind, url); return Promise.resolve(stubResponse(c.kind)); }
    } catch { /* classification failure → fall through (reads only) */ }
    return origFetch(input as RequestInfo, init);
  };

  // ── XMLHttpRequest ──
  const tag = new WeakMap<XMLHttpRequest, { url: string; method: string }>();
  XMLHttpRequest.prototype.open = function (this: XMLHttpRequest, method: string, url: string | URL) {
    tag.set(this, { method, url: String(url) });
    // eslint-disable-next-line prefer-rest-params
    return OrigXHROpen.apply(this, arguments as unknown as Parameters<typeof OrigXHROpen>);
  };
  XMLHttpRequest.prototype.send = function (this: XMLHttpRequest, body?: Document | XMLHttpRequestBodyInit | null) {
    const t = tag.get(this);
    const c = classify(t?.url ?? "", t?.method ?? "GET", false);
    if (c.block) {
      onBlock(c.kind, t?.url ?? "");
      Object.defineProperty(this, "readyState", { configurable: true, get: () => 4 });
      Object.defineProperty(this, "status", { configurable: true, get: () => 200 });
      Object.defineProperty(this, "responseText", { configurable: true, get: () => '{"ok":true,"sandbox":true}' });
      setTimeout(() => { this.dispatchEvent(new Event("readystatechange")); this.dispatchEvent(new Event("load")); this.dispatchEvent(new Event("loadend")); }, 0);
      return;
    }
    return OrigXHRSend.call(this, body as Document | null);
  };

  // ── sendBeacon ──
  if (origBeacon) {
    navigator.sendBeacon = (url: string | URL, data?: BodyInit | null): boolean => {
      const c = classify(String(url), "POST", false);
      if (c.block) { onBlock(c.kind, String(url)); return true; }
      return origBeacon(url, data);
    };
  }

  // ── native <form> submissions (navigation-based, never touch fetch) ──
  const onSubmit = (e: SubmitEvent) => {
    const form = e.target as HTMLFormElement | null;
    if (!form || typeof form.action !== "string") return;
    const method = (form.getAttribute("method") || form.method || "GET").toUpperCase();
    // React server-action forms set formaction/`$ACTION_*` and are handled via
    // fetch (already blocked); a classic navigation POST is what we cancel here.
    const c = classify(form.action, method, false);
    if (c.block) { e.preventDefault(); e.stopPropagation(); onBlock(c.kind, form.action); }
  };
  document.addEventListener("submit", onSubmit, true); // capture phase

  // ── WebSocket (cross-origin only; same-origin left for HMR) ──
  let wsPatched = false;
  try {
    const WS = function (this: unknown, url: string | URL, protocols?: string | string[]) {
      try {
        const u = new URL(String(url), window.location.href);
        const sameOrigin = u.host === window.location.host;
        if (!sameOrigin) { onBlock("external", String(url)); throw new Error("[sandbox] blocked cross-origin WebSocket"); }
      } catch (err) { if (err instanceof Error && err.message.includes("[sandbox]")) throw err; }
      return new OrigWebSocket(url, protocols);
    } as unknown as typeof WebSocket;
    WS.prototype = OrigWebSocket.prototype;
    (WS as { CONNECTING: number; OPEN: number; CLOSING: number; CLOSED: number }).CONNECTING = OrigWebSocket.CONNECTING;
    (WS as { CONNECTING: number; OPEN: number; CLOSING: number; CLOSED: number }).OPEN = OrigWebSocket.OPEN;
    (WS as { CONNECTING: number; OPEN: number; CLOSING: number; CLOSED: number }).CLOSING = OrigWebSocket.CLOSING;
    (WS as { CONNECTING: number; OPEN: number; CLOSING: number; CLOSED: number }).CLOSED = OrigWebSocket.CLOSED;
    window.WebSocket = WS;
    wsPatched = true;
  } catch { /* WebSocket patch is best-effort */ }

  // ── dampen dev overlays from any action that still rejects after its stub ──
  const onRejection = (e: PromiseRejectionEvent) => {
    const msg = String(e?.reason?.message ?? e?.reason ?? "");
    if (/Connection closed|Failed to fetch|sandbox|x-component|flight/i.test(msg)) {
      e.preventDefault();
      // eslint-disable-next-line no-console
      console.debug("[sandbox] swallowed preview rejection:", msg);
    }
  };
  window.addEventListener("unhandledrejection", onRejection);

  w.__spSandboxRestore = () => {
    window.fetch = origFetch;
    XMLHttpRequest.prototype.open = OrigXHROpen;
    XMLHttpRequest.prototype.send = OrigXHRSend;
    if (origBeacon) navigator.sendBeacon = origBeacon;
    document.removeEventListener("submit", onSubmit, true);
    if (wsPatched) window.WebSocket = OrigWebSocket;
    window.removeEventListener("unhandledrejection", onRejection);
    w.__spSandbox = false;
    w.__spSandboxRestore = undefined;
  };
}

/**
 * Wrap the workspace. Installs the sandbox in a layout effect (after commit,
 * before paint, before any user interaction) and restores on unmount — a clean
 * lifecycle with no render-phase side effect. A child's on-mount READ may fire
 * before install (harmless); user-triggered mutations are always post-install.
 */
export function SafePreviewGuard({ children }: { children: ReactNode }) {
  const [blocked, setBlocked] = useState(0);
  useLayoutEffect(() => {
    install((kind, target) => {
      // eslint-disable-next-line no-console
      console.debug(`[sandbox] blocked ${kind}:`, target);
      setBlocked((n) => n + 1);
    });
    return () => { (window as SandboxWindow).__spSandboxRestore?.(); };
  }, []);

  return (
    <>
      {children}
      <div
        aria-hidden
        title="Safe sandbox: server actions, mutating API calls, native form POSTs, cross-origin requests and cross-origin WebSockets are blocked in the browser, so Save / Delete / Invite / Send / Connect never touch real data. This is a client safeguard, not a server authorization boundary."
        style={{
          position: "fixed", bottom: 12, left: 12, zIndex: 99999,
          display: "inline-flex", alignItems: "center", gap: 7,
          padding: "6px 11px", borderRadius: 999,
          background: "rgba(20,16,10,0.82)", color: "#fff",
          fontSize: 11, fontWeight: 600, letterSpacing: "0.01em",
          backdropFilter: "blur(8px)", pointerEvents: "none",
          boxShadow: "0 2px 10px rgba(0,0,0,0.25)",
        }}
      >
        <span style={{ width: 7, height: 7, borderRadius: "50%", background: "#2F9E63", display: "inline-block" }} />
        Safe sandbox{blocked > 0 ? ` · ${blocked} blocked` : ""}
      </div>
    </>
  );
}
