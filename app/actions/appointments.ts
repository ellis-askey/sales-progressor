"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/session";
import { AppointmentError } from "@/lib/services/appointments/access";
import { directEnabled, joinDirect, readDirect } from "@/lib/services/appointments/direct";
import { changeDirect, type Entry } from "@/lib/services/appointments/direct-change";

async function attempt<T>(run: () => Promise<T>) {
  if (!directEnabled()) return { error: "disabled" } as const;
  try {
    return { value: await run() } as const;
  } catch (e) {
    return { error: e instanceof AppointmentError ? e.code : "failed" } as const;
  }
}

export async function openAppointment(target: unknown) {
  const session = await requireSession();
  return attempt(() => readDirect(prisma, session, target));
}

export async function appointmentLink(target: unknown, stamp: unknown) {
  const session = await requireSession();
  return attempt(() => joinDirect(prisma, session, target, stamp));
}

async function save(source: Entry, input: unknown) {
  const session = await requireSession();
  return attempt(async () => {
    const { transactionId, receipt, captured } = await changeDirect(prisma, session, source, input);
    // The local test adapter never dispatches, stores a bearer URL in a log or
    // returns message contents to the browser. Invalidate only after commit.
    revalidatePath("/agent/transactions/" + transactionId, "layout");
    revalidatePath("/agent/hub");
    revalidatePath("/agent/to-do");
    return { replay: receipt.replay, captured: !!captured };
  });
}
export async function changeSaleAppointment(input: unknown) {
  return save("sale", input);
}
export async function bookDuringIntroduction(input: unknown) {
  return save("introduction", input);
}
export async function changeDiaryAppointment(input: unknown) {
  return save("hub", input);
}
