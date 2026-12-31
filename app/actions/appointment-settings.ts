"use server";

import { requireSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { AppointmentError } from "@/lib/services/appointments/access";
import { previewSettings, readSettings, saveSettings, settingsEnabled } from "@/lib/services/appointments/settings";

async function attempt<T>(run: () => Promise<T>) {
  if (!settingsEnabled()) return { error: "disabled" } as const;
  try {
    return { value: await run() } as const;
  } catch (err) {
    return { error: err instanceof AppointmentError ? err.code : "failed" } as const;
  }
}

export async function saveAppointmentSettings(input: unknown) {
  const session = await requireSession();
  return attempt(() => saveSettings(prisma, session, input));
}

export async function previewAppointmentSettings(input: unknown) {
  const session = await requireSession();
  return attempt(() => previewSettings(prisma, session, input));
}

export async function latestAvailabilitySettings() {
  const session = await requireSession();
  return attempt(() => readSettings(prisma, session, "availability"));
}
