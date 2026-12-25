"use client";
import { createContext, useContext, type ReactNode } from "react";
const Access = createContext(false);
export function FirstLookAccess({
  enabled,
  children,
}: {
  enabled: boolean;
  children: ReactNode;
}) {
  return <Access.Provider value={enabled}>{children}</Access.Provider>;
}
export function useFirstLookAccess() {
  return useContext(Access);
}
