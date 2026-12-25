"use client";

import "./tabs.css";
import { GlassStyles, GlassTabs } from "@/app/dev/futureglass/liquid-glass";

export function ExampleTabs({ labels, value, on, name }: {
  labels: string[];
  value: number;
  on: (i: number) => void;
  name: string;
}) {
  return (
    <div className="fl-glass-tabs">
      <GlassStyles />
      <GlassTabs
        aria-label={name}
        value={String(value)}
        onValueChange={(next) => on(Number(next))}
        options={labels.map((label, i) => ({ label, value: String(i) }))}
        size="md"
        futureGlass
      />
    </div>
  );
}
