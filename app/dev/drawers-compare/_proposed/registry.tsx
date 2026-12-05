// Proposed GlassDrawer implementations for the drawers-compare workspace.
//
// Each key is a /dev/sheets registry id. `render(ctx)` renders the REAL intended
// GlassDrawer implementation (exactly what will migrate into production) using
// the SAME safe fixture as the current side. Entries are added in bulk as each
// drawer's proposed implementation is built; until then the frame shows
// "proposed pending", so the workspace is usable incrementally.
//
// `differences` is the per-drawer "meaningful differences" callout surfaced in
// the workspace — width changes, relocated controls, scroll/footer/hierarchy/
// animation, or any judgement call. Keep it honest: do NOT leave it empty for
// anything that materially changed the experience.

import type { ReactNode } from "react";
import type { RenderCtx } from "@/app/dev/sheets/_registry/types";

export type ProposedEntry = {
  /** The real intended GlassDrawer implementation, same fixture as current. */
  render: (ctx: RenderCtx) => ReactNode;
  /** Intended production width in px for a side/modal drawer (if non-default). */
  width?: number;
  /** Meaningful differences from the current implementation, for review. */
  differences?: string[];
};

export const PROPOSED: Record<string, ProposedEntry> = {
  // Filled in bulk — see docs/active/drawers-migration/manifest.json for status.
};
