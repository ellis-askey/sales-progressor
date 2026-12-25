"use client";

import { useEffect, useRef } from "react";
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
  const dismiss = useRef<number | undefined>(undefined);
  const cancelDismiss = () => window.clearTimeout(dismiss.current);
  useEffect(() => cancelDismiss, [labelled]);
  const Icon = mode === "all" ? Users : User;
  const label = mode === "all" ? "All" : "Mine";
  const options = (choose: (next: FileViewMode) => void) =>
    <GlassTabs futureGlass size="sm" className="fgsh-scope-options" aria-label="Sales visibility"
      options={OPTIONS} value={mode} onValueChange={choose} />;

  if (labelled) return options(onChange);
  return (
    <Popover preset="popover" bare neutral anim="scale" placement="bottom-start" width={186} focusFirstOnKeyboardOpen restoreTriggerFocus
      trigger={(open) => (
        <button ref={trigger} onClick={cancelDismiss} type="button" className="fgsh-cup fgsh-item fgsh-rail-item fgsh-scope-trigger"
          aria-label={`Sales visibility: ${mode === "all" ? "All sales" : "My sales"}`} aria-expanded={open}>
          <span key={mode} className="fgsh-scope-identity"><Icon size={18} aria-hidden /><span>{label}</span></span>
        </button>
      )}>
      {(close) => (
        <div className="fgsh-scope-popup" onPointerDown={cancelDismiss}
          onKeyDown={event => { if (event.key === "Escape" || event.key === "Tab") cancelDismiss(); }}>
          {options(next => {
            cancelDismiss();
            onChange(next);
            // Commit immediately, but leave the travelling lens visible before dismissal.
            if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.rm === "1") {
              close();
              return;
            }
            dismiss.current = window.setTimeout(() => {
              if (trigger.current?.getAttribute("aria-expanded") === "true") close();
            }, 320);
          })}
        </div>
      )}
    </Popover>
  );
}
