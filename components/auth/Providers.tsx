"use client";
import { useEffect, useRef, useState } from "react";
import { signIn } from "next-auth/react";
import { GlassLayer } from "@/components/futureglass/liquid-glass/glass-layer";
import { GlassBadge } from "@/components/futureglass/liquid-glass/glass-badge";
import { GoogleIcon } from "@/components/login/GoogleIcon";
import { MicrosoftIcon } from "@/components/login/MicrosoftIcon";
import "./auth.css";

export function LastUsed() {
  return (
    <GlassBadge speed={0} tint={0.98} className="auth-last">
      Last used
    </GlassBadge>
  );
}
const names = { google: "Google", "azure-ad": "Microsoft", apple: "Apple" };
type Method = keyof typeof names;
export function Providers({
  apple,
  preview,
  disabled,
  onBusy,
  onStart,
  onFailure,
  register,
  progressor,
  resume,
}: {
  apple?: boolean;
  preview?: boolean;
  disabled?: boolean;
  onBusy: (value: boolean) => void;
  onStart: () => void;
  onFailure: () => void;
  register?: boolean;
  progressor?: boolean;
  resume?: `/login?callbackUrl=${string}`;
}) {
  const [last, setLast] = useState(preview ? "azure-ad" : "");
  const [busy, setBusy] = useState("");
  const methods = useRef<HTMLDivElement>(null);
  const [glassReady, setGlassReady] = useState(false);

  useEffect(() => {
    // The hidden hover lenses share a renderer with the badge. Warming it
    // during the entrance can swallow the whole fade on a cold phone.
    const tiles = Array.from(methods.current?.querySelectorAll("button") ?? []);
    const entrances = tiles.flatMap((tile) => tile.getAnimations?.() ?? []);
    let active = true;
    Promise.allSettled(entrances.map((animation) => animation.finished)).then(() => {
      if (active) setGlassReady(true);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (preview) return;
    setLast(document.cookie.match(/(?:^|; )tsp-last-method=([\w-]+)/)?.[1] ?? "");
    function reset() {
      setBusy("");
      onBusy(false);
    }
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, [preview, onBusy]);
  async function start(id: Method) {
    if (busy || disabled) return;
    onStart();
    setBusy(id);
    onBusy(true);
    try {
      if (preview) {
        await new Promise((r) => setTimeout(r, 950));
        onFailure();
        return;
      }
      document.cookie =
        "tsp-signup-choice=" + (progressor ? "progressor" : "agency") + "; Path=/; SameSite=Lax; Max-Age=900";
      await signIn(id, { callbackUrl: resume ?? "/?arrival=provider" });
    } catch {
      onFailure();
    } finally {
      setBusy("");
      onBusy(false);
    }
  }
  return (
    <>
      <div className="auth-methods" ref={methods}>
        {(Object.keys(names) as Method[])
          .filter((id) => id !== "apple" || apple || preview)
          .map((id) => (
            <button
              type="button"
              key={id}
              disabled={disabled || !!busy}
              aria-busy={busy === id}
              aria-label={"Continue with " + names[id] + (last === id ? ", last used" : "")}
              onClick={() => start(id)}
            >
              <span aria-hidden="true" className="auth-method-glass" data-glass-host="">
                {glassReady && (
                  <GlassLayer material="clear" trigger="button" backdrop=".auth-sheet" except=".auth-methods button" />
                )}
              </span>
              <span className="auth-tip">{names[id]}</span>
              {busy === id ? (
                <span className="auth-spin" />
              ) : id === "apple" ? (
                <img alt="" src="/sign-in-apple.png" width="48" height="48" />
              ) : id === "google" ? (
                <GoogleIcon />
              ) : (
                <MicrosoftIcon />
              )}
              {last === id && (glassReady ? <LastUsed /> : (
                <span className="auth-last inline-flex rounded-full" data-glass-host="">Last used</span>
              ))}
            </button>
          ))}
      </div>
      <div className="auth-divider">or {register ? "sign up" : "sign in"} with email</div>
    </>
  );
}
