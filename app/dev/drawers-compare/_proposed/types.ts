// Shared type for the drawers-compare proposed implementations. Lives in its own
// module so per-group fragment files can import it without a circular dependency
// through the barrel registry.

import type { ReactNode } from "react";
import type { RenderCtx } from "@/app/dev/sheets/_registry/types";

export type ProposedEntry = {
  /** The real intended GlassDrawer implementation, same fixture as current. */
  render: (ctx: RenderCtx) => ReactNode;
  /** Intended production width in px for a side/modal drawer (if non-default). */
  width?: number;
  /** Meaningful differences from the current implementation, for review. */
  differences?: string[];
  /** Bumped whenever this proposed implementation changes after an approval, so
   *  the workspace resets that drawer's approval to "revised" (brief: reset
   *  approval when the proposal changes). Start at 1. */
  version?: number;
};
