"use server";

// Operational exception lifecycle (Business OS Batch 8D) — superadmin server
// actions for the Monitoring feed's persisted records. Every action is
// superadmin-gated (same house pattern as app/actions/support-admin.ts) and
// delegates to lib/command/exception-lifecycle.ts, which writes the
// append-only event history and the admin audit row. No action here ever
// touches Sentry or Better Stack — operator state lives only in our tables.

import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { authOptions } from "@/lib/auth";
import { hasSuperAdminPowers } from "@/lib/agent-session";
import {
  acknowledgeException,
  startInvestigating,
  addNote,
  resolveException,
  reopenException,
} from "@/lib/command/exception-lifecycle";

type Result = { ok: true } | { ok: false; error: string };

async function requireSuperAdminId(): Promise<string> {
  const session = await getServerSession(authOptions);
  if (!session?.user || !hasSuperAdminPowers(session)) redirect("/dashboard");
  return session.user.id;
}

function toResult(e: unknown): Result {
  return { ok: false, error: e instanceof Error ? e.message : "That didn't work — try again." };
}

const MONITORING_PATH = "/command/system";

export async function acknowledgeExceptionAction(recordId: string): Promise<Result> {
  const userId = await requireSuperAdminId();
  try {
    await acknowledgeException(recordId, userId);
    revalidatePath(MONITORING_PATH);
    return { ok: true };
  } catch (e) {
    return toResult(e);
  }
}

export async function startInvestigatingExceptionAction(recordId: string): Promise<Result> {
  const userId = await requireSuperAdminId();
  try {
    await startInvestigating(recordId, userId);
    revalidatePath(MONITORING_PATH);
    return { ok: true };
  } catch (e) {
    return toResult(e);
  }
}

export async function addExceptionNoteAction(recordId: string, note: string): Promise<Result> {
  const userId = await requireSuperAdminId();
  try {
    await addNote(recordId, userId, note);
    revalidatePath(MONITORING_PATH);
    return { ok: true };
  } catch (e) {
    return toResult(e);
  }
}

export async function resolveExceptionAction(recordId: string, note: string): Promise<Result> {
  const userId = await requireSuperAdminId();
  try {
    await resolveException(recordId, userId, note);
    revalidatePath(MONITORING_PATH);
    return { ok: true };
  } catch (e) {
    return toResult(e);
  }
}

export async function reopenExceptionAction(recordId: string, note?: string): Promise<Result> {
  const userId = await requireSuperAdminId();
  try {
    await reopenException(recordId, userId, note);
    revalidatePath(MONITORING_PATH);
    return { ok: true };
  } catch (e) {
    return toResult(e);
  }
}
