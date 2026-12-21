"use client";

// Founder flag for the agent app, provided once by AgentShell (which already
// holds the session). Lets client components deep in the tree — the header
// "New note" / "New email" buttons — self-hide for the founder, who gets the
// app-wide quick-action dock instead. Non-founders get the default (false) and
// are completely unaffected.

import { createContext, useContext, type ReactNode } from "react";

const FounderContext = createContext(false);

export function FounderProvider({ value, children }: { value: boolean; children: ReactNode }) {
  return <FounderContext.Provider value={value}>{children}</FounderContext.Provider>;
}

export function useIsFounder(): boolean {
  return useContext(FounderContext);
}

// App-wide quick-action dock signal — SEPARATE from the founder gate (2026-12-21).
// When true, the floating dock is the single entry point, so the top-right
// "New note" / "New email" header buttons self-hide. This was released to ALL users
// (founder sign-off 2026-11-13) and must stay universal; it does NOT gate any
// founder-only / developer tooling (Design Lab, file previews), which keep using
// FounderProvider/useIsFounder (true solely for the founder).
const AppDockContext = createContext(false);

export function AppDockProvider({ value, children }: { value: boolean; children: ReactNode }) {
  return <AppDockContext.Provider value={value}>{children}</AppDockContext.Provider>;
}

export function useAppDock(): boolean {
  return useContext(AppDockContext);
}
