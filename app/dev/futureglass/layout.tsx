// Server layout for /dev/futureglass. Three jobs, all read-only:
//  1. Expose the viewer's brand accent as --fg-accent (so the showroom primaries
//     track their saved App-Colour). No redirect, so /dev stays open.
//  2. Pass the real signed-in identity to the nav prototype's profile control.
//  3. Own the Inter next/font loader (--font-inter) HERE, in the server graph.
//     The typography lab is a client component, and a next/font/google loader
//     evaluated inside a client module breaks the Turbopack production build
//     ("Can't resolve @vercel/turbopack-next/internal/font/google/font"). Loading
//     it in this server layout and cascading the variable keeps the build clean.
// Falls back gracefully (default orange, placeholder account) when logged out.

import type { ReactNode } from "react";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getBrandColor } from "@/lib/agent/themes";
import { FgUserProvider, type FgUser } from "./nav/user-context";
import { inter } from "./typography/fonts";

const DEFAULT_ACCENT = "#FF6B4A";

const ROLE_LABEL: Record<string, string> = {
  superadmin: "Super Admin",
  admin: "Admin",
  sales_progressor: "Sales Progressor",
  director: "Director",
  negotiator: "Negotiator",
  viewer: "Viewer",
};

export default async function FutureGlassLayout({ children }: { children: ReactNode }) {
  let accent = DEFAULT_ACCENT;
  let fgUser: FgUser = { name: "Your account", email: "", role: "Director", image: "" };

  try {
    const session = await getServerSession(authOptions);
    const su = session?.user as { id?: string; name?: string; email?: string; image?: string; role?: string } | undefined;
    if (su?.id) {
      const user = await prisma.user.findUnique({
        where: { id: su.id },
        select: { agentPreferences: true, name: true, image: true, email: true },
      });
      accent = getBrandColor(user?.agentPreferences);
      fgUser = {
        name: user?.name ?? su.name ?? "Your account",
        email: user?.email ?? su.email ?? "",
        role: ROLE_LABEL[su.role ?? ""] ?? "Director",
        image: user?.image ?? su.image ?? "",
      };
    }
  } catch {
    /* no session / read failure: keep defaults */
  }
  const safe = /^#[0-9a-fA-F]{3,8}$/.test(accent) ? accent : DEFAULT_ACCENT;

  // `display: contents` so the Inter variable cascades without the wrapper
  // generating a box (zero layout impact on the showroom).
  return (
    <div className={inter.variable} style={{ display: "contents" }}>
      <style dangerouslySetInnerHTML={{ __html: `:root{--fg-accent:${safe}}` }} />
      <FgUserProvider user={fgUser}>{children}</FgUserProvider>
    </div>
  );
}
