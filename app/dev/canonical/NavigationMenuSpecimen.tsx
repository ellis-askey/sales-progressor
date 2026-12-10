"use client";

import { useState } from "react";
import { NavigationMenuButton } from "@/components/layout/futureglass/FutureGlassTopBar";

function NavigationMenuExample({ hasPendingWork }: { hasPendingWork: boolean }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-2">
      <p className="text-xs">{hasPendingWork ? "Pending work" : "No pending work"}</p>
      <span className="relative inline-flex">
        <NavigationMenuButton navOpen={open} hasPendingWork={hasPendingWork} onOpenNav={() => setOpen((previous) => !previous)} />
      </span>
      {open && <p className="text-sm">Navigation opened.</p>}
    </div>
  );
}

export function NavigationMenuSpecimen() {
  return (
    <div className="grid grid-cols-2 gap-4">
      <NavigationMenuExample hasPendingWork={false} />
      <NavigationMenuExample hasPendingWork />
    </div>
  );
}
