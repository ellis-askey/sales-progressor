"use client";

// Canonical multi-select filter dropdown — a toolbar control that looks like the
// single Select (hairline trigger, coral on hover, caret) but opens a checklist
// of options the user can pick several of. Built from canonical primitives: the
// Popover surface, FilterCheckbox rows (animated tick), and a Clear footer.
// Selection is controlled by the caller (URL-driven on the pages that use it);
// an empty array means "no filter" (all). Used by the Automated-emails toolbar.

import { Button } from "@/components/arc/button/button";
import { Checkbox } from "@/components/ui/Checkbox";
import { CaretDown } from "@phosphor-icons/react";
import { Popover } from "@/components/ui/Popover";
import { FilterCheckbox } from "@/components/ui/FilterCheckbox";

export type MultiOption = { value: string; label: string };

export function MultiSelectDropdown({
  placeholder,
  options,
  value,
  onChange,
  height = 40,
  radius = 10,
  minWidth = 150,
  menuWidth = 220,
  ariaLabel,
  futureGlass = false,
}: {
  /** Shown on the trigger when nothing is selected (e.g. "All types"). */
  placeholder: string;
  options: MultiOption[];
  value: string[];
  onChange: (next: string[]) => void;
  height?: number;
  radius?: number;
  minWidth?: number;
  menuWidth?: number;
  ariaLabel?: string;
  futureGlass?: boolean;
}) {
  const selected = new Set(value);
  const n = value.length;
  // Placeholder when empty; the one label when a single pick; "N selected" otherwise.
  const labelText =
    n === 0 ? placeholder : n === 1 ? options.find((o) => o.value === value[0])?.label ?? placeholder : `${n} selected`;

  const toggle = (v: string) => onChange(selected.has(v) ? value.filter((x) => x !== v) : [...value, v]);

  const trigger = (open: boolean) => futureGlass ? (
    <Button type="button" variant="secondary" size="sm" aria-label={ariaLabel ?? placeholder}
      aria-haspopup="menu" aria-expanded={open} style={{ minWidth, justifyContent: "space-between" }}>
      {labelText} <CaretDown size={13} aria-hidden />
    </Button>
  ) : (
    <button
      type="button"
      className="ms-dd-trigger"
      aria-label={ariaLabel ?? placeholder}
      aria-expanded={open}
      data-on={n > 0 ? "" : undefined}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
        width: "100%",
        height,
        minWidth,
        padding: "0 12px",
        borderRadius: radius,
        background: "var(--agent-surface-elevated)",
        border: `1px solid ${open ? "var(--agent-coral-deep)" : "var(--agent-border-default)"}`,
        fontFamily: "inherit",
        fontSize: 13.5,
        fontWeight: n ? 600 : 400,
        color: n ? "var(--agent-text-primary)" : "var(--agent-text-muted)",
        cursor: "pointer",
        transition: "border-color 150ms",
        whiteSpace: "nowrap",
      }}
    >
      <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{labelText}</span>
      <CaretDown
        size={13}
        weight="bold"
        aria-hidden
        style={{ flexShrink: 0, color: "var(--agent-text-muted)", transition: "transform 160ms", transform: open ? "rotate(180deg)" : "none" }}
      />
    </button>
  );

  return (
    <Popover neutral={futureGlass} focusFirstOnKeyboardOpen={futureGlass} preset="menu" placement="bottom-start" width={menuWidth} trigger={trigger}>
      {() => (
        <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
          {options.map((o) => futureGlass ? (
            <Checkbox key={o.value} role="menuitemcheckbox" checked={selected.has(o.value)} label={o.label} onChange={() => toggle(o.value)} />
          ) : (
            <FilterCheckbox key={o.value} checked={selected.has(o.value)} label={o.label} onChange={() => toggle(o.value)} />
          ))}
          {n > 0 && (
            <button
              type="button"
              onClick={() => onChange([])}
              className={futureGlass ? "hw-quiet" : "agent-link agent-link-muted"}
              data-t={futureGlass ? "coral" : undefined}
              style={{ fontSize: 12, textAlign: "left", padding: "7px 9px", marginTop: 2, background: "none", border: "none", cursor: "pointer", borderTop: "1px solid var(--agent-border-subtle)" }}
            >
              Clear
            </button>
          )}
        </div>
      )}
    </Popover>
  );
}
