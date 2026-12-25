import { Recovery } from "@/components/auth/Recovery";
import { prisma } from "@/lib/prisma";
export const metadata = { title: "Choose a new password", referrer: "no-referrer" as const };
export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; token?: string }>;
}) {
  const params = await searchParams;
  const email = typeof params.email === "string" ? params.email.trim().toLowerCase() : "";
  const token = typeof params.token === "string" ? params.token : "";
  const record =
    email.includes("@") && /^[a-f0-9]{64}$/.test(token)
      ? await prisma.verificationToken.findUnique({
          where: { identifier_token: { identifier: email, token } },
          select: { expires: true },
        })
      : null;
  return <Recovery key={token} reset={{ email, token, invalid: !record || record.expires <= new Date() }} />;
}
