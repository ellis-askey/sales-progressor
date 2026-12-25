"use client";

import { useState } from "react";
import { NavigationToggleIcon } from "@/components/layout/futureglass/FutureGlassRail";
import { SearchLauncher } from "@/components/layout/futureglass/SearchLauncher";
import { ShellCount } from "@/components/layout/futureglass/ShellCount";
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
  const [expanded, setExpanded] = useState(false);
  const [count, setCount] = useState(3);
  const [searched, setSearched] = useState(false);
  return (
    <div className="grid grid-cols-2 gap-4">
      <NavigationMenuExample hasPendingWork={false} />
      <NavigationMenuExample hasPendingWork />
      <div className="col-span-2 flex items-center gap-2">
        <button type="button" className="fgsh-cup fgsh-collapse" aria-label="Toggle navigation preview" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}><NavigationToggleIcon /></button>
        <SearchLauncher onOpen={() => setSearched(value => !value)} />
      </div>
      {searched && <span className="col-span-2 text-xs" role="status">Search launcher selected.</span>}
      <button type="button" className="fgsh-cup fgsh-item col-span-2" data-active={expanded} onClick={() => setCount(count === 3 ? 125 : count ? 0 : 3)}>
        {expanded && <span className="fgsh-active-pill" />}
        <span className="fgsh-label">Reminders</span><ShellCount value={count} />
      </button>
    </div>
  );
}
