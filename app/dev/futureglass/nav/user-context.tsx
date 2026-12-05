"use client";

// Provides the real signed-in user's identity (read server-side in layout.tsx)
// to the client prototype, so the profile control shows realistic TSP account
// info instead of a placeholder.

import { createContext, useContext, type ReactNode } from "react";

export type FgUser = { name: string; email: string; role: string; image: string };

const FALLBACK: FgUser = { name: "Your account", email: "", role: "Director", image: "" };

const Ctx = createContext<FgUser>(FALLBACK);

export function FgUserProvider({ user, children }: { user: FgUser; children: ReactNode }) {
  return <Ctx.Provider value={user}>{children}</Ctx.Provider>;
}

export function useFgUser(): FgUser {
  return useContext(Ctx);
}
