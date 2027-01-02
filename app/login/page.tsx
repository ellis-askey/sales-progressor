import type { Metadata } from "next";
import { getSession } from "@/lib/session";
import { redirect } from "next/navigation";
import { WarmLoginForm } from "@/components/login/WarmLoginForm";
import { appleEnabled } from "@/lib/auth/apple";
import { reviewDestination } from "@/lib/mcp/oauth/review-destination";

export const metadata: Metadata = {
  title: "Sign in",
  description:
    "Sign in to Sales Progressor to manage your residential property sales.",
  robots: { index: true, follow: true },
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ callbackUrl?: string | string[] }> }) {
  const review = reviewDestination((await searchParams).callbackUrl);
  const session = await getSession();
  if (session?.user?.id) {
    if (session.user.needsSignupCompletion) redirect("/signup/complete");
    if (session.user.role === "superadmin") redirect("/command/overview");
    redirect(review ?? "/agent/hub");
  }

  // Re-enter this server route so signup and role redirects run first for both methods.
  const resume = review ? `/login?callbackUrl=${encodeURIComponent(review)}` as const : undefined;
  return <WarmLoginForm apple={appleEnabled} resume={resume} />;
}
