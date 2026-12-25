"use client";

import { useEffect, useRef, useState } from "react";
import {
  Guide,
  InstallInvitation,
  MoveInvitation,
  type AlertStatus,
  type HomeFile,
} from "./InstallInvitation";
import {
  enableAlerts,
  hasAlerts,
  historyFor,
  iosDevice,
  nextAsk,
  pushSupported,
  read,
  save,
  standalone,
  storageKey,
  type Action,
  type InstallEvent,
  type Signals,
} from "./installation";

type Props = {
  id?: string;
  token?: string;
  file?: HomeFile;
  signals?: Signals;
  welcomePending?: boolean;
  vapidPublicKey?: string;
  onTrack?: (action: Action, variant: string) => void;
  preview?: "android" | "ios";
  simulatePush?: boolean;
  previewStatus?: AlertStatus;
  manual?: boolean;
};
type Offer = { kind: "install" | "push"; variant: string };

export function AgentInstallPrompt({
  id = "",
  token,
  file,
  signals = {},
  welcomePending,
  onTrack,
  preview,
  simulatePush,
  previewStatus = "idle",
  manual,
  vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "",
}: Props = {}) {
  const client = !!file;
  const key = storageKey({ id, token });
  const [offer, setOffer] = useState<Offer | null>(null);
  const [guide, showGuide] = useState(false);
  const [status, setStatus] = useState<AlertStatus>("idle");
  const [ios, setIos] = useState(false);
  const [androidReady, setAndroidReady] = useState(false);
  const [visible, setVisible] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [successful, success] = useState(false);
  const [finished, finish] = useState(false);
  const event = useRef<InstallEvent | null>(null);
  const trackRef = useRef(onTrack);
  trackRef.current = onTrack;
  function track(action: Action, variant: string) {
    if (preview || variant === "manual") return;
    if (trackRef.current) trackRef.current(action, variant);
    else
      void fetch("/api/agent/pwa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, variant }),
        keepalive: true,
      }).catch(() => {});
  }

  useEffect(() => {
    if (preview) {
      setIos(preview === "ios");
      setStatus(previewStatus);
      setOffer({
        kind: simulatePush ? "push" : "install",
        variant: simulatePush
          ? signals.near
            ? "B2"
            : "B1"
          : signals.near
            ? "A3"
            : signals.fresh
              ? "A_UPD"
              : "A1",
      });
      return;
    }
    if (!id || (client && !token)) return;
    const mobile = matchMedia("(max-width: 1023px)");
    const check = () => setVisible(document.visibilityState === "visible" && (!client || mobile.matches));
    const onInstall = (e: Event) => {
      if (client && !mobile.matches) return;
      e.preventDefault();
      event.current = e as InstallEvent;
      setAndroidReady(true);
    };
    const markInstalled = () => {
      save(key + ":installed", "1");
      setInstalled(true);
      setOffer(null);
      showGuide(false);
    };
    const onSuccess = () => success(true);
    const fromMenu = async () => {
      if (!client) return;
      const push = standalone();
      showGuide(false);
      let current: AlertStatus = "idle";
      if (push) {
        if (!vapidPublicKey) current = "offline";
        else if (!pushSupported()) current = "denied";
        else
          try {
            if (await hasAlerts({ id, token })) current = "enabled";
          } catch {
            current = "error";
          }
      }
      setStatus(current);
      setOffer({ kind: push ? "push" : "install", variant: "manual" });
    };
    window.addEventListener("portal:home-settings", fromMenu);
    if (standalone()) markInstalled();
    if (!client && !manual && !read(key + ":first")) {
      save(key + ":first", ukDay());
      // Give existing dismissals a cooling-off period during the migration.
      for (const kind of ["install", "push"]) {
        if (!read(key + ":" + kind) && read("agent-" + kind + "-dismissed") === "1")
          save(key + ":" + kind, JSON.stringify({ n: 1, at: Date.now() }));
      }
    }
    setIos(iosDevice());
    check();
    document.addEventListener("visibilitychange", check);
    mobile.addEventListener("change", check);
    window.addEventListener("beforeinstallprompt", onInstall);
    window.addEventListener("appinstalled", markInstalled);
    window.addEventListener("agent:work-saved", onSuccess);
    return () => {
      window.removeEventListener("portal:home-settings", fromMenu);
      document.removeEventListener("visibilitychange", check);
      mobile.removeEventListener("change", check);
      window.removeEventListener("beforeinstallprompt", onInstall);
      window.removeEventListener("appinstalled", markInstalled);
      window.removeEventListener("agent:work-saved", onSuccess);
    };
  }, [
    key,
    id,
    client,
    token,
    preview,
    manual,
    simulatePush,
    previewStatus,
    signals.near,
    signals.fresh,
    vapidPublicKey,
  ]);

  const { confirmed, returning, near, fresh } = signals;
  useEffect(() => {
    if (preview || !visible || finished || offer || manual || welcomePending) return;
    const kind = installed ? "push" : "install";
    const sessionKey = key + ":" + kind + ":session";
    if (kind === "install" && ((!ios && !androidReady) || read(key + ":installed"))) return;
    if (kind === "push" && (!vapidPublicKey || !pushSupported())) return;
    let cancelled = false;
    let timer: number;
    async function consider() {
      if (cancelled || read(sessionKey, true)) return;
      const history = historyFor(key + ":" + kind);
      const firstDay = read(key + ":first");
      const variant = nextAsk(
        kind,
        client,
        history,
        client
          ? { confirmed, returning, near, fresh }
          : { returning: !!firstDay && firstDay !== ukDay(), confirmed: successful },
        Date.now(),
      );
      if (!variant) return;
      if (kind === "push") {
        try {
          if (await hasAlerts({ id, token })) return;
        } catch {
          return;
        }
      }
      if (cancelled || document.hidden || read(sessionKey, true)) return;
      if (
        Array.from(document.querySelectorAll('dialog[open], [aria-modal="true"], .agent-toast')).some(
          (el) =>
            !el.closest('[aria-hidden="true"], [hidden], [inert]') &&
            el.getClientRects().length > 0 &&
            getComputedStyle(el).visibility !== "hidden",
        ) ||
        document.activeElement?.matches("input, textarea, [contenteditable=true]")
      ) {
        timer = window.setTimeout(consider, 1500);
        return;
      }
      if (kind === "install" && read(key + ":installed")) return;
      save(key + ":" + kind, JSON.stringify({ n: history.n + 1, at: Date.now() }));
      save(sessionKey, "1", true);
      track(kind === "install" ? "shown" : "offered", variant);
      setOffer({ kind, variant });
    }
    timer = window.setTimeout(consider, client ? 1500 : 3200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    id,
    key,
    token,
    preview,
    visible,
    finished,
    offer,
    manual,
    welcomePending,
    installed,
    ios,
    androidReady,
    vapidPublicKey,
    client,
    confirmed,
    returning,
    near,
    fresh,
    successful,
  ]);

  useEffect(() => {
    if (!client || !offer || !visible || preview || welcomePending) return;
    const notify = (shown: boolean) =>
      window.dispatchEvent(new CustomEvent("portal-overlay", { detail: { shown } }));
    notify(true);
    return () => {
      notify(false);
    };
  }, [client, offer, visible, preview, welcomePending]);

  function dismiss() {
    if (offer && status === "idle") track(offer.kind === "push" ? "declined" : "dismissed", offer.variant);
    setOffer(null);
    showGuide(false);
    finish(true);
  }
  async function proceed() {
    if (status === "asking") return;
    const variant = offer?.variant ?? "manual";
    if (offer?.kind === "push") {
      setStatus("asking");
      try {
        if (!preview && !pushSupported()) {
          setStatus("denied");
          return;
        }
        const ok = preview
          ? await new Promise<boolean>((r) => setTimeout(() => r(true), 720))
          : await enableAlerts({ id, token }, vapidPublicKey);
        setStatus(ok ? "enabled" : "denied");
        track(ok ? "enabled" : "declined", variant);
      } catch {
        setStatus("error");
      }
      return;
    }
    track("interested", variant);
    if (ios || preview) {
      showGuide(true);
      return;
    }
    const prompt = event.current;
    if (!prompt) {
      if (client) setStatus("unavailable");
      return;
    }
    event.current = null;
    setAndroidReady(false);
    try {
      await prompt.prompt();
      const { outcome } = await prompt.userChoice;
      if (outcome !== "accepted") {
        dismiss();
        return;
      }
      track("accepted", variant);
      setOffer(null);
      // Only appinstalled or a standalone launch confirms installation.
      finish(false);
    } catch {
      dismiss();
    }
  }
  if (!preview && (!visible || (client && welcomePending))) return null;
  if (manual)
    return installed || standalone() ? null : (
      <>
        {ios || androidReady ? (
          <button type="button" className="ai-manual" onClick={proceed}>
            Add to Home Screen
          </button>
        ) : (
          <p className="text-sm">If available, choose Install in your browser menu.</p>
        )}
        {guide && <Guide close={() => showGuide(false)} done={() => showGuide(false)} />}
      </>
    );
  if (!offer) return null;
  if (offer.kind === "push" || (client && !guide)) {
    return (
      <MoveInvitation
        file={file}
        variant={offer.variant}
        push={offer.kind === "push"}
        ios={ios}
        status={status}
        dismiss={dismiss}
        proceed={proceed}
      />
    );
  }
  if (client && ios)
    return (
      <Guide
        client
        close={() => showGuide(false)}
        done={() => {
          showGuide(false);
          setOffer(null);
          finish(true);
        }}
      />
    );
  return (
    <InstallInvitation
      client={client}
      ios={ios}
      open={guide}
      onOpen={proceed}
      onClose={() => showGuide(false)}
      onDismiss={() => {
        if (guide) {
          showGuide(false);
          setOffer(null);
          finish(true);
        } else dismiss();
      }}
    />
  );
}

function ukDay() {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London" }).format(new Date());
}
