import type { Metadata } from "next";
import { getSession } from "@/lib/session";
import { redirect } from "next/navigation";
import { WarmLoginForm } from "@/components/login/WarmLoginForm";
import { appleEnabled } from "@/lib/auth/apple";

export const metadata: Metadata = {
  title: "Sign in",
  description:
    "Sign in to Sales Progressor to manage your residential property sales.",
  robots: { index: true, follow: true },
};

export default async function LoginPage() {
  const session = await getSession();
  if (session?.user) {
    if (session.user.needsSignupCompletion) redirect("/signup/complete");
    if (session.user.role === "superadmin") redirect("/command/overview");
    redirect("/agent/hub");
  }

  return <WarmLoginForm apple={appleEnabled}/>;
}
