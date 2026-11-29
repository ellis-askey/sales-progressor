// lib/mcp/actions/store.ts
//
// Synthetic, in-memory write store for P-F. Notes, tasks and milestone
// confirmations land here — NOT a real database (that arrives with the
// DB-isolation package, the mandatory gate before real data). It layers on top of
// the read fixtures: `effectiveRecorded` merges a sale's recorded milestones with
// any confirmations made this session, so previews and state-versions reflect the
// live synthetic state.
//
// Guarantees:
//   • idempotency — a repeated request with the same key never creates a duplicate.
//   • milestone confirmation is first-writer-wins (a second confirm is a no-op).

import { createHash } from "node:crypto";
import { getRecordedMilestones } from "@/lib/mcp/synthetic/detail";
import { buildMilestoneChecklist, type RecordedMilestone } from "@/lib/mcp/synthetic/milestone-catalog";

export interface StoredNote {
  id: string;
  saleId: string;
  at: string;
  kind: "note" | "call";
  content: string;
  byUserId: string;
}
export interface StoredTask {
  id: string;
  saleId: string;
  at: string;
  title: string;
  kind: "task" | "reminder";
  dueDate: string | null;
  byUserId: string;
}

const notes = new Map<string, StoredNote[]>();
const tasks = new Map<string, StoredTask[]>();
const confirmations = new Map<string, Set<string>>(); // saleId → confirmed codes (this session)
const idempotency = new Map<string, unknown>(); // idempotencyKey → prior result

let seq = 0;
function nextId(prefix: string): string {
  seq += 1;
  return `${prefix}-${seq}`;
}

// ── Idempotency ───────────────────────────────────────────────────────────────
export function idempotentLookup(key: string | undefined): { hit: boolean; value?: unknown } {
  if (key && idempotency.has(key)) return { hit: true, value: idempotency.get(key) };
  return { hit: false };
}
export function idempotentStore(key: string | undefined, value: unknown): void {
  if (key) idempotency.set(key, value);
}

// ── Notes / tasks ─────────────────────────────────────────────────────────────
export function addNote(saleId: string, data: { kind: "note" | "call"; content: string; byUserId: string }): StoredNote {
  const note: StoredNote = { id: nextId("note"), saleId, at: new Date().toISOString(), ...data };
  const list = notes.get(saleId) ?? [];
  list.push(note);
  notes.set(saleId, list);
  return note;
}
export function addTask(saleId: string, data: { title: string; kind: "task" | "reminder"; dueDate?: string | null; byUserId: string }): StoredTask {
  const task: StoredTask = { id: nextId("task"), saleId, at: new Date().toISOString(), title: data.title, kind: data.kind, dueDate: data.dueDate ?? null, byUserId: data.byUserId };
  const list = tasks.get(saleId) ?? [];
  list.push(task);
  tasks.set(saleId, list);
  return task;
}
export function getStoredNotes(saleId: string): StoredNote[] {
  return notes.get(saleId) ?? [];
}
export function getStoredTasks(saleId: string): StoredTask[] {
  return tasks.get(saleId) ?? [];
}

// ── Milestone confirmations (synthetic) ──────────────────────────────────────
export function isMilestoneComplete(saleId: string, code: string): boolean {
  if (getRecordedMilestones(saleId)[code]?.complete) return true;
  return confirmations.get(saleId)?.has(code) ?? false;
}

/** First-writer-wins. Returns applied:false if it was already complete. */
export function confirmMilestone(saleId: string, code: string): { applied: boolean } {
  if (isMilestoneComplete(saleId, code)) return { applied: false };
  const set = confirmations.get(saleId) ?? new Set<string>();
  set.add(code);
  confirmations.set(saleId, set);
  return { applied: true };
}

/** Recorded milestones for a sale, merged with this session's confirmations. */
export function effectiveRecorded(saleId: string): Record<string, RecordedMilestone> {
  const merged: Record<string, RecordedMilestone> = { ...getRecordedMilestones(saleId) };
  for (const code of confirmations.get(saleId) ?? []) {
    merged[code] = { complete: true, completedAt: null }; // confirmed this session; date not captured synthetically
  }
  return merged;
}

/**
 * A short, deterministic version of the state the approval is bound to: the
 * target code's effective status plus its prerequisites' statuses. If anything
 * relevant changes between preview and confirm, the version changes and the
 * approval is refused as stale.
 */
export function stateVersionFor(
  sale: { tenure: "freehold" | "leasehold"; purchaseMethod: "mortgage" | "cash" },
  saleId: string,
  code: string,
): string {
  const checklist = buildMilestoneChecklist(sale, effectiveRecorded(saleId));
  const all = [...checklist.vendor, ...checklist.purchaser];
  const target = all.find((m) => m.code === code);
  const relevantCodes = new Set<string>([code, ...(target?.prerequisites ?? [])]);
  const snapshot = all
    .filter((m) => relevantCodes.has(m.code))
    .map((m) => [m.code, m.status] as const)
    .sort();
  return createHash("sha256").update(JSON.stringify(snapshot)).digest("base64url").slice(0, 16);
}

/** Test-only. */
export function _resetStore(): void {
  notes.clear();
  tasks.clear();
  confirmations.clear();
  idempotency.clear();
  seq = 0;
}
