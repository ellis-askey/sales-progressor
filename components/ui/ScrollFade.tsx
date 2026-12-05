"use client";

// Soft-edge vertical scroller (critique #292). A scroll container whose top and
// bottom edges fade dynamically instead of ending on a hard cut: the bottom
// fades while there's more below, the top fades in once you've scrolled down, it
// reaches a true hard edge only at the very end, and shows no fade at all when
// nothing overflows. One shared tool so the soft edge is identical everywhere.
//
// How it works: useVerticalEdgeFade masks the content to transparency at the
// edges. So this MUST sit on the opaque surface it should dissolve TO — inside a
// dropdown's background container, or a modal / drawer / panel body. Don't let it
// float directly over other content, or the faded edge reveals what's behind it.
// For a floating dropdown, keep the background + border + shadow on the OUTER
// element and put the rows inside this.

import { type HTMLAttributes, type ReactNode } from "react";
import { useVerticalEdgeFade } from "@/lib/agent/use-edge-fade";

type ScrollFadeProps = HTMLAttributes<HTMLDivElement> & {
  maxHeight?: number | string;
  children: ReactNode;
};

export function ScrollFade({ maxHeight, style, onScroll, children, ...rest }: ScrollFadeProps) {
  const { ref, onScroll: fadeScroll, mask } = useVerticalEdgeFade();
  return (
    <div
      ref={ref}
      onScroll={(e) => { fadeScroll(); onScroll?.(e); }}
      style={{
        overflowY: "auto",
        ...(maxHeight != null ? { maxHeight } : null),
        ...style,
        // Mask wins over any passed style so the fade is never accidentally lost.
        maskImage: mask,
        WebkitMaskImage: mask,
      }}
      {...rest}
    >
      {children}
    </div>
  );
}
