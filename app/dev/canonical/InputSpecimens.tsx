"use client";

import { useState } from "react";
import { Switch } from "@/app/dev/futureglass/liquid-glass/controls/Switch";
import { LabelInput } from "@/components/ui/LabelInput";
import { usePortalTheme } from "@/lib/agent/use-portal-theme";
import { StatePicker } from "./HubCardSpecimens";

export function FloatingLabelInputSpecimen() {
  const [density, setDensity] = useState("Standard");
  const [kind, setKind] = useState("Email");
  const [value, setValue] = useState("");
  return <div className="space-y-3">
    <StatePicker label="Input density" options={["Standard", "Compact"]} value={density} onChange={setDensity} />
    <StatePicker label="Floating-label input variant" options={["Email", "Password", "Filled", "Read only", "Invalid", "Loading"]} value={kind}
      onChange={next => { setKind(next); setValue(next === "Filled" || next === "Read only" || next === "Loading" ? "alex@example.invalid" : ""); }} />
    <LabelInput key={kind} field={kind === "Password" ? "Password" : "Email"} label={kind === "Password" ? "Password" : "Email address"}
      fullWidth size="app" density={density === "Compact" ? "compact" : "standard"}
      invalid={kind === "Invalid"} loading={kind === "Loading"}
      autoComplete="off" locked={kind === "Read only"}
      value={value} onChange={event => setValue(event.target.value)} />
  </div>;
}

export function AuthInputSpecimen() {
  const [kind, setKind] = useState("Email");
  const [value, setValue] = useState("");
  // The sign-in / register / invite field exactly as the auth screens render it:
  // the floating-label input at its DEFAULT size (48 / 16 / 20px corner) with the
  // coral accent focus border. WarmLoginForm et al. pass accent + fullWidth and no
  // size override, so this mirrors them — change here, change on the auth pages.
  return <div className="space-y-3">
    <StatePicker label="Auth input variant" options={["Email", "Password"]} value={kind}
      onChange={next => { setKind(next); setValue(""); }} />
    <LabelInput key={kind} field={kind === "Password" ? "Password" : "Email"} label={kind === "Password" ? "Password" : "Email address"}
      fullWidth accent="#FF6B4A"
      autoComplete="off"
      value={value} onChange={event => setValue(event.target.value)} />
  </div>;
}

export function FutureGlassSwitchSpecimen() {
  const [variant, setVariant] = useState("Labelled");
  const [checked, setChecked] = useState(false);
  const { isNight } = usePortalTheme();
  const readiness = variant !== "Labelled";
  return <div className="space-y-3">
    <StatePicker label="Switch variant" options={["Labelled", "Readiness", "Disabled off", "Disabled on"]} value={variant}
      onChange={value => { setVariant(value); setChecked(value === "Disabled on"); }} />
    <Switch checked={checked} onChange={setChecked} label={readiness ? "" : "Notifications"}
      ariaLabel={readiness ? "Ready to exchange" : undefined} size={readiness ? "sm" : "md"}
      color={readiness ? (isNight ? "#32d6a1" : "#1f8a4a") : undefined}
      theme={isNight ? "dark" : "light"} disabled={variant.startsWith("Disabled")} />
  </div>;
}
