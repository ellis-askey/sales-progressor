"use client";

import { useState } from "react";
import { FutureGlassVisibilitySelector } from "@/components/layout/futureglass/FutureGlassVisibilitySelector";
import type { FileViewMode } from "@/components/layout/ViewModeToggle";
import "@/app/agent/styles/shell-futureglass.css";
import "@/app/dev/futureglass/futureglass.css";

export function NavigationVisibilitySpecimen({ labelled }: { labelled: boolean }) {
  const [mode, setMode] = useState<FileViewMode>("all");
  return (
    <div className="fgsh-rail-visibility" data-collapsed={!labelled}>
      <FutureGlassVisibilitySelector labelled={labelled} mode={mode} onChange={setMode} />
    </div>
  );
}
