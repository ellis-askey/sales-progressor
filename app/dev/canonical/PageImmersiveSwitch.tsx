"use client";

// Mounts ONE of the two views, never both: the review gallery (children) in review
// mode, the faithful real-layout (immersiveView) in immersive mode. Unmounting the
// inactive one means only the active view's StatePickers register with the dock
// (so the dock drives what's on screen) and only one heavy tree renders (so it's
// quick). Pages without a real layout yet pass no immersiveView and fall back to
// the gallery + chrome-strip CSS.
import { type ReactNode } from "react";
import { useCanonicalEnv } from "./dock-context";

export function PageImmersiveSwitch({ immersiveView, children }: { immersiveView?: ReactNode; children: ReactNode }) {
  const { immersive } = useCanonicalEnv();
  if (immersive && immersiveView) return <>{immersiveView}</>;
  return <>{children}</>;
}
