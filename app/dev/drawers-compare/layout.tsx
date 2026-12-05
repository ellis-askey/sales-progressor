// Founder-gated. The drawers-compare migration review workspace is reachable on
// deployed envs for founder emails only (everyone else, incl. logged-out, 404s);
// /dev is outside the middleware auth gate so we check the session here. The
// nested frame/ route inherits this gate (its iframes share the session cookie).
import { getServerSession } from "next-auth";
import { notFound } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { isFounderEmail } from "@/lib/security/founder";
import type { ReactNode } from "react";

export const dynamic = "force-dynamic";

export default async function DrawersCompareLayout({ children }: { children: ReactNode }) {
  const session = await getServerSession(authOptions);
  if (!isFounderEmail(session?.user?.email)) notFound();
  return <>{children}</>;
}
