// /dev/drawer-headers — THROWAWAY prototype (Law 22).
// Purpose: explore new header + minimise treatments for the app's drawers/modals
// (critique #271) so Ellis can react to rendered options in light + dark.
// Delete once a header direction is chosen and promoted into components/ui/SheetHeader.
// Self-contained page (own CSS + aurora backdrops), no agent-style imports needed.
import type { ReactNode } from "react";
export default function DrawerHeadersLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
