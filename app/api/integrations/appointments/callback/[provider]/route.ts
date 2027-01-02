import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/session";
import { check } from "@/lib/services/appointments/access";
import { pilotOrigin, pilotUser } from "@/lib/services/appointments/pilot";
import { authorizeSettings, settingsAccess } from "@/lib/services/appointments/settings";
import {
  credentialScope,
  readCredential,
  exchangeConsent,
  providers,
  verifyConsent,
} from "@/lib/services/appointments/provider-auth";
import { seal } from "@/lib/services/appointments/records";

export async function GET(req: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const session = await requireSession();
  const host = session.user.id;
  if (
    !pilotUser(host) ||
    !settingsAccess(session)?.personal ||
    req.headers.get("host") !== new URL(pilotOrigin).host
  )
    return new Response(null, { status: 404 });
  const key = "__Host-tsp-appointment-consent";
  const destination = new URL(
    settingsAccess(session)?.business ? "/agent/settings/connections" : "/agent/account/connections",
    pilotOrigin,
  );
  let result = "error";
  try {
    const provider = providers.parse((await params).provider);
    const query = req.nextUrl.searchParams;
    const intent = verifyConsent(host, provider, query.get("state") ?? "", req.cookies.get(key)?.value ?? "");
    const code = query.get("code");
    check(code && code.length < 8192 && !query.has("error"), "denied");
    const token = await exchangeConsent(provider, code, intent.verifier);
    await prisma.$transaction(async (db) => {
      await authorizeSettings(db, session, "availability");
      const rows = await db.appointmentConnection.findMany({ where: { hostUserId: host } });
      const row = rows.find((r) => r.provider === provider);
      check((row?.version ?? 0) === intent.version, "stale");
      if (row?.credentials)
        check(readCredential(host, provider, row.credentials).owner === token.owner, "denied");
      const isCalendar = provider !== "zoom";
      const settings =
        row && row.state !== "disconnected"
          ? row.settings!
          : {
              calendar: isCalendar,
              video: intent.video || !isCalendar,
              read: isCalendar ? ["primary"] : [],
              automatic:
                (intent.video || !isCalendar) &&
                !rows.some((r) => (r.settings as { automatic: boolean }).automatic),
              destination:
                isCalendar && !rows.some((r) => (r.settings as { destination: boolean }).destination),
              busy: [],
              limit: 120,
              response: "ready",
            };
      const data = {
        state: "ready",
        credentials: seal(credentialScope(host, provider), JSON.stringify(token)),
        settings,
      };
      if (row)
        await db.appointmentConnection.update({
          where: { id: row.id, version: intent.version },
          data: { ...data, version: { increment: 1 } },
        });
      else await db.appointmentConnection.create({ data: { ...data, hostUserId: host, provider } });
    });
    result = provider;
  } catch {
    /* Never include OAuth codes or provider responses in the redirect. */
  }
  destination.searchParams.set("appointmentAccount", result);
  const response = NextResponse.redirect(destination, 303);
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("Cache-Control", "no-store");
  response.cookies.set(key, "", { path: "/", maxAge: 0, secure: true, httpOnly: true, sameSite: "lax" });
  return response;
}
