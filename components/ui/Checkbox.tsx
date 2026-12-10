"use client";

// Canonical checkbox — an empty rounded box that fills the primary coral and
// draws the canonical AnimatedTick (white) when checked. Extracts the inline
// box-tick already used on the Checkpoints card so consent / referral toggles
// read identically across the app. Keyboard + screen-reader accessible.

import type { ReactNode } from "react";
import { AnimatedTick } from "./AnimatedTick";

export function Checkbox({
  checked,
  indeterminate = false,
  onChange,
  label,
  disabled = false,
  id,
  role = "checkbox",
}: {
  checked: boolean;
  indeterminate?: boolean;
  onChange: (next: boolean) => void;
  label?: ReactNode;
  disabled?: boolean;
  id?: string;
  role?: "checkbox" | "menuitemcheckbox";
}) {
  const selected = checked || indeterminate;
  return (
    <button
      type="button"
      role={role}
      id={id}
      className="agent-checkbox"
      aria-checked={indeterminate ? "mixed" : checked}
      disabled={disabled}
      onClick={() => onChange(indeterminate || !checked)}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 9,
        background: "none",
        border: "none",
        padding: 0,
        margin: 0,
        font: "inherit",
        textAlign: "left",
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <span
        aria-hidden
        className="agent-checkbox-mark"
        style={{
          flex: "none",
          width: 20,
          height: 20,
          borderRadius: 6,
          display: "grid",
          placeItems: "center",
          background: selected ? "var(--agent-coral-deep)" : "var(--fg-checkbox-fill, var(--agent-surface-elevated))",
          border: selected ? "none" : "1.5px solid var(--fg-checkbox-hover-border, var(--fg-checkbox-border, var(--agent-border-strong)))",
          transition: "var(--fg-checkbox-transition, background 160ms ease, border-color 160ms ease)",
        }}
      >
        {indeterminate
          ? <span style={{ width: 10, height: 2, background: "#fff", borderRadius: 2 }} />
          : checked && <AnimatedTick size={13} color="#fff" strokeWidth={3.5} />}
      </span>
      {label != null && (
        <span style={{ fontSize: 13, color: "var(--agent-text-secondary)", lineHeight: 1.3 }}>{label}</span>
      )}
    </button>
  );
}
