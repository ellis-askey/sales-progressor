"use client";

import { useLayoutEffect, type RefObject } from "react";
import "./scroll-fade.css";

// Observe both the viewport and its content so filtering and expanding rows
// update the mask even when the viewport itself hasn't changed size.
export function useScrollFade(ref: RefObject<HTMLElement | null>, active = true) {
  useLayoutEffect(() => {
    const node = ref.current;
    if (!active || !node) return;
    const depth = (hidden: number) => hidden <= 1 ? "0px" : Math.min(24, hidden * .6) + "px";
    const update = () => {
      node.style.setProperty("--fade-top", depth(node.scrollTop));
      node.style.setProperty("--fade-bottom", depth(node.scrollHeight - node.clientHeight - node.scrollTop));
    };
    update();
    const sizes = new ResizeObserver(update);
    sizes.observe(node);
    if (node.firstElementChild) sizes.observe(node.firstElementChild);
    node.addEventListener("scroll", update, { passive: true });
    return () => {
      sizes.disconnect();
      node.removeEventListener("scroll", update);
    };
  }, [ref, active]);
}
