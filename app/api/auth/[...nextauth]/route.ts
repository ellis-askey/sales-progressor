import NextAuth from "next-auth";
import type { NextRequest } from "next/server";
import { authOptions } from "@/lib/auth";

// Apple returns a cross-site form POST. Only the two temporary Apple checks
// need SameSite=None. Session, CSRF and other providers keep their defaults.
function appleCheck(name: string) {
  return {
    name: "__Host-tsp.apple." + name,
    options: { httpOnly: true, sameSite: "none" as const, secure: true, path: "/", maxAge: 900 },
  };
}
const standard = NextAuth(authOptions);
const apple = NextAuth({
  ...authOptions,
  cookies: { ...authOptions.cookies, state: appleCheck("state"), nonce: appleCheck("nonce") },
});
async function handler(req: NextRequest, ctx: { params: Promise<{ nextauth: string[] }> }) {
  const [, method] = (await ctx.params).nextauth;
  return (method === "apple" ? apple : standard)(req, ctx);
}
export { handler as GET, handler as POST };
