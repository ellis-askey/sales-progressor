"use client";

// PostcodeInput — the canonical UK postcode field. A thin, correctly-configured
// wrapper over the canonical LabelInput (same outline, shadow, lifted-label
// interaction) that fixes the postcode-specific input semantics in ONE place so no
// call site re-derives them:
//   • type="text" (LabelInput defaults to "email", which wrongly triggers the
//     browser's @-required validation on a postcode);
//   • autoComplete="postal-code" + inputMode="text" so the platform offers the
//     right value and keyboard;
//   • upper-cases as you type and caps the length, so the value is always a clean
//     postcode shape (final whitespace normalisation happens on save via
//     normalisePostcode);
//   • UK validity is surfaced via `isValid` for the caller's save/disabled logic.
//
// Validation + persistence stay the caller's (Enter-to-save, server re-validate);
// this owns only the field's configuration + presentation.

import { LabelInput } from "@/components/ui/LabelInput";
import { isLikelyPostcode } from "@/lib/weather/postcode";

export function isValidPostcode(v: string): boolean {
  return isLikelyPostcode(v.trim());
}

export function PostcodeInput({
  value,
  onValueChange,
  label = "Postcode",
  fullWidth = true,
  autoFocus = false,
  minBoxWidth,
}: {
  value: string;
  onValueChange: (next: string) => void;
  label?: string;
  fullWidth?: boolean;
  autoFocus?: boolean;
  minBoxWidth?: number;
}) {
  return (
    <LabelInput
      field="Postcode"
      size="app" density="compact"
      label={label}
      type="text"
      autoComplete="postal-code"
      autoCapitalize="characters"
      inputMode="text"
      maxLength={8}
      fullWidth={fullWidth}
      minBoxWidth={minBoxWidth}
      autoFocus={autoFocus}
      value={value}
      onChange={(e) => onValueChange(e.target.value.toUpperCase())}
    />
  );
}
