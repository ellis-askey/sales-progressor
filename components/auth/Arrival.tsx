"use client";

import { useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Seal, Welcome, handoffKey } from "./WorkspaceArrival";
import { Button } from "@/components/arc/button/button";
import { FullAuthPreview, primary } from "./AuthFrame";
import styles from "./Arrival.module.css";

export type ArrivalState = "created" | "signed" | "pending" | "failed";
type Destination = "/" | "/signup/pending" | "/agent/hub" | "/command/overview" | `/login?callbackUrl=${string}`;

export function Arrival({
  state,
  destination,
  preview,
  provider = false,
  embedded = false,
  registration = state === "created",
}: {
  state: ArrivalState;
  destination?: Destination;
  preview?: string;
  provider?: boolean;
  embedded?: boolean;
  registration?: boolean;
}) {
  const [delayed, setDelayed] = useState<ArrivalState>();
  const [demoDone, setDemoDone] = useState(false);
  const current = demoDone ? "signed" : state;
  const compact = !useContext(FullAuthPreview) && !!preview;
  const slow = preview === "Slow connection" || preview === "Slow workspace" || delayed === current;
  const verified = current === "signed" || current === "pending";
  const failed = current === "failed";
  const target = destination ?? (state === "pending" ? "/signup/pending" : "/");

  const stage = useRef<HTMLDivElement>(null);
  const navigating = useRef(false);
  const originOffset = useRef("0,0");
  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    const brand = el.parentElement?.querySelector(".auth-brand img");
    if (!brand || !embedded) return;
    const origin = brand.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    const x = origin.left + origin.width / 2 - box.left - box.width / 2;
    const y = origin.top + origin.height / 2 - box.top - box.height * 0.46;
    originOffset.current = [x, y].join(",");
    el.style.setProperty("--left", x + "px");
    el.style.setProperty("--top", y + "px");
  }, [embedded]);

  useEffect(() => {
    if (preview) {
      if (demoDone || state !== "created" || preview === "Slow connection") return;
      const replay = setTimeout(() => setDemoDone(true), 1450);
      return () => clearTimeout(replay);
    }
    if (failed) return;
    const timer = setTimeout(() => setDelayed(current), 8000);
    return () => clearTimeout(timer);
  }, [current, demoDone, failed, preview, state]);

  useEffect(() => {
    // Start the actual page load immediately. Never wait for an animation.
    if (!verified || preview || navigating.current) return;
    navigating.current = true;
    if (current === "signed" && (target === "/" || target === "/agent/hub")) {
      const el = stage.current;
      // Signing in may take seconds before the tick even exists. Carry only
      // the time the two strokes have played, never the network wait.
      const arc = el?.querySelector("[data-arc]")?.getAnimations?.()[0];
      let arcTime = Number(arc?.currentTime) || 0;
      const lead = Math.min(510, arcTime);
      el?.style.setProperty("--tick-offset", -lead + "ms");
      const tick = el?.querySelector("[data-ink]")?.getAnimations?.()[0];
      let tickTime = lead;
      const capture = () => {
        try {
          sessionStorage.setItem(
            handoffKey,
            (registration ? "r" : "s") + [Date.now(), originOffset.current, arcTime, tickTime].join(","),
          );
        } catch {
          /* Storage may be disabled. Navigation is independent. */
        }
      };
      // Chrome can detach both CSS animations before pagehide. Keep the last
      // frame we actually showed, so a completed tick never starts again.
      const observe = () => {
        arcTime = Math.max(arcTime, Number(arc?.currentTime) || 0);
        tickTime = Math.max(tickTime, lead + (Number(tick?.currentTime) || 0));
        if ([arc, tick].some((a) => a?.playState === "running")) requestAnimationFrame(observe);
        else capture();
      };
      capture();
      window.addEventListener("pagehide", capture, { once: true });
      requestAnimationFrame(observe);
    }
    window.location.replace(target);
  }, [verified, preview, target, registration, current]);

  const detail = failed
    ? provider
      ? "Your account is saved. Sign in again using the same provider."
      : "Your account is saved. Use the email and password you just chose."
    : current === "pending"
      ? "Opening your join request…"
      : slow
        ? verified
          ? "This is taking longer than usual."
          : "Still signing you in. You don’t need to register again."
        : verified
          ? "Opening your workspace…"
          : "Signing you in…";

  const content = (
    <div ref={stage} className={styles.stage} data-preview={compact} data-state={current}>
      {!failed && <Seal />}
      <div className={styles.copy} role={failed ? "alert" : "status"} aria-atomic="true">
        {failed ? (
          <h1>We couldn’t sign you in</h1>
        ) : current === "created" || (registration && current === "signed" && (!preview || preview === "Walkthrough")) ? (
          <h1>Account created</h1>
        ) : current === "pending" ? (
          <h1>You’re signed in</h1>
        ) : preview && !slow ? (
          <Welcome name="Alex" registration={registration} />
        ) : null}
        {(!preview || slow || current !== "signed") && (
          <p key={current} className={current === "signed" && !slow ? styles.wait : undefined}>
            {detail}
          </p>
        )}
        {(failed || (slow && verified)) && (
          <div className="arc-scope">
            <Button
              type="button"
              size="lg"
              variant="primary"
              style={primary}
              onClick={() => {
                if (!preview) window.location.replace(verified ? target : "/login");
              }}
            >
              {verified ? "Continue" : "Go to sign in"}
            </Button>
          </div>
        )}
        {!preview && verified && (
          <noscript>
            <a href={target}>Continue</a>
          </noscript>
        )}
      </div>
    </div>
  );
  if (embedded) return content;
  return <section className={compact ? "auth-view auth-fixture" : "auth-view auth-live"}>{content}</section>;
}
