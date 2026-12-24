import type { ComponentPropsWithoutRef } from "react";
import { DateField } from "./DateField";

type Props = Omit<ComponentPropsWithoutRef<typeof DateField>, "aria-label" | "className"> & { label: string };

export function InlinePanelDate({ label, ...props }: Props) {
  return (
    <label className="hw-panel-date">
      <span className="hw-panel-label">{label}</span>
      <DateField {...props} aria-label={label} className="agent-input" />
    </label>
  );
}
