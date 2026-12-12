"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { applyAgreedTokens, type Theme } from "@/app/dev/components/align/standards";

function subscribeTheme(notify: () => void) {
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-night"] });
  return () => observer.disconnect();
}

function currentTheme(): Theme {
  const { theme, night } = document.documentElement.dataset;
  return theme === "dark" || night === "true" ? "dark" : "sunset";
}

export function HubTriageTheme({ children }: { children: ReactNode }) {
  const theme = useSyncExternalStore<Theme>(subscribeTheme, currentTheme, () => "sunset");
  return <div data-appearance="futureglass" className="hw-triage-stack" style={applyAgreedTokens(theme)}>{children}</div>;
}
