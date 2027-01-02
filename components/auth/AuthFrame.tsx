"use client";
import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import { BrandMark } from "@/components/brand/BrandMark";
import { PageTitle } from "@/components/ui/PageTitle";
import { TrustStrip } from "@/components/ui/TrustStrip";
import { AuthViewport } from "./AuthViewport";
import "@/components/arc/cookie-consent/scope.css";

export const coral = "#FF6B4A";
export const FullAuthPreview = createContext(false);
export const primary = {
  "--foreground": coral,
  "--background": "#fff",
  width: "100%",
} as React.CSSProperties;

export function AuthFrame({
  title,
  journey,
  arrival,
  subtitle,
  children,
  track,
  preview,
  footer,
  trust,
}: {
  title: string;
  journey?: boolean;
  arrival?: ReactNode;
  subtitle?: string;
  children: ReactNode;
  track?: ReactNode;
  preview?: boolean;
  footer?: ReactNode;
  trust?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const embedded = !useContext(FullAuthPreview) && preview;
  useEffect(() => {
    const box = panel.current;
    if (!box) return;
    const content = box.firstElementChild;
    if (!(content instanceof HTMLElement)) return;
    const resize = () => {
      // The entrance scales the sheet. Its painted height during that animation
      // is smaller than the space the form and floating labels actually need.
      box.style.height = content.offsetHeight + "px";
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(content);
    return () => observer.disconnect();
  }, []);
  return (
    <AuthViewport
      preview={embedded}
      className={embedded ? "auth-view auth-fixture" : "auth-view auth-live"}
      data-journey={journey || undefined}
      data-departing={!!arrival || undefined}
      onPointerDown={(event) => {
        if (event.pointerType !== "touch" || !event.isPrimary || !(event.target instanceof Element)) return;
        const link = event.target.closest("a:not(.auth-return), .auth-link:enabled, .wlink:enabled, .wcreate");
        if (!link || window.matchMedia("(prefers-reduced-motion: reduce), (forced-colors: active)").matches) return;
        // A short tap can end before :active paints. Never delay the link's action.
        link.animate(
          [
            { backgroundPosition: "100% 50%" },
            { backgroundPosition: "0% 50%", offset: 0.36 },
            { backgroundPosition: "0% 50%", offset: 0.55 },
            { backgroundPosition: "100% 50%" },
          ],
          { duration: 340, easing: "ease-out" },
        );
      }}
    >
      <div className="auth-center" inert={!!arrival}>
        {(!embedded || journey) && (
          <div className="auth-brand">
            <BrandMark size={38} />
            <span>
              TSP<small>SALES PROGRESSOR</small>
            </span>
          </div>
        )}
        <div className="auth-title" key={title}>
          <PageTitle title={title} subtitle={subtitle} />
        </div>
        {track}
        <div className="auth-sheet" ref={panel}>
          <div className="auth-pad">{children}</div>
        </div>
        {footer}
        {trust && (
          <div className="auth-trust">
            <TrustStrip
              variant="plain"
              items={[{ label: "SSL encrypted" }, { label: "GDPR compliant" }, { label: "UK data" }]}
            />
          </div>
        )}
      </div>
      {arrival}
    </AuthViewport>
  );
}
export function Feedback({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="auth-error">
      {children}
    </p>
  );
}
export function Tick() {
  return (
    <svg
      className="auth-tick"
      aria-hidden
      viewBox="0 0 24 24"
      width="21"
      height="21"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path pathLength="1" d="M4 12l5 5L20 6" />
    </svg>
  );
}
