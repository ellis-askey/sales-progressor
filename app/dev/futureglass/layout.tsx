// Server layout for /dev/futureglass. Reads the viewer's chosen brand accent
// (the same hex the brand/App-Colour picker saves) and exposes it as --fg-accent
// so the showroom's primaries track it — change your colour in settings and this
// page follows. No redirect (unlike resolveAgentSession), so /dev stays open;
// logged-out or on any read failure it falls back to the default brand orange.

import type { ReactNode } from "react";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getBrandColor } from "@/lib/agent/themes";

const DEFAULT_ACCENT = "#FF6B4A";

export default async function FutureGlassLayout({ children }: { children: ReactNode }) {
  let accent = DEFAULT_ACCENT;
  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as { id?: string } | undefined)?.id;
    if (userId) {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { agentPreferences: true },
      });
      accent = getBrandColor(user?.agentPreferences);
    }
  } catch {
    /* no session / read failure: keep the default brand orange */
  }
  const safe = /^#[0-9a-fA-F]{3,8}$/.test(accent) ? accent : DEFAULT_ACCENT;

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: `:root{--fg-accent:${safe}}` }} />
      {children}
    </>
  );
}
