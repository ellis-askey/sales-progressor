"use client";

import { useState } from "react";
import { Switch } from "@/app/dev/futureglass/liquid-glass/controls/Switch";
import { LabelInput } from "@/components/ui/LabelInput";
import { usePortalTheme } from "@/lib/agent/use-portal-theme";
import { StatePicker } from "./HubCardSpecimens";

export function FloatingLabelInputSpecimen() {
  const [kind, setKind] = useState("Email");
  const [value, setValue] = useState("");
  // "Auth" is the sign-in / register / invite variant: the app field's crisp
  // dimensions (40 / 14 / 8px corner) but keeping the coral accent focus border
  // and dropping the elevated shadow. Wired via size="auth" on the auth screens.
  const isAuth = kind === "Auth";
  return <div className="space-y-3">
    <StatePicker label="Floating-label input variant" options={["Email", "Password", "Filled", "Read only", "Auth"]} value={kind}
      onChange={next => { setKind(next); setValue(next === "Filled" || next === "Read only" ? "alex@example.invalid" : ""); }} />
    <LabelInput key={kind} field={kind === "Password" ? "Password" : "Email"} label={kind === "Password" ? "Password" : "Email address"}
      fullWidth size={isAuth ? "auth" : "app"} accent={isAuth ? "#FF6B4A" : undefined}
      autoComplete="off" locked={kind === "Read only"}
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
