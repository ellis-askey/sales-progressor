"use client";

import { useEffect, useState } from "react";
import { BrandMark } from "@/components/brand/BrandMark";
import { Button } from "@/components/arc/button/button";
import { primary } from "./AuthFrame";
import styles from "./Arrival.module.css";

export type ArrivalState = "created" | "signed" | "pending" | "failed";
type Destination = "/" | "/signup/pending" | "/agent/hub" | "/command/overview";

export function Arrival({ state, destination, preview, provider = false }: {
  state: ArrivalState;
  destination?: Destination;
  preview?: string;
  provider?: boolean;
}) {
  const [delayed, setDelayed] = useState<ArrivalState>();
  const [demoDone, setDemoDone] = useState(false);
  const current = demoDone ? "signed" : state;
  const slow = preview === "Slow connection" || preview === "Slow workspace" || delayed === current;
  const verified = current === "signed" || current === "pending";
  const failed = current === "failed";
  const target = destination ?? (state === "pending" ? "/signup/pending" : "/");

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
    if (verified && !preview) window.location.replace(target);
  }, [verified, preview, target]);

  const title = failed ? "We couldn’t sign you in" : verified ? "You’re signed in" : "Account created";
  const detail = failed
    ? provider ? "Your account is saved. Sign in again using the same provider." : "Your account is saved. Use the email and password you just chose."
    : current === "pending" ? "Opening your join request…"
    : verified ? slow ? "This is taking longer than usual." : "Opening your workspace…"
    : slow ? "Still signing you in. You don’t need to register again." : "Signing you in…";

  return (
    <section className={preview ? "auth-view auth-fixture" : "auth-view auth-live"}>
      <div className="auth-center">
        {!preview && <div className="auth-brand"><BrandMark size={38}/><span>TSP<small>SALES PROGRESSOR</small></span></div>}
        <div className={styles.card} data-ready={verified} data-error={failed}>
          <svg aria-hidden viewBox="0 0 64 64" className={styles.mark}>
            <circle cx="32" cy="32" r="26" pathLength="100" className={styles.track}/>
            <circle cx="32" cy="32" r="26" pathLength="100" className={styles.ring}/>
            <path pathLength="1" d={failed ? "M32 20v14m0 9v.1" : "M20 32l8 8 16-18"} />
          </svg>
          <div role={failed ? "alert" : "status"} aria-live="polite" aria-atomic="true">
            <div className={styles.copy} key={current}>
              <h1>{title}</h1>
              <p>{detail}</p>
            </div>
          </div>
          {(failed || (slow && verified)) && <div className="arc-scope">
            <Button type="button" size="lg" variant="primary" style={primary} onClick={() => {
              if (!preview) window.location.replace(verified ? target : "/login");
            }}>{verified ? "Continue" : "Go to sign in"}</Button>
          </div>}
          {!preview && verified && <noscript><a href={target}>Continue</a></noscript>}
        </div>
      </div>
    </section>
  );
}
