"use client";

import { useEffect, useRef, type ComponentPropsWithoutRef, type ReactNode } from "react";
import "./auth.css";

// Keep the document as the only scroller. On iOS the keyboard can reduce the
// visible area without resizing the layout or moving a field that's already focused.
export function AuthViewport({ preview, ...props }: ComponentPropsWithoutRef<"section"> & { preview?: boolean }) {
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    const page = root.current;
    const viewport = window.visualViewport;
    if (preview || !page || !viewport) return;
    const compact = window.matchMedia("(max-width: 640px), (max-height: 520px) and (pointer: coarse)");

    // On a short page the scroll range can end halfway through the wordmark.
    // Fade it as a unit over the first 24px of scrolling.
    const brand = page.querySelector<HTMLElement>(".auth-brand")
      ?? page.querySelector(".auth-invite-content img")?.parentElement;
    function fadeBrand() {
      if (!brand) return;
      const opacity = compact.matches && window.scrollY > 0 ? String(Math.max(0, 1 - window.scrollY / 24)) : "";
      if (brand.style.opacity !== opacity) brand.style.opacity = opacity;
    }
    if (brand) {
      fadeBrand();
      compact.addEventListener("change", fadeBrand);
      window.addEventListener("scroll", fadeBrand, { passive: true });
    }

    let timer: number;
    function revealField() {
      const field = document.activeElement;
      if (!compact.matches || !viewport || viewport.scale !== 1 || !(field instanceof HTMLInputElement) || !page?.contains(field)) return;
      const rect = field.getBoundingClientRect();
      const banner = document.querySelector('.cookie-settings-layer [data-face="bar"]');
      const top = viewport.offsetTop + 32; // Clear the soft edge and floating label.
      const bottom = Math.min(viewport.offsetTop + viewport.height, banner?.getBoundingClientRect().top ?? Infinity) - 16;
      if (bottom - top < rect.height) return;
      const delta = rect.top < top ? rect.top - top : Math.max(0, rect.bottom - bottom);
      if (Math.abs(delta) >= 1) window.scrollBy({ top: delta, behavior: "instant" });
    }
    function schedule() {
      // Let the browser pan for the keyboard and finish validation reflow.
      // Never follow scroll events or pull someone back while they're reading.
      window.clearTimeout(timer);
      timer = window.setTimeout(revealField, 120);
    }
    const observer = new ResizeObserver(schedule);
    if (page.firstElementChild) observer.observe(page.firstElementChild);
    page.addEventListener("focusin", schedule);
    viewport.addEventListener("resize", schedule);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
      compact.removeEventListener("change", fadeBrand);
      window.removeEventListener("scroll", fadeBrand);
      page.removeEventListener("focusin", schedule);
      viewport.removeEventListener("resize", schedule);
    };
  }, [preview]);

  return <section ref={root} {...props} />;
}

// Invitation cards keep their own centred composition and entrance.
export function InvitationFrame({ children }: { children: ReactNode }) {
  return (
    <AuthViewport className="auth-live auth-invitation">
      <div className="auth-invite-content">{children}</div>
    </AuthViewport>
  );
}
