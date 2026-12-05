import { useEffect, useRef, useState } from "react";

// Edge-fade mask for a horizontal scroller — the same behaviour as the portal
// ProgressStripScroller, extracted so both can share it. Fades whichever edge
// is currently clipped (never a blunt cut-off), and drops the fade on an edge
// once you've scrolled fully to it: at rest only the right fades; once you move
// the left fades in; at the far right only the left stays. No fade at all when
// the content isn't overflowing.
//
// Returns a ref for the scroll element, an onScroll handler, and the mask
// string to apply as maskImage / WebkitMaskImage. Recomputes on scroll, on
// resize (ResizeObserver + window), and after every render (so a change in the
// scrolled content's width — e.g. a segment filter dropping columns — is
// caught); the setState is guarded so an unchanged mask never re-renders.

const FADE = 28;

export function useEdgeFadeMask() {
  const ref = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const [mask, setMask] = useState<string>(
    `linear-gradient(to right, black 0px, black ${FADE}px, black calc(100% - ${FADE}px), transparent 100%)`,
  );

  function update() {
    const el = ref.current;
    if (!el) return;
    const overflowing = el.scrollWidth > el.clientWidth + 1;
    const atStart = el.scrollLeft <= 1;
    const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;
    const leftCol = overflowing && !atStart ? "transparent" : "black";
    const rightCol = overflowing && !atEnd ? "transparent" : "black";
    const next = `linear-gradient(to right, ${leftCol} 0px, black ${FADE}px, black calc(100% - ${FADE}px), ${rightCol} 100%)`;
    setMask((prev) => (prev === next ? prev : next));
  }

  // rAF-coalesced: scroll/resize fire many times per gesture, and each call
  // reads layout (scrollWidth/scrollLeft) then may repaint the CSS mask over the
  // backdrop-filtered columns — doing that per event forces a reflow on every
  // tick and makes the carousel feel jumpy. Collapsing to one update per frame
  // keeps the scroll smooth; the final mask is identical.
  function schedule() {
    if (rafRef.current != null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      update();
    });
  }

  // After every render — catches content-width changes (e.g. a segment filter
  // changing how many columns there are). Synchronous (not rAF) so a layout
  // change is reflected immediately; the guarded setState avoids a loop.
  useEffect(update);

  useEffect(() => {
    update();
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(schedule);
    ro.observe(el);
    window.addEventListener("resize", schedule);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", schedule);
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { ref, onScroll: schedule, mask };
}

// Vertical sibling of useEdgeFadeMask — softens the TOP and BOTTOM edges of a
// vertical scroller so a long/overflowing list dissolves instead of ending on a
// hard cut (critique #292). Same dynamic behaviour: at rest only the bottom
// fades; scroll down and the top fades in; at the very bottom only the top
// stays; no fade at all when the content isn't overflowing. Background-agnostic
// (it masks the content to transparent) so it works on any surface, light or
// dark, unlike a background-coloured overlay.
//
// Usage: const { ref, onScroll, mask } = useVerticalEdgeFade();
//   <div ref={ref} onScroll={onScroll}
//        style={{ overflowY: "auto", maskImage: mask, WebkitMaskImage: mask }}>…</div>
const FADE_Y = 24;

export function useVerticalEdgeFade() {
  const ref = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const [mask, setMask] = useState<string>(
    `linear-gradient(to bottom, black 0px, black ${FADE_Y}px, black calc(100% - ${FADE_Y}px), transparent 100%)`,
  );

  function update() {
    const el = ref.current;
    if (!el) return;
    const overflowing = el.scrollHeight > el.clientHeight + 1;
    const atTop = el.scrollTop <= 1;
    const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
    const topCol = overflowing && !atTop ? "transparent" : "black";
    const bottomCol = overflowing && !atBottom ? "transparent" : "black";
    const next = `linear-gradient(to bottom, ${topCol} 0px, black ${FADE_Y}px, black calc(100% - ${FADE_Y}px), ${bottomCol} 100%)`;
    setMask((prev) => (prev === next ? prev : next));
  }

  function schedule() {
    if (rafRef.current != null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      update();
    });
  }

  // After every render — catches content-height changes (rows added/filtered).
  useEffect(update);

  useEffect(() => {
    update();
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(schedule);
    ro.observe(el);
    window.addEventListener("resize", schedule);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", schedule);
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { ref, onScroll: schedule, mask };
}
