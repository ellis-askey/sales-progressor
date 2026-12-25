import { NextRequest, NextResponse } from "next/server";
import { recordFeatureUse } from "@/lib/command/feature-usage-write";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/session";

// Records STAFF PWA adoption — the agent-app mirror of /api/portal/[token]/pwa.
// The client pings this on load when the app is running in standalone display-
// mode (added to home screen), and on the browser "appinstalled" event. iOS
// fires no install event, so a standalone open is the only signal there — hence
// the first standalone open also stamps installed. Session-scoped: it only ever
// touches the signed-in user's own row.
export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();
    const body = (await req.json().catch(() => ({}))) as { standalone?: boolean; installed?: boolean; action?: string };
    if (typeof body.action === "string" && ["shown","interested","dismissed","accepted","offered","enabled","declined"].includes(body.action)) {
      await recordFeatureUse({ feature: "agent_home_"+body.action, surface:"agent",actorType:"agent",
        actorId:session.user.id,agencyId:session.user.agencyId });
      return NextResponse.json({ok:true});
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { id: true, pwaInstalledAt: true },
    });
    if (!user) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const now = new Date();
    const data: { pwaLastOpenedAt?: Date; pwaInstalledAt?: Date } = {};
    if (body.standalone) {
      data.pwaLastOpenedAt = now;
      if (!user.pwaInstalledAt) data.pwaInstalledAt = now;
    }
    if (body.installed && !user.pwaInstalledAt) data.pwaInstalledAt = now;

    if (Object.keys(data).length > 0) {
      await prisma.user.update({ where: { id: user.id }, data });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
