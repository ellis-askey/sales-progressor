import NextAuth, { type NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import AppleProvider from "next-auth/providers/apple";
import { appleEnabled } from "./auth/apple";
import { cookies } from "next/headers";
import GoogleProvider from "next-auth/providers/google";
import AzureADProvider from "next-auth/providers/azure-ad";
import { PrismaAdapter } from "@next-auth/prisma-adapter";
import { compare } from "bcryptjs";
import { verifyTotp, consumeBackupCode } from "@/lib/security/totp";
import { decryptIfEncrypted } from "@/lib/security/token-crypto";
import { prisma } from "@/lib/prisma";
import { checkAuthLimit } from "@/lib/ratelimit";
import type { UserRole } from "@prisma/client";
import { trackServerEvent } from "@/lib/analytics/posthog-server";
import { ANALYTICS_EVENTS } from "@/lib/analytics/events";
import { recordEvent } from "@/lib/command/events/write";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      name: string;
      email: string;
      role: UserRole;
      agencyId: string;
      firmName: string | null;
      needsSignupCompletion: boolean;
      // Progression-business membership (null for everyone except external
      // progression-business members). Drives the "business" access scope in
      // lib/security/access-scope.ts. TSP internal staff stay null.
      progressionBusinessId: string | null;
      // The member's role within their progression business, and whether a
      // non-owner member may see the whole business book vs only their own
      // assigned files. Together they decide see-all vs see-own in the access
      // scope. Null / false for everyone who isn't a progression-business member.
      progressionBusinessRole: "owner" | "progressor" | null;
      canViewAllFiles: boolean;
      // Founder "view as": when set, this session's user fields have been swapped
      // to a target agent by requireSession (the real user is a superadmin with a
      // valid view-as cookie). Holds the REAL operator's id. The session is hard
      // read-only while this is set (middleware blocks all mutations). See
      // lib/security/view-as.ts. Undefined/null in every normal session.
      viewAsOperatorId?: string | null;
      // Agent-demo sandbox (public, no-login visitor). When set, this session is a
      // demo guest hard-scoped to EXACTLY these transaction ids (the sandbox's
      // files) by lib/security/access-scope.ts — it can see or touch nothing else.
      // Undefined/null in every normal session. See docs/active/agent-demo/SPEC.md.
      demoSandboxTransactionIds?: string[] | null;
      // The star file of the sandbox — where the demo opens and where middleware
      // sends a demo visitor who navigates off the file (v1 is file-only).
      demoStarTransactionId?: string | null;
    };
  }
  interface User {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    agencyId: string;
    firmName: string | null;
    sessionVersion?: number;
    progressionBusinessId?: string | null;
    progressionBusinessRole?: "owner" | "progressor" | null;
    canViewAllFiles?: boolean;
    demoSandboxTransactionIds?: string[] | null;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    role: UserRole;
    agencyId: string;
    firmName: string | null;
    needsSignupCompletion: boolean;
    sessionVersion?: number;
    progressionBusinessId?: string | null;
    progressionBusinessRole?: "owner" | "progressor" | null;
    canViewAllFiles?: boolean;
    // Agent-demo sandbox file ids (see Session.user). Carried on the JWT so the
    // demo guest session survives navigation. Absent on every normal session.
    demoSandboxTransactionIds?: string[] | null;
    demoStarTransactionId?: string | null;
    // Which business's demo this is — for business-scoped resume + "start over".
    // Only on the JWT (not surfaced to the Session); never on a normal session.
    demoBusinessId?: string | null;
  }
}

