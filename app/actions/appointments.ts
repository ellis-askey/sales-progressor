"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/session";
import { AppointmentError } from "@/lib/services/appointments/access";
import { directEnabled, joinDirect, readDirect } from "@/lib/services/appointments/direct";
import { changeDirect, type Entry } from "@/lib/services/appointments/direct-change";

import { inviteSides } from "@/lib/services/appointments/automation";
import { connections } from "@/lib/services/appointments/calendar";
import { simulations } from "@/lib/services/appointments/test-boundary";
import { drain } from "@/lib/services/appointments/jobs";
import { targetSchema } from "@/lib/services/appointments/direct";
import { z } from "zod";
export async function inviteBoth(input: unknown, key: string) {
  const session = await requireSession();
  return attempt(async () => {
    const target = targetSchema.parse(input);
    const result = await inviteSides(
      prisma,
      session,
      target.transactionId,
      "both",
      undefined,
      z.uuid().parse(key),
    );
    await drain(prisma);
    revalidatePath("/agent/transactions/" + target.transactionId, "layout");
    return result;
  });
}
export async function saveConnections(input: unknown) {
  const session = await requireSession();
  return attempt(() => connections(prisma, session, input));
}
async function attempt<T>(run: () => Promise<T>) {
  if (!directEnabled()) return { error: "disabled" } as const;
  try {
    return { value: await run() } as const;
  } catch (e) {
    return { error: e instanceof AppointmentError ? e.code : "failed" } as const;
  }
}

import { work, personalReminder } from "@/lib/services/appointments/work";
export async function setPersonalReminder(target: unknown, stamp: unknown, minutes?: number | "snooze") {
  const session = await requireSession();
  return attempt(async () => {
    await personalReminder(prisma, session, target, stamp, minutes);
    revalidatePath("/agent/work-queue");
    return true;
  });
}
export async function outcomeTarget(id: string) {
  const session = await requireSession();
  return attempt(async () => {
    const [entry] = await work(prisma, session, z.string().min(1).max(128).parse(id));
    if (!entry || entry.call.status !== "Outcome required") throw new AppointmentError("denied");
    return { target: entry.target, address: entry.address };
  });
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
    const { transactionId, receipt, captured, pending } = await changeDirect(prisma, session, source, input);
    // The local test adapter never dispatches, stores a bearer URL in a log or
    // returns message contents to the browser. Invalidate only after commit.
    revalidatePath("/agent/transactions/" + transactionId, "layout");
    revalidatePath("/agent/hub");
    revalidatePath("/agent/to-do");
    revalidatePath("/agent/work-queue");
    if (simulations()) await drain(prisma).catch(() => undefined);
    return { replay: receipt.replay, captured: !!captured, pending: !!pending };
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
