"use server";

import { requireSession, getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import { resolveBusinessOwner } from "@/lib/services/progression-clients";
import { renderWelcomeExample, examples, type Example } from "@/lib/email/welcome-examples";
import { resolveClientChaseContent, resolveWeeklyUpdateContent } from "@/lib/agency-email/templates";
import { selfManagedSender } from "@/lib/email/agency-sender";
import { resolveEmailTheme, type EmailThemeInput } from "@/lib/email/brand-theme";
import { resolveStudioTheme } from "@/lib/email/email-theme-studio";
import { effectiveLogoMode } from "@/lib/email/studio-render";
import { buildFrom, stripAgencyLegalSuffix } from "@/lib/email/from-name";
import { extractFirstName } from "@/lib/contacts/displayName";
import { getAgencyLogoUrl } from "@/lib/supabase-storage";
import { resolveAgentSignatureForFile } from "@/lib/email/agent-signature-for-file";
import { sendEmail, isNonDeliverableRecipient, isSuppressed } from "@/lib/email";
import { welcomeContext } from "@/lib/welcome/context";
import { isSetup } from "@/lib/welcome/model";
import { signupAddressKey } from "@/lib/welcome/signup-address";
import { Redis } from "@upstash/redis";
import { Ratelimit } from "@upstash/ratelimit";
import { z } from "zod";

const fallback = "updates@thesalesprogressor.co.uk";
async function prepare(key: Example) {
  const session = await requireSession();
  if (!examples.includes(key)) throw Error("Unknown example");
  const owner = session.user.role === "sales_progressor" && progressionBusinessesEnabled()
    ? await resolveBusinessOwner(session) : null;
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: session.user.id },
    select: { id:true, email:true, name:true, role:true, preferredSenderEmail:true, agentPreferences:true,
      agency: { select: { id:true, name:true, logoPath:true, logoTileColor:true, logoScale:true, logoAlign:true, emailTheme:true } },
      progressionBusiness: { select: { id:true, isTsp:true, name:true, emailTheme:true } } },
  });
  const business = owner && user.progressionBusiness?.id === owner.businessId && !user.progressionBusiness.isTsp ? user.progressionBusiness : null;
  const agency = user.role === "director" && session.user.role === "director" && user.agency?.id === session.user.agencyId ? user.agency : null;
  const workspace = agency?.id ?? business?.id;
  if (!workspace) throw Error("Welcome unavailable");
  const raw = (agency?.emailTheme ?? business?.emailTheme ?? null) as EmailThemeInput | null;
  const studioTheme = raw ? resolveStudioTheme(raw) : undefined;
  if (studioTheme) studioTheme.logoMode = effectiveLogoMode(raw, !!agency?.logoPath);
  const brand = stripAgencyLegalSuffix(agency?.name || business?.name || "Sales Progressor");
  const person = user.name || brand;
  const display = user.name ? extractFirstName(user.name) + " at " + brand : brand;
  const logo = { brandName: brand, theme: resolveEmailTheme(raw), studioTheme,
    logoUrl: getAgencyLogoUrl(agency?.logoPath), tileColor: agency?.logoTileColor };
  // No client agency or file-specific reply capture on a demonstration sale.
  const sender = agency ? await selfManagedSender(agency.id, user.preferredSenderEmail ?? user.email, display,
    key.startsWith("weekly") || key === "chain" ? "automated" : "personal", logo)
    : { ...logo, from: buildFrom(display, fallback), replyTo: fallback, canReply: true };
  const agencyId = agency?.id ?? null;
  const example = renderWelcomeExample(key, { brand, person, sender,
    client: key === "buyer" || key === "seller" ? await resolveClientChaseContent(agencyId, business?.id) : undefined,
    weekly: key.startsWith("weekly") ? await resolveWeeklyUpdateContent(agencyId, business?.id) : undefined,
    signature: agency && ["reply","raise","raiseBuyer","solicitor"].includes(key)
      ? await resolveAgentSignatureForFile({ serviceType:"self_managed", agentUserId:user.id, agentName:person, agency }) : null,
  });
  return { user, example, display, workspace };
}

