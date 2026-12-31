"use server";
import { cookies, headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { clientAction, type ClientResult } from "@/lib/services/appointments/client";
import { connectedFlow } from "@/lib/services/appointments/test-boundary";
import { grantDigest } from "@/lib/services/appointments/records";
import { pilot, pilotOrigin } from "@/lib/services/appointments/pilot";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { drain, runPilotJobs } from "@/lib/services/appointments/jobs";

let limiter: Ratelimit | undefined;
const attempts = new Map<string, { until: number; count: number }>();
// In-process only for the isolated rehearsal, never call the hosted rate limiter.
function limited(key: string) {
  const now = Date.now();
  for (const [id, row] of attempts) if (row.until < now) attempts.delete(id);
  if (attempts.size >= 1000) return true;
  const row = attempts.get(key) ?? { until: now + 60000, count: 0 };
  attempts.set(key, row);
  return ++row.count > 60;
}
export async function manageBooking(
  input: unknown,
  fragment?: string,
  portal?: string,
): Promise<Omit<ClientResult, "management" | "syncId">> {
  if (!connectedFlow()) return { issue: "invalid" };
  const jar = await cookies();
  const name = pilot() ? "__Secure-tsp-booking" : "tsp-booking";
  const again = !!input && typeof input === "object" && "action" in input && input.action === "again";
  const token = again ? jar.get(name + "-again")?.value : (portal ?? fragment ?? jar.get(name)?.value);
  if (
    !token ||
    typeof token !== "string" ||
    token.length > 1024 ||
    (!again &&
      !portal &&
      !/^[a-zA-Z0-9_-]{43}$/.test(token) &&
      (!!fragment || !token.startsWith("pending."))) ||
    (!pilot() && limited(grantDigest(token)))
  )
    return { issue: "invalid" };
  const h = await headers();
  if (pilot()) {
    if (h.get("origin") !== pilotOrigin || h.get("host") !== new URL(pilotOrigin).host)
      return { issue: "invalid" };
    try {
      limiter ??= new Ratelimit({
        redis: Redis.fromEnv(),
        prefix: "tsp:booking:pilot",
        limiter: Ratelimit.slidingWindow(45, "1 m"),
        timeout: 0,
      });
      const ip = h.get("x-vercel-forwarded-for") ?? h.get("x-real-ip") ?? "unknown";
      for (const scope of ["address:" + ip, "token:" + token]) {
        if (!(await limiter.limit(grantDigest(scope))).success) return { issue: "invalid" };
      }
    } catch {
      return { issue: "offline" };
    }
  } else if (
    !/^((localhost|127\.0\.0\.1|\[::1\])(:\d+)?)$/.test(h.get("host") ?? "") ||
    limited(grantDigest("browser:" + (h.get("host") ?? "")))
  )
    return { issue: "invalid" };
  try {
    let { management, syncId, ...result } = await clientAction(
      prisma,
      { kind: portal ? "portal" : "link", token },
      input,
    );
    if (pilot() && syncId) {
      await runPilotJobs(prisma, syncId).catch(() => undefined);
      const credential = portal || management;
      if (credential)
        try {
          const fresh = await clientAction(
            prisma,
            { kind: portal ? "portal" : "link", token: credential },
            { action: "read" },
          );
          if (fresh.view) {
            result = { view: fresh.view };
            management = fresh.management;
          }
        } catch {
          /* The browser keeps its short-lived pending receipt. */
        }
    }
    if (result.issue === "cancelled" && management)
      jar.set(name + "-again", management, {
        httpOnly: true,
        sameSite: "strict",
        secure: h.get("origin")?.startsWith("https:"),
        path: "/portal",
        maxAge: 900,
      });
    else if (!portal && (management || (fragment && (result.view || result.issue === "expired"))))
      jar.set(name, management ?? token, {
        httpOnly: true,
        sameSite: "strict",
        secure: h.get("origin")?.startsWith("https:"),
        path: "/portal/appointments",
        maxAge: 1800,
      });
    if (input && typeof input === "object" && "action" in input && input.action !== "read") {
      if (!portal && result.issue === "cancelled")
        jar.set(name, "", { path: "/portal/appointments", maxAge: 0 });
      revalidatePath("/agent/hub");
      revalidatePath("/agent/transactions/[id]", "page");
      if (!syncId) await (pilot() ? runPilotJobs(prisma) : drain(prisma)).catch(() => undefined);
    }
    return result;
  } catch (e) {
    const reason = e instanceof Error ? e.message : "";
    if (reason === "busy" || reason === "limit" || reason === "stale") return { issue: "busy" };
    return { issue: reason === "review" ? "pending" : "invalid" };
  }
}
