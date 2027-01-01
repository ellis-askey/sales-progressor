"use server";

// Dismiss (snooze) a row on the hub "Gone quiet" / "Mortgage offers expiring"
// cards. These surface computed signals that don't clear until the underlying
// situation does, so a handled file would otherwise nag forever. Dismissing
// hides that row for a snooze window; if it still applies afterwards it comes
// back. Snoozing requires access to the file.

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/session";
import { saveHubDismissal } from "@/lib/services/hub";

export async function dismissHubCardAction(input: {
  transactionId: string;
  cardKind: string;
  signature: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const session = await requireSession();
  const saved = await saveHubDismissal(session, input);
  if (!saved.ok) return saved;

  revalidatePath("/agent/hub");
  return { ok: true };
}