export async function welcomePreview(key: Example) {
  return (await prepare(key)).example;
}

export async function welcomeTest(key: Example) {
  try {
    const session = await getSession();
    if (!session?.user?.id || session.user.viewAsOperatorId || session.user.demoSandboxTransactionIds?.length)
      return "Test delivery is unavailable for this account.";
    const { user, example, display, workspace } = await prepare(key);
    if (session.user.id !== user.id) return "Tests are unavailable when viewing another account.";

    // The browser supplies only the example key. A profile change alone must
    // never redirect a test, even after signing back in with the new address.
    const to = user.email?.trim().toLowerCase();
    if (!to || !z.string().email().safeParse(to).success || isNonDeliverableRecipient(to))
      return "Check your account email in Settings before sending a test.";
    if (session.user.email?.trim().toLowerCase() !== to)
      return "Your account email has changed. Sign in again before sending a test.";
    const verified = await prisma.userVerifiedEmail.findFirst({
      where: { userId: user.id, email: to, status: "verified", verifiedAt: { not: null } },
      select: { id: true },
    });
    if (!verified) {
      const ctx = await welcomeContext(session);
      if (!ctx || !isSetup(ctx.kind) || ctx.workspace !== workspace || ctx.accountEmail.trim().toLowerCase() !== to ||
          ctx.step === "complete")
        return "Tests are only available during setup or with a verified account email.";
      const binding = (user.agentPreferences as { welcomeSignupAddress?: string } | null)?.welcomeSignupAddress;
      // Existing registrations predate the binding. Use their original welcome
      // receipt, never the most recent arbitrary email in their activity.
      const original = binding
        ? binding === signupAddressKey(workspace, to)
        : (await prisma.agentEmailLog.findFirst({
            where: { userId: user.id, kind: "welcome" },
            orderBy: { sentAt: "asc" },
            select: { toEmail: true },
          }))?.toEmail.trim().toLowerCase() === to;
      if (!original) return "We couldn’t confirm this address. Verify your account email in Settings to send a test.";
    }
    if (process.env.EMAIL_SANDBOX_MODE === "true" || process.env.DEV_EMAIL_REDIRECT?.trim() || !process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN)
      return "Test delivery is unavailable here. You can still review every example.";
    const redis = Redis.fromEnv();
    const limit = new Ratelimit({redis, prefix:"welcome:tests", limiter:Ratelimit.slidingWindow(5,"1 h")});
    if (!await redis.set("welcome:cooldown:" + user.id, "1", {nx:true, ex:30})) return "Please wait 30 seconds before another test.";
    if (!(await limit.limit(user.id)).success) return "You’ve reached five tests this hour. Try again later.";
    const result = await sendEmail({
      to,
      from: buildFrom(display.replace(/[\r\n]+/g, " "), fallback),
      subject: "[Test] " + example.subject,
      html: example.html,
      text:"Test email · " + example.subject + "\nOpen the HTML version to preview this example. Links are disabled."});
    if (!result || isSuppressed(result)) throw Error("Not accepted");
    return null;
  } catch { return "We couldn’t send this test. Please try again."; }
}

export async function welcomeFixture(key: Example, business: boolean, plain: boolean) {
  if (process.env.NODE_ENV !== "development" || !examples.includes(key)) throw Error("Preview unavailable");
  const brand = plain ? "Sales Progressor" : business ? "Orchard Progression" : "Rose & Vale";
  const address = plain || business ? fallback : "alex@example.test";
  return renderWelcomeExample(key, { brand, person:"Alex Green", sender: {brandName:brand, theme:resolveEmailTheme(null), canReply:true, from:buildFrom("Alex at " + brand,address),replyTo:address} });
}
