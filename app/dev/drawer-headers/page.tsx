// /dev/drawer-headers — THROWAWAY prototype (critique #271), founder-gated so it
// can be felt on production without local. Reachable in prod, but ONLY for the
// founder emails — everyone else (including logged-out) gets a 404. /dev is
// excluded from the middleware auth gate, so we read the session here and 404
// unless it is a founder. The craft lab itself lives in Lab.tsx (client).
// Delete once the Glass header is promoted into components/ui/SheetHeader + a
// canonical minimise control, and the drawer migration begins.

import { getServerSession } from "next-auth";
import { notFound } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { isFounderEmail } from "@/lib/security/founder";
import DrawerHeadersLab from "./Lab";

export const dynamic = "force-dynamic";

export default async function DrawerHeadersPage() {
  const session = await getServerSession(authOptions);
  if (!isFounderEmail(session?.user?.email)) notFound();
  return <DrawerHeadersLab />;
}
