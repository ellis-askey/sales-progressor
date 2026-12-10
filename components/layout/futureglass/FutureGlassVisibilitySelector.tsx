"use client";

import { useRef } from "react";
import { User, Users } from "@phosphor-icons/react";
import { GlassTabs, type GlassTabOption } from "@/app/dev/futureglass/liquid-glass/glass-tabs";
import { Popover } from "@/components/ui/Popover";
import type { FileViewMode } from "@/components/layout/ViewModeToggle";

const OPTIONS: GlassTabOption<FileViewMode>[] = [
  { value: "all", label: "All sales" },
  { value: "mine", label: "My sales" },
];

export function FutureGlassVisibilitySelector({ labelled, mode, onChange }: {
  labelled: boolean;
  mode: FileViewMode;
  onChange: (mode: FileViewMode) => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const Icon = mode === "all" ? Users : User;
  const label = mode === "all" ? "All" : "Mine";
  const options = (choose: (next: FileViewMode) => void) =>
    <GlassTabs futureGlass size="sm" className="fgsh-scope-options" aria-label="Sales visibility"
      options={OPTIONS} value={mode} onValueChange={choose} />;

  if (labelled) return options(onChange);
  return (
    <Popover preset="popover" placement="bottom-start" width={190} focusFirstOnKeyboardOpen
      trigger={(open) => (
        <button ref={trigger} type="button" className="fgsh-item fgsh-rail-item fgsh-scope-trigger"
          aria-label={`Sales visibility: ${mode === "all" ? "All sales" : "My sales"}`} aria-expanded={open}>
          <Icon size={18} aria-hidden />
          <span>{label}</span>
        </button>
      )}>
      {(close) => (
        <div className="fgsh-scope-popup" onKeyDown={(event) => {
          if (event.key === "Escape") trigger.current?.focus({ preventScroll: true });
        }}>
          {options((next) => {
            onChange(next);
            close();
            trigger.current?.focus({ preventScroll: true });
          })}
        </div>
      )}
    </Popover>
  );
}
