import { handleCallback } from "@vercel/queue";
import { prisma } from "@/lib/prisma";
import { runPilotJobs } from "@/lib/services/appointments/jobs";
import { pilot } from "@/lib/services/appointments/pilot";
import { unseal } from "@/lib/services/appointments/records";

export const maxDuration = 120;
// The queue carries only an authenticated wake time. Recipient, grant and
// provider data stay encrypted in the database and are rechecked on dispatch.
export const POST = handleCallback<string>(async (wake) => {
  if (!pilot() || typeof wake !== "string" || wake.length > 512) return;
  let due: number;
  try {
    due = Number(unseal("appointments:wake", Buffer.from(wake, "base64url")));
  } catch {
    return;
  }
  if (!Number.isSafeInteger(due) || due < Date.now() - 7 * 86400000) return;
  await runPilotJobs(prisma);
});
