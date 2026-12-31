import { pilot, pilotUser } from "./pilot";
// Local rehearsal only. No hosted opt-in, credentials, or provider transport.
export function localDirect() {
  if (
    process.env.APPOINTMENT_SETTINGS_ENABLED !== "true" ||
    process.env.APPOINTMENT_DIRECT_TEST !== "true" ||
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL
  )
    return false;
  try {
    const db = new URL(process.env.DATABASE_URL ?? "");
    return (
      ["postgres:", "postgresql:"].includes(db.protocol) &&
      ["127.0.0.1", "[::1]", "localhost"].includes(db.hostname) &&
      !db.searchParams.has("host")
    );
  } catch {
    return false;
  }
}
export const simulations = () => localDirect() && process.env.APPOINTMENT_SIMULATION === "true";

export const directEnabled = (userId?: string) =>
  localDirect() || (userId === undefined ? pilot() : pilotUser(userId));
export const connectedFlow = () => simulations() || pilot();
