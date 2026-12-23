"use client";

// Shared context for the canonical control dock. Kept in its own tiny module so
// both the dock owner (CanonicalTheme) and the deeply-nested consumers
// (StatePicker in the specimen files, and cards that hide parts per role) can
// import it without pulling in the heavy shell or risking a circular import.
import { createContext, useContext } from "react";

// ── Per-card state registry ───────────────────────────────────────────────────
// Each StatePicker registers its control here instead of drawing inline; the dock
// renders them all for the current page. onChange is a STABLE wrapper (it calls a
// ref inside StatePicker) so re-registration isn't needed when the parent
// re-renders. order = registration order ≈ page order.
export type DockControl = {
  id: string;
  label: string;
  options: readonly string[];
  value: string;
  onChange: (value: string) => void;
  order: number;
};

export type DockRegistry = {
  register: (control: Omit<DockControl, "order">) => void;
  unregister: (id: string) => void;
  setValue: (id: string, value: string) => void;
};

export const DockRegistryContext = createContext<DockRegistry | null>(null);
export const useDockRegistry = () => useContext(DockRegistryContext);

// ── Viewer role + immersive mode ──────────────────────────────────────────────
// Role only hides what a given viewer isn't shown — it does not re-fetch data.
// The five roles map to the three business types (agency, external progression
// business, TSP internal). Immersive strips the review chrome so the page reads
// like the real thing.
export const VIEWER_ROLES = [
  { key: "director", label: "Agency · Director" },
  { key: "negotiator", label: "Agency · Negotiator" },
  { key: "owner", label: "Progression · Owner" },
  { key: "progressor", label: "Progression · Progressor" },
  { key: "tsp", label: "TSP internal" },
] as const;

export type ViewerRole = (typeof VIEWER_ROLES)[number]["key"];

export const CanonicalEnvContext = createContext<{ role: ViewerRole; immersive: boolean }>({
  role: "director",
  immersive: false,
});
export const useCanonicalEnv = () => useContext(CanonicalEnvContext);

// Convenience: does the current viewer belong to the agency (vs a progression
// business or TSP)? Handy for the common "agency-only" / "internal-only" splits.
export function roleGroup(role: ViewerRole): "agency" | "progression" | "tsp" {
  if (role === "director" || role === "negotiator") return "agency";
  if (role === "owner" || role === "progressor") return "progression";
  return "tsp";
}