export const authOptions: NextAuthOptions = {
  // PrismaAdapter writes OAuth account links to the Account table.
  // With JWT session strategy it does NOT write sessions — sessions stay stateless.
  adapter: PrismaAdapter(prisma),
  session: { strategy: "jwt" },

  providers: [
    CredentialsProvider({
      name: "Email",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        totp: { label: "Authenticator code", type: "text" },
      },
      async authorize(credentials, req) {
        const headers = req?.headers as Record<string, string | string[]> | undefined;
        const forwarded = headers?.["x-forwarded-for"];
        const ip = (Array.isArray(forwarded) ? forwarded[0] : forwarded)
          ?? (headers?.["x-real-ip"] as string | undefined)
          ?? "unknown";

        // Rate limit before credential check — prevents credential stuffing
        const rateLimit = await checkAuthLimit(ip).catch(() => ({ success: true, reset: 0, remaining: 5 }));
        if (!rateLimit.success) {
          console.log(`[AUDIT] login_rate_limited ip=${ip}`);
          return null;
        }

        if (!credentials?.email || !credentials?.password) return null;

        const user = await prisma.user.findUnique({
          where: { email: credentials.email.toLowerCase().trim() },
        });

        if (!user || !user.password) {
          console.log(`[AUDIT] login_failed email=${credentials.email.toLowerCase().trim()} ip=${ip} reason=unknown_user`);
          return null;
        }

        // Removed team members keep their row (history attribution) but lose
        // access: sign-in is refused until a director reinstates them.
        if (user.deactivatedAt) {
          console.log(`[AUDIT] login_failed userId=${user.id} ip=${ip} reason=deactivated`);
          return null;
        }

        const valid = await compare(credentials.password, user.password);
        if (!valid) {
          console.log(`[AUDIT] login_failed userId=${user.id} ip=${ip} reason=wrong_password`);
          return null;
        }

        // Two-factor: once activated, require a valid TOTP code or a one-time
        // backup code. Enforced here so it can't be bypassed by signing in
        // without the code; the login form asks for it (via loginPrecheck)
        // only when the account has 2FA on.
        if (user.totpActivatedAt && user.totpSecret) {
          const code = (credentials.totp ?? "").trim();
          let twoFaOk = code ? verifyTotp(decryptIfEncrypted(user.totpSecret), code) : false;
          if (!twoFaOk && code && user.totpBackupCodes.length > 0) {
            const remaining = await consumeBackupCode(code, user.totpBackupCodes);
            if (remaining) {
              twoFaOk = true;
              await prisma.user.update({ where: { id: user.id }, data: { totpBackupCodes: remaining } });
            }
          }
          if (!twoFaOk) {
            console.log(`[AUDIT] login_failed userId=${user.id} ip=${ip} reason=bad_2fa`);
            return null;
          }
        }

        console.log(`[AUDIT] login_success userId=${user.id} agencyId=${user.agencyId} ip=${ip}`);
        void trackServerEvent(user.id, ANALYTICS_EVENTS.USER_SIGNED_IN, {
          provider: "credentials",
          agencyId: user.agencyId ?? undefined,
        });
        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          agencyId: user.agencyId ?? "",
          firmName: user.firmName ?? null,
          sessionVersion: user.sessionVersion,
          progressionBusinessId: user.progressionBusinessId ?? null,
          progressionBusinessRole: user.progressionBusinessRole ?? null,
          canViewAllFiles: user.canViewAllFiles ?? false,
        };
      },
    }),

    ...(appleEnabled ? [AppleProvider({
      clientId: process.env.APPLE_CLIENT_ID!,
      clientSecret: process.env.APPLE_CLIENT_SECRET!,
      checks: ["state", "nonce"],
      profile(profile) {
        if (!profile.email || ![true,"true"].includes(profile.email_verified)) throw new Error("Apple did not verify an email");
        return {id:profile.sub, name:typeof profile.name==="string"?profile.name:"",email:profile.email.toLowerCase(),image:null} as import("next-auth").User;
      },
    })] : []),
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      // A matching email alone must not connect a new provider to an existing account.
    }),

    AzureADProvider({
      clientId: process.env.AZURE_AD_CLIENT_ID!,
      clientSecret: process.env.AZURE_AD_CLIENT_SECRET!,
      tenantId: process.env.AZURE_AD_TENANT_ID,
      // Existing Microsoft users are identified by their linked provider ID.
    }),
  ],

  events: {
    async signIn({account}) {
      // No identity information. Only mark a method after NextAuth accepted it.
      if(!account) return;
      try {
        (await cookies()).set("tsp-last-method",account.provider,{path:"/",sameSite:"lax",maxAge:60*60*24*90,secure:process.env.NEXTAUTH_URL?.startsWith("https://")});
      } catch { /* A device preference must never interrupt sign-in. */ }
    },
  },
  callbacks: {
    async signIn({ user, account }) {
      // Stamp last sign-in for both credentials + OAuth. Fire-and-forget: a write
      // failure here must never block the login.
      if (user?.id) {
        void prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } }).catch(() => {});
      }

      // Credentials: always allow — authorize() already validated email+password.
      if (account?.provider === "credentials") {
        return true;
      }

      // OAuth: always allow the sign-in to complete. We do NOT gate incomplete
      // users here because returning false from signIn would show NextAuth's
      // generic error page with no clear path forward. Instead we set
      // needsSignupCompletion: true in the jwt callback, and requireSession()
      // redirects those users to /signup/complete — a branded page they can
      // actually act on. This is intentional; don't add role/agencyId checks here.
      return true;
    },

    async jwt({ token, user, account }) {
      if (user) {
        token.id = user.id;

        if (account?.provider === "credentials") {
          // Credentials: authorize() already fetched role/agencyId/firmName.
          token.role = (user as { role: UserRole }).role;
          token.agencyId = (user as { agencyId: string | null }).agencyId ?? "";
          token.firmName = (user as { firmName: string | null }).firmName;
          token.needsSignupCompletion = false;
          token.sessionVersion = (user as { sessionVersion?: number }).sessionVersion ?? 0;
          token.progressionBusinessId =
            (user as { progressionBusinessId?: string | null }).progressionBusinessId ?? null;
          token.progressionBusinessRole =
            (user as { progressionBusinessRole?: "owner" | "progressor" | null }).progressionBusinessRole ?? null;
          token.canViewAllFiles =
            (user as { canViewAllFiles?: boolean }).canViewAllFiles ?? false;
        } else if (account) {
          // OAuth: fetch role/agencyId/firmName from DB.
          const dbUser = await prisma.user.findUnique({
            where: { id: user.id },
            select: { role: true, agencyId: true, firmName: true, sessionVersion: true, deactivatedAt: true, progressionBusinessId: true, progressionBusinessRole: true, canViewAllFiles: true },
          });
          // Removed team members can't come back in through OAuth either.
          if (dbUser?.deactivatedAt) token.id = "";
          token.role = dbUser?.role ?? "viewer";
          token.agencyId = dbUser?.agencyId ?? "";
          token.firmName = dbUser?.firmName ?? null;
          // viewer + no agencyId = net-new OAuth user who hasn't completed signup
          token.needsSignupCompletion = !dbUser?.agencyId && !dbUser?.progressionBusinessId && dbUser?.role === "viewer";
          token.sessionVersion = dbUser?.sessionVersion ?? 0;
          token.progressionBusinessId = dbUser?.progressionBusinessId ?? null;
          token.progressionBusinessRole = dbUser?.progressionBusinessRole ?? null;
          token.canViewAllFiles = dbUser?.canViewAllFiles ?? false;
        }

        // Command Centre event log — fires only on initial sign-in (when
        // `user` is present), not on subsequent JWT refreshes.
        await recordEvent({
          type: "user_logged_in",
          userId: user.id,
          agencyId: token.agencyId || undefined,
          isInternalUser:
            token.role === "admin" ||
            token.role === "superadmin" ||
            token.role === "sales_progressor",
          metadata: { provider: account?.provider ?? "credentials" },
        });
      }

      // On every request: if signup is still incomplete, re-check the DB.
      // This picks up the completion (agencyId now set) without requiring a
      // new sign-in. The updated token is written back into the JWT cookie,
      // so middleware sees the correct role on the next request.
      if (token.needsSignupCompletion && token.id) {
        const dbUser = await prisma.user.findUnique({
          where: { id: token.id },
          select: { role: true, agencyId: true, firmName: true, email:true, name:true, progressionBusinessId:true, progressionBusinessRole:true, canViewAllFiles:true },
        });
        if(dbUser){token.email=dbUser.email;token.name=dbUser.name}
        if (dbUser && (dbUser.agencyId || dbUser.progressionBusinessId)) {
          token.progressionBusinessId=dbUser.progressionBusinessId;
          token.progressionBusinessRole=dbUser.progressionBusinessRole;
          token.canViewAllFiles=dbUser.canViewAllFiles;
          token.role = dbUser.role;
          token.agencyId = dbUser.agencyId ?? "";
          token.firmName = dbUser.firmName ?? null;
          token.needsSignupCompletion = false;
        }
      }

      // Session invalidation for "sign out of all devices": the action bumps
      // User.sessionVersion; any token minted before is stale. Pre-existing
      // tokens (no sessionVersion) adopt the current value rather than being
      // logged out on deploy. Fail-open on a read error so a transient DB blip
      // can't lock everyone out.
      if (!user && token.id) {
        try {
          const cur = await prisma.user.findUnique({ where: { id: token.id }, select: { sessionVersion: true, deactivatedAt: true, canViewAllFiles: true, progressionBusinessRole: true } });
          if (cur) {
            // Removed team member: kill the live session on its next refresh
            // (removal also bumps sessionVersion, so this is belt-and-braces).
            if (cur.deactivatedAt) {
              token.id = "";
            } else if (token.sessionVersion === undefined) {
              token.sessionVersion = cur.sessionVersion;
            } else if (token.sessionVersion !== cur.sessionVersion) {
              token.id = "";
            }
            // Keep visibility fresh so an owner's see-all / see-own toggle on a
            // team member takes effect on that member's NEXT page load, without a
            // re-login. Reuses this already-running per-request read, no extra query.
            if (token.id) {
              token.canViewAllFiles = cur.canViewAllFiles;
              token.progressionBusinessRole = cur.progressionBusinessRole ?? null;
            }
          }
        } catch {
          // ignore — never lock users out on a transient read failure
        }
      }

      return token;
    },

    async session({ session, token }) {
      session.user.id = token.id;
      session.user.role = token.role;
      session.user.agencyId = token.agencyId;
      session.user.firmName = token.firmName;
      session.user.needsSignupCompletion = token.needsSignupCompletion ?? false;
      // Absent on tokens minted before this field existed → null (fail-closed:
      // getAccessScope treats null as "no external business" = today's behaviour).
      session.user.progressionBusinessId = token.progressionBusinessId ?? null;
      session.user.progressionBusinessRole = token.progressionBusinessRole ?? null;
      // Default false (see-own) when absent — fail-closed to the tighter scope.
      session.user.canViewAllFiles = token.canViewAllFiles ?? false;
      // Agent-demo sandbox (absent on every normal session). getAccessScope reads
      // demoSandboxTransactionIds first and returns the hard-scoped "demo" scope.
      session.user.demoSandboxTransactionIds = token.demoSandboxTransactionIds ?? null;
      session.user.demoStarTransactionId = token.demoStarTransactionId ?? null;
      return session;
    },
  },

  pages: {
    signIn: "/login",
    error: "/login",
  },

  logger: {
    error(code, ...message) {
      console.error("[NEXTAUTH_ERROR]", code, JSON.stringify(message));
    },
    warn(code) {
      console.warn("[NEXTAUTH_WARN]", code);
    },
  },
};

export default NextAuth(authOptions);
