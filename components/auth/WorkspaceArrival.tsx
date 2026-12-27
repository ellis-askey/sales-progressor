import { useId } from "react";
import { extractFirstName } from "@/lib/contacts/displayName";
import styles from "./Arrival.module.css";

export function Seal() {
  const id = useId();
  return (
    <div className={styles.orb}>
      <svg data-studio-mark="" viewBox="0 0 100 100" aria-hidden="true">
        <defs>
          <linearGradient id={id + "rim"} x2=".36" y2="1">
            <stop stopColor="white" />
            <stop offset=".32" stopColor="#ffd8ab" />
            <stop offset=".72" stopColor="#e44627" />
            <stop offset="1" stopColor="#ffb28b" />
          </linearGradient>
          <radialGradient id={id + "amber"} cx=".33" cy=".17" r=".89">
            <stop stopColor="#ffb476" />
            <stop offset=".5" stopColor="#ff724c" />
            <stop offset=".85" stopColor="#f95230" />
            <stop offset="1" stopColor="#ff875a" />
          </radialGradient>
          <linearGradient id={id + "lens"} x2=".25" y2="1">
            <stop stopColor="white" stopOpacity=".85" />
            <stop offset=".54" stopColor="#ffefe0" stopOpacity=".08" />
            <stop offset="1" stopColor="white" stopOpacity="0" />
          </linearGradient>
        </defs>
        <circle cx="50" cy="50" r="49" fill={"url(#" + id + "rim)"} />
        <circle cx="50" cy="50" r="47.5" fill={"url(#" + id + "amber)"} />
        <path d="M5 52 A45 45 0 0 1 94 41 Q45 27 5 52" fill={"url(#" + id + "lens)"} />
        <path
          d="M15 21Q38 -3 70 9M31 91Q64 106 87 74"
          stroke="#fff9df"
          opacity=".8"
          fill="none"
          strokeWidth="1.1"
        />
        <g fill="none" stroke="white" strokeWidth="6.85" strokeLinecap="round" strokeLinejoin="round">
          <path data-arc="" className={styles.arcLight} d="M79.13 66.25A33.45 33.45 0 1 1 79.13 33.75" />
          <path data-ink="" className={styles.checkLight} d="M35.3 50.4L45.55 60.65L65.95 38.5" />
        </g>
      </svg>
    </div>
  );
}

export function Welcome({ name, registration }: { name?: string | null; registration: boolean }) {
  const first = name?.trim() ? extractFirstName(name) : "";
  return (
    <h1>
      {registration ? "Welcome to TSP" : "Welcome back"}
      {first && !first.includes("@") ? ", " + first : ""}
      <span>.</span>
    </h1>
  );
}

// The agent shell deliberately boots in a fresh document. Only carry dimensions, timing
// and the greeting type across that boundary, never identity or session data.
export const handoffKey = "tsp:arrival:v2";

export function WorkspaceArrival({ name, intro }: { name?: string | null; intro: boolean }) {
  // Like ThemeModeBoot, start before React hydrates. A slow first render
  // must not spend the remaining pen stroke while the screen is frozen.
  const boot = `(function(){
    try {
      var key = "${handoffKey}", saved = sessionStorage.getItem(key);
      if (!saved) return;
      sessionStorage.removeItem(key);
      var parts = saved.slice(1).split(",");
      var age = Date.now() - Number(parts[0]);
      if (location.pathname !== "/agent/hub" || parts.length !== 5 || !(age >= 0 && age < 60000)
          || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      var root = document.documentElement;
      var arc = Math.min(910, Math.max(0, Number(parts[3]) || 0));
      var tick = Math.min(980, Math.max(0, Number(parts[4]) || 0));
      root.style.setProperty("--arc-offset", -arc + "ms");
      root.style.setProperty("--tick-offset", -tick + "ms");
      if (arc < 840) {
        root.style.setProperty("--arrival-x", (Number(parts[1]) || 0) + "px");
        root.style.setProperty("--arrival-y", (Number(parts[2]) || 0) + "px");
      }
      root.dataset.tspArrival = saved[0] === "r" ? "new" : "back";
      var panel = document.querySelector("[data-workspace-arrival]");
      var expire = function(){
        delete root.dataset.tspArrival;
        ["--arc-offset","--tick-offset","--arrival-x","--arrival-y"].forEach(function(key){root.style.removeProperty(key)});
      };
      var intro = panel && panel.dataset.intro === "true";
      // The first welcome covers this layer as soon as it is ready. Keep a
      // bounded escape hatch even if that bundle never reaches the device.
      var limit = setTimeout(expire, intro ? 12000 : 6500);
      var release = function(){
        if (intro) return;
        clearTimeout(limit);
        setTimeout(expire, 3200);
      };
      if (tick >= 980 || !panel || !panel.getAnimations) return release();
      // Keep the CSS curves and give them one clock. Only the short, unfinished
      // drawing is frame paced. Normal motion resumes after the last stroke.
      var clips = panel.getAnimations({subtree:true});
      clips.forEach(function(a){a.pause()});
      var played = 0, last;
      requestAnimationFrame(function draw(now){
        if (!root.dataset.tspArrival || !panel.isConnected) return;
        played += Math.min(50, now - (last || now));
        last = now;
        clips.forEach(function(a){
          if (!a.effect || a.playState === "idle" || a.playState === "finished") return;
          if (played >= a.effect.getComputedTiming().endTime) a.finish();
          else a.currentTime = played;
        });
        if (played < 980 - tick) return requestAnimationFrame(draw);
        clips.forEach(function(a){if (a.playState === "paused") a.play()});
        release();
      });
    } catch {}
  })();`;
  return (
    <>
      <div className={styles.reveal} data-workspace-arrival="" data-intro={intro} aria-hidden="true">
        <Seal />
        <div className={styles.back}>
          {!intro && <Welcome name={name} registration={false} />}
        </div>
        <div className={styles.newAccount}>
          {intro ? <h1>Account created</h1> : <Welcome name={name} registration />}
        </div>
      </div>
      <script dangerouslySetInnerHTML={{ __html: boot }} />
    </>
  );
}
