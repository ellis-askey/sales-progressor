"use server";

import { buildWorkEmailCheck } from "@/lib/emails/work-email-check";
import { randomInt, createHash } from "node:crypto";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { workEmailFieldErrors } from "@/lib/auth/work-email-errors";
import { isRelay } from "@/lib/auth/apple";
import { prisma } from "@/lib/prisma";
import { checkAuthLimit } from "@/lib/ratelimit";
import { sendAgentEmail } from "@/lib/email/agent-log";
import { isSuppressed } from "@/lib/email";
import { z } from "zod";

export async function verifyWorkEmail(address: string, code?: string) {
  const session = await getServerSession(authOptions);
  if (!session?.user.id || !session.user.needsSignupCompletion) return "Sign in again to continue.";
  const id = session.user.id;
  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      accounts: { where: { provider: "apple" }, select: { id: true } },
      email: true,
      role: true,
      agencyId: true,
      progressionBusinessId: true,
      deactivatedAt: true,
    },
  });
  if (
    !user?.accounts.length ||
    user.role !== "viewer" ||
    user.agencyId ||
    user.progressionBusinessId ||
    user.deactivatedAt ||
    !isRelay(user.email)
  )
    return "Sign in again to continue.";
  const parsed = z.string().trim().toLowerCase().email().max(254).safeParse(address);
  if (!parsed.success || isRelay(parsed.data)) return workEmailFieldErrors.address;
  const email = parsed.data;
  const identifier = "apple-work:" + id;
  const limit = await checkAuthLimit(identifier + (code === undefined ? ":send" : ":verify"));
  if (!limit.success) return "Too many attempts. Please wait before trying again.";
  const digest = (value: string) =>
    createHash("sha256")
      .update(JSON.stringify([identifier, email, value]))
      .digest("hex");
  if (code === undefined) {
    if (!(await checkAuthLimit("work-recipient:" + email)).success)
      return "Please wait before requesting another code.";
    const value = String(randomInt(100000, 1000000));
    const token = digest(value) + ":5";
    await prisma.$transaction([
      prisma.verificationToken.deleteMany({ where: { identifier } }),
      prisma.verificationToken.create({
        data: { identifier, token, expires: new Date(Date.now() + 600000) },
      }),
    ]);
    const sent = await sendAgentEmail({
      userId: id,
      agencyId: null,
      kind: "work_email_check",
      to: email,
      ...buildWorkEmailCheck(value),
    });
    if (sent && isSuppressed(sent)) return "We couldn’t send a code. Please try again later.";
    return null;
  }
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) return workEmailFieldErrors.length;
  return prisma.$transaction(async (tx) => {
    // Bound guesses even on installations without the shared rate limiter.
    const active = await tx.verificationToken.findFirst({
      where: { identifier, expires: { gt: new Date() } },
      orderBy: { expires: "desc" },
    });
    if (!active) return workEmailFieldErrors.code;
    const [hash, remaining] = active.token.split(":");
    const where = { identifier, token: active.token };
    if (hash !== digest(code)) {
      if (Number(remaining) > 1)
        await tx.verificationToken.updateMany({
          where,
          data: { token: hash + ":" + (Number(remaining) - 1) },
        });
      else await tx.verificationToken.deleteMany({ where });
      return workEmailFieldErrors.code;
    }
    const consumed = await tx.verificationToken.deleteMany({ where });
    if (!consumed.count) return workEmailFieldErrors.code;
    if (await tx.user.findUnique({ where: { email }, select: { id: true } }))
      return "That email already has an account. Sign out and use your original sign-in method.";
    // Apple remains linked by its stable account ID. Never merge users by a submitted address.
    const updated = await tx.user.updateMany({
      where: {
        id,
        email: user.email,
        role: "viewer",
        agencyId: null,
        progressionBusinessId: null,
        deactivatedAt: null,
      },
      data: { email, emailVerified: new Date() },
    });
    return updated.count ? null : "Sign in again to continue.";
  });
}
