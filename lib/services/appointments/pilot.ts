import { createHash } from "node:crypto";

// Server-only. A branch preview must never enable production or another branch.
// Pin the user IDs independently of mutable email addresses and limit delivery to a single approved inbox.
export const pilotOrigin = "https://salesprogressor-git-staging-ellis-askeys-projects.vercel.app";
const entries = (s?: string) =>
  (s ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
export const pilot = () =>
  process.env.VERCEL_ENV === "preview" &&
  process.env.VERCEL_GIT_COMMIT_REF === "staging" &&
  process.env.VERCEL === "1" &&
  process.env.APPOINTMENT_STAGING_ORIGIN === pilotOrigin &&
  !!process.env.APPOINTMENT_STAGING_SALE_ID &&
  entries(process.env.APPOINTMENT_STAGING_USERS).length === 1 &&
  entries(process.env.APPOINTMENT_STAGING_RECIPIENTS).length === 1;
export const pilotUser = (id?: string | null) =>
  !!id && pilot() && entries(process.env.APPOINTMENT_STAGING_USERS).includes(id);
export function pilotRecipient(email?: string | null) {
  if (!pilot() || !email || !/^[^\s<>,;@]+@[^\s<>,;@]+\.[^\s<>,;@]+$/.test(email.trim())) return false;
  return entries(process.env.APPOINTMENT_STAGING_RECIPIENTS).includes(
    createHash("sha256").update(email.trim().toLowerCase()).digest("hex"),
  );
}

export const testFile = (transactionId: string) =>
  pilot() && transactionId === process.env.APPOINTMENT_STAGING_SALE_ID;
