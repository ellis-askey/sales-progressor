"use client";

// Support messenger (Business OS Batch 5, M2) — per-device push controls for
// the Command Centre support workspace. CC dark utilitarian, one quiet line.
//
// States are honest, never hidden: unconfigured environments say so (muted),
// unsupported browsers say so, a denied permission is explained inline. The
// service worker registers with scope "/command/support" (the route serving
// it sets Service-Worker-Allowed — see app/command/support/sw.js/route.ts).

import { useCallback, useEffect, useState } from "react";

const SW_URL = "/command/support/sw.js";
const SW_SCOPE = "/command/support";
const API = "/api/command/support/push";

type Phase =
  | "checking"
  | "unsupported"
  | "unconfigured"
  | "idle"
  | "busy"
  | "subscribed"
  | "denied";

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(b64);
  // Explicit ArrayBuffer backing so the result satisfies BufferSource under
  // TS 5.7's generic typed arrays (pushManager.subscribe rejects
  // SharedArrayBuffer-backed views).
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function pushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export function PushSettings() {
  const [phase, setPhase] = useState<Phase>("checking");
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!pushSupported()) {
        if (!cancelled) setPhase("unsupported");
        return;
      }
      try {
        const res = await fetch(API);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data: { configured: boolean; publicKey: string | null } = await res.json();
        if (cancelled) return;
        if (!data.configured || !data.publicKey) {
          setPhase("unconfigured");
          return;
        }
        setPublicKey(data.publicKey);
        const reg = await navigator.serviceWorker.getRegistration(SW_SCOPE);
        const sub = await reg?.pushManager.getSubscription();
        if (cancelled) return;
        if (sub) setPhase("subscribed");
        else if (Notification.permission === "denied") setPhase("denied");
        else setPhase("idle");
      } catch {
        if (!cancelled) setPhase("unconfigured");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const enable = useCallback(async () => {
    if (!publicKey) return;
    setPhase("busy");
    setError(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setPhase("denied");
        return;
      }
      const reg = await navigator.serviceWorker.register(SW_URL, { scope: SW_SCOPE });
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        }));
      const json = sub.toJSON();
      if (!json.keys?.p256dh || !json.keys?.auth) throw new Error("Subscription has no keys");
      const res = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: sub.endpoint,
          keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
          userAgent: navigator.userAgent,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setPhase("subscribed");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't enable notifications.");
      setPhase("idle");
    }
  }, [publicKey]);

  const disable = useCallback(async () => {
    setPhase("busy");
    setError(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration(SW_SCOPE);
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await fetch(API, {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        }).catch(() => {});
        await sub.unsubscribe();
      }
      setPhase("idle");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't turn notifications off.");
      setPhase("subscribed");
    }
  }, []);

  if (phase === "checking") return null;

  if (phase === "unsupported") {
    return <p className="text-[11px] text-neutral-600">This browser doesn&rsquo;t support push notifications.</p>;
  }

  if (phase === "unconfigured") {
    return <p className="text-[11px] text-neutral-600">Push not configured on this environment.</p>;
  }

  if (phase === "denied") {
    return (
      <p className="text-[11px] text-neutral-500">
        Notifications are blocked for this site. Allow them in the browser settings, then reload.
      </p>
    );
  }

  return (
    <div className="flex items-center gap-2.5 flex-wrap justify-end">
      {error && <span className="text-[11px] text-red-400">{error}</span>}
      {phase === "subscribed" ? (
        <>
          <span className="text-[11px] text-emerald-400">Notifications on</span>
          <button
            type="button"
            onClick={disable}
            className="min-h-[32px] px-2.5 py-1 text-[11px] rounded-lg border border-neutral-800 text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800 transition-colors"
          >
            Turn off
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={enable}
          disabled={phase === "busy"}
          className="min-h-[32px] px-2.5 py-1 text-[11px] rounded-lg border border-neutral-800 text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800 transition-colors disabled:opacity-50"
        >
          {phase === "busy" ? "Working…" : "Enable notifications on this device"}
        </button>
      )}
    </div>
  );
}
