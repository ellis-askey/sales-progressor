"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ArrowCounterClockwise } from "@phosphor-icons/react";
import { CalendarDateTile } from "@/app/dev/components/align/hub/CalendarDateTile";
import { Button } from "@/components/arc/button/button";

export function ReplayPreview({ children, onReplay }: { children: ReactNode; onReplay?: () => void }) {
  const [replay, setReplay] = useState(0);
  return <div className="space-y-2">
    <Button type="button" size="xs" variant="ghost" onClick={() => { onReplay?.(); setReplay((previous) => previous + 1); }}>
      <ArrowCounterClockwise size={14} aria-hidden /> Replay animation
    </Button>
    <div key={replay}>{children}</div>
  </div>;
}

export function CalendarDateReplay() {
  const [nextDay, setNextDay] = useState(false);
  return <div className="space-y-2">
    <Button type="button" size="xs" variant="ghost" onClick={() => setNextDay((previous) => !previous)}>
      <ArrowCounterClockwise size={14} aria-hidden /> Replay date transition
    </Button>
    <CalendarDateTile dateISO={nextDay ? "2026-12-11T12:00:00Z" : "2026-12-10T12:00:00Z"} size="md" />
  </div>;
}

export function ReducedMotionPreview() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const root = document.documentElement;
    const previous = root.getAttribute("data-rm");
    root.setAttribute("data-rm", "1");
    return () => {
      if (previous == null) root.removeAttribute("data-rm");
      else root.setAttribute("data-rm", previous);
    };
  }, [enabled]);

  return <label className="mt-3 flex w-fit items-center gap-2">
    <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
    Preview reduced motion
  </label>;
}
