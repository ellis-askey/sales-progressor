"use client";

import { normaliseHex } from "@/lib/agent/brand-theme";
import type { CSSProperties } from "react";

/** Controlled swatch. The owner decides whether this edits a draft or an account preference. */
export function BrandColourInput({ value, onChange, label, style }: {
  value: string;
  onChange: (colour: string) => void;
  label: string;
  style?: CSSProperties;
}) {
  return <input aria-label={label} type="color" style={style}
    value={normaliseHex(value) ?? "#ffffff"}
    onChange={event => onChange(event.currentTarget.value)} />;
}
