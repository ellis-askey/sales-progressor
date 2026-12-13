import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { hasSuperAdminPowers } from "@/lib/agent-session";
import {
  isSupportPushConfigured,
  registerSupportPushSubscription,
  removeSupportPushSubscription,
} from "@/lib/services/support/push";

export const dynamic = "force-dynamic";

// Support messenger (Business OS Batch 5, M2) — admin device push
// registration. Superadmin only, same gate as every /api/command route:
// the subscription is registered for the SESSION user, never a client-
// supplied id. GET exposes the VAPID PUBLIC key only — the private key
// never leaves the server.

async function requireSuperadminSession() {
  const session = await getServerSession(authOptions);
  if (!session?.user || !hasSuperAdminPowers(session)) return null;
  return session;
}

export async function GET() {
  const session = await requireSuperadminSession();
  if (!session) return NextResponse.json({ error: "Unauthorised" }, { status: 403 });
  const configured = await isSupportPushConfigured();
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? process.env.VAPID_PUBLIC_KEY ?? null;
  return NextResponse.json({ configured, publicKey });
}

export async function POST(req: NextRequest) {
  const session = await requireSuperadminSession();
  if (!session) return NextResponse.json({ error: "Unauthorised" }, { status: 403 });

  let body: {
    endpoint?: unknown;
    keys?: { p256dh?: unknown; auth?: unknown };
    userAgent?: unknown;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const endpoint = typeof body.endpoint === "string" ? body.endpoint : "";
  const p256dh = typeof body.keys?.p256dh === "string" ? body.keys.p256dh : "";
  const auth = typeof body.keys?.auth === "string" ? body.keys.auth : "";
  const userAgent = typeof body.userAgent === "string" ? body.userAgent.slice(0, 500) : null;
  if (!endpoint || !p256dh || !auth) {
    return NextResponse.json({ error: "endpoint and keys.p256dh/keys.auth are required" }, { status: 400 });
  }

  await registerSupportPushSubscription(session.user.id, { endpoint, p256dh, auth, userAgent });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const session = await requireSuperadminSession();
  if (!session) return NextResponse.json({ error: "Unauthorised" }, { status: 403 });

  let body: { endpoint?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const endpoint = typeof body.endpoint === "string" ? body.endpoint : "";
  if (!endpoint) return NextResponse.json({ error: "endpoint is required" }, { status: 400 });

  await removeSupportPushSubscription(endpoint);
  return NextResponse.json({ ok: true });
}
