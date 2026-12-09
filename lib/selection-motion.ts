import { animate } from "motion/react";
import { motionTokens } from "@/lib/motion-tokens";

export function measureSelectionRow(row: HTMLElement) {
  return { y: row.offsetTop, height: row.offsetHeight, opacity: 1 };
}

export function travelSelection(surface: HTMLElement, target: ReturnType<typeof measureSelectionRow>) {
  return animate(surface, target, { ...motionTokens.spring.morph, opacity: { duration: 0 } });
}
