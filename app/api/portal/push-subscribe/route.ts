import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAgentPortalView } from "@/lib/portal/preview";

export async function POST(req: NextRequest) {
  try {
    if (await isAgentPortalView()) return NextResponse.json({ ok: false }, { status: 403 });
    const { token, subscription, check } = (await req.json()) as {
      token: string;
      check?: boolean;
      subscription: { endpoint: string; keys: { p256dh: string; auth: string } };
    };

    if (
      typeof token !== "string" ||
      !token ||
      typeof subscription?.endpoint !== "string" ||
      !subscription.endpoint.startsWith("https://") ||
      typeof subscription.keys?.p256dh !== "string" ||
      typeof subscription.keys?.auth !== "string" ||
      !subscription.keys.p256dh ||
      !subscription.keys.auth
    ) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    const contact = await prisma.contact.findUnique({
      where: { portalToken: token, portalEligible: true },
      select: {
        id: true,
        buyerRoundId: true,
        roleType: true,
        transaction: { select: { activeBuyerRoundId: true } },
      },
    });
    if (
      !contact ||
      (contact.roleType === "purchaser" &&
        contact.buyerRoundId &&
        contact.buyerRoundId !== contact.transaction.activeBuyerRoundId)
    )
      return NextResponse.json({ error: "Not found" }, { status: 404 });

    const {
      endpoint,
      keys: { p256dh, auth },
    } = subscription;
    const match = { contactId: contact.id, endpoint, p256dh, auth };
    if (check) {
      const subscribed = !!(await prisma.portalPushSubscription.findFirst({
        where: match,
        select: { id: true },
      }));
      return NextResponse.json({ subscribed });
    }
    // A registration belongs to one portal. Never reassign an existing endpoint.
    await prisma.portalPushSubscription.createMany({ data: [match], skipDuplicates: true });
    if (!(await prisma.portalPushSubscription.findFirst({ where: match, select: { id: true } }))) {
      return NextResponse.json({ error: "Different registration required" }, { status: 409 });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    if (await isAgentPortalView()) return NextResponse.json({ ok: false }, { status: 403 });
    const { token, endpoint } = await req.json();
    if (typeof token !== "string" || !token || typeof endpoint !== "string" || !endpoint)
      return NextResponse.json({ ok: false }, { status: 400 });
    await prisma.portalPushSubscription.deleteMany({
      where: { endpoint, contact: { portalToken: token, portalEligible: true } },
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
