export type Audience = { id: string; token?: string };
export type HistoryEntry = { n: number; at: number };
export type Signals = { returning?: boolean; confirmed?: boolean; near?: boolean; fresh?: boolean };
export type InstallEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };
export type Action = "shown" | "interested" | "dismissed" | "accepted" | "offered" | "enabled" | "declined";

export const day = 86400000;
export function nextAsk(
  kind: "install" | "push",
  client: boolean,
  history: HistoryEntry,
  signals: Signals,
  now: number,
) {
  const { n, at } = history;
  const age = now - at;
  if (kind === "push") {
    if (!n) return "B1";
    if (n !== 1 || (client ? !signals.near || age < 3 * day : age < 14 * day)) return null;
    return "B2";
  }
  if (
    n >= 3 ||
    (n === 1 && age < 14 * day) ||
    (n === 2 && (client ? !signals.near || age < 3 * day : age < 30 * day))
  )
    return null;
  if (!n && !(signals.confirmed || signals.returning || signals.near || signals.fresh)) return null;
  return signals.near ? "A3" : signals.fresh ? "A_UPD" : n === 0 ? "A1" : n === 1 ? "A2" : "A3";
}

export function standalone() {
  return (
    matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}
export function iosDevice() {
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}
export function pushSupported() {
  return (
    "Notification" in window &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    Notification.permission !== "denied"
  );
}
export function storageKey(a: Audience) {
  return "home:v3:" + (a.token ? "file:" : "staff:") + a.id;
}
export function read(key: string, session = false) {
  try {
    return (session ? sessionStorage : localStorage).getItem(key);
  } catch {
    return null;
  }
}
export function save(key: string, value: string, session = false) {
  try {
    (session ? sessionStorage : localStorage).setItem(key, value);
  } catch {
    /* Storage can be disabled. */
  }
}
export function historyFor(key: string): HistoryEntry {
  try {
    const h = JSON.parse(read(key) || "null");
    if (Number.isInteger(h?.n) && h.n >= 0 && Number.isFinite(h.at)) return h;
  } catch {
    /* ignore corrupt local data */
  }
  return { n: 0, at: 0 };
}
export function pushScope(a: Audience) {
  // Each registration has its own PushManager. Never put the portal credential in the scope.
  return a.token ? "/push-files/" + encodeURIComponent(a.id) + "/" : "/";
}
async function sync(a: Audience, sub: PushSubscription, check: boolean) {
  const res = await fetch(a.token ? "/api/portal/push-subscribe" : "/api/agent/push-subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: a.token, subscription: sub.toJSON(), check }),
  });
  if (!res.ok) throw new Error("Could not verify alerts");
  const data = await res.json();
  if (check) return data.subscribed === true;
  if (!data.ok) throw new Error("Could not save alerts");
  return true;
}
export async function hasAlerts(a: Audience) {
  if (!pushSupported() || Notification.permission !== "granted") return false;
  // Older portal installs shared the root registration. Honour it only for its actual owner.
  const registrations = await navigator.serviceWorker.getRegistrations();
  for (const scope of new Set([pushScope(a), "/"])) {
    const reg = registrations.find((r) => r.scope === new URL(scope, location.origin).href);
    const sub = await reg?.pushManager.getSubscription();
    if (sub && (await sync(a, sub, true))) return true;
  }
  return false;
}
export async function enableAlerts(a: Audience, key: string) {
  if (!key) throw new Error("Alerts unavailable");
  if ((await Notification.requestPermission()) !== "granted") return false;
  if (await hasAlerts(a)) return true;
  const reg = await navigator.serviceWorker.register("/sw.js", { scope: pushScope(a) });
  // ready is the controller for the page and could belong to a different file.
  if (!reg.active) {
    const worker = reg.installing ?? reg.waiting;
    if (!worker) throw new Error("Missing worker");
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => finish(false), 12000);
      function finish(ok: boolean) {
        clearTimeout(timeout);
        worker?.removeEventListener("statechange", changed);
        if (ok) resolve();
        else reject(new Error("Worker unavailable"));
      }
      function changed() {
        if (worker?.state === "activated") finish(true);
        if (worker?.state === "redundant") finish(false);
      }
      worker.addEventListener("statechange", changed);
      changed();
    });
  }
  const base = key.replace(/-/g, "+").replace(/_/g, "/");
  const applicationServerKey = Uint8Array.from(atob(base), (c) => c.charCodeAt(0));
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
  return sync(a, sub, false);
}
