"use server";
import { headers } from "next/headers";
import { checkAuthLimit } from "@/lib/ratelimit";
import { validatePassword } from "@/lib/auth/password-policy";

export async function checkSignupPassword(password: string) {
  if (typeof password !== "string" || password.length > 4096)
    return { ok: false as const, error: "Please choose a shorter password." };
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0].trim() || h.get("x-real-ip") || "unknown";
  const limit = await checkAuthLimit("signup-check:" + ip);
  if (!limit.success)
    return { ok: false as const, rateLimited: true, error: "Too many checks. Please wait a few minutes and try again." };
  return validatePassword(password);
}
