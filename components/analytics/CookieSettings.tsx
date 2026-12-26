"use client";

import { createContext, useContext, useEffect } from "react";

export const CookieSettings = createContext<{
  open: () => void;
  register: () => () => void;
} | null>(null);

// Only retire the floating shortcut while a replacement is actually mounted.
export function useCookieDestination() {
  const settings = useContext(CookieSettings);
  useEffect(() => settings?.register(), [settings]);
  return settings?.open;
}
