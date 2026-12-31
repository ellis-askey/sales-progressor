"use server";

// Read-only preview of the email a pending auto-chase WILL send, for the "View"
// button on the Reminders-page autopilot rows. Reuses the exact composers the
// crons use — assembleDigestPayload (client) and buildSolicitorDigestEmail
// (solicitor) — so the body is real, not a mock. It's still labelled a preview
// in the UI: the email is composed fresh at send time (10:30 / 09:00), the warm
// subject variant rotates, and agency copy edits / overrides aren't applied here.

import { requireSession } from "@/lib/session";
import { getAccessScope } from "@/lib/security/access-scope";
import { renderAutoChasePreview, type AutoChasePreview } from "@/lib/services/auto-chase-preview";
export type { AutoChasePreview } from "@/lib/services/auto-chase-preview";

// Public entry: never hang, never leak a raw error. The core build is fast
// (pure composers behind a few DB reads), but a cold/slow serverless
// invocation can stall on the nested reminderLog read. Bound it, log the real
// reason server-side for diagnosis, and show the user a clean, retryable line.
function withTimeout<T>(ms: number, p: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<T>((_, reject) => {
    timer = setTimeout(() => reject(new Error("TIMEOUT")), ms);
  });
  return Promise.race([p.finally(() => clearTimeout(timer)), timeout]);
}

export async function getAutoChasePreview(
  logId: string,
  pipeline: "client" | "solicitor",
): Promise<AutoChasePreview> {
  try {
    return await withTimeout(8000, buildAutoChasePreview(logId, pipeline));
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error("[auto-chase-preview] failed", { logId, pipeline, message });
    return {
      ok: false,
      error: message === "TIMEOUT"
        ? "The preview took too long to build. Try again."
        : "Couldn't build this preview. Open the file to see the email.",
    };
  }
}

async function buildAutoChasePreview(
  logId: string,
  pipeline: "client" | "solicitor",
): Promise<AutoChasePreview> {
  const session = await requireSession();
  return renderAutoChasePreview(getAccessScope(session), logId, pipeline);
}
