"use server";

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { hasSuperAdminPowers } from "@/lib/agent-session";
import { recordAdminActionSafe } from "@/lib/command/audit/write";
import {
  createScenario,
  updateScenario,
  duplicateScenario,
  setScenarioArchived,
  forecastViewFromPayload,
  type ScenarioPayload,
  type ForecastView,
} from "@/lib/command/forecasting/service";
import type { MonthlyAssumptions } from "@/lib/command/forecasting/engine";

// All actions re-gate with hasSuperAdminPowers (defence in depth — the /command
// layout already gates the page). Mutations write via the service on businessDb
// and leave a best-effort audit trail. Preview is read-only (no audit).

type Ok<T> = { ok: true } & T;
type Err = { ok: false; error: string };

async function gate(): Promise<{ id: string } | null> {
  const session = await getServerSession(authOptions);
  if (!session?.user || !hasSuperAdminPowers(session)) return null;
  return { id: session.user.id ?? "unknown" };
}

export async function createScenarioAction(
  payload: ScenarioPayload,
): Promise<Ok<{ id: string }> | Err> {
  const admin = await gate();
  if (!admin) return { ok: false, error: "Not authorised." };
  try {
    const id = await createScenario(payload);
    await recordAdminActionSafe({
      adminUserId: admin.id,
      action: "command.forecast.save",
      targetType: "forecast_scenario",
      targetId: id,
      afterValue: { name: payload.name, kind: payload.kind, horizonMonths: payload.horizonMonths, created: true },
    });
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not create scenario." };
  }
}

export async function saveScenarioAction(
  id: string,
  payload: ScenarioPayload,
): Promise<Ok<{ id: string }> | Err> {
  const admin = await gate();
  if (!admin) return { ok: false, error: "Not authorised." };
  try {
    await updateScenario(id, payload);
    await recordAdminActionSafe({
      adminUserId: admin.id,
      action: "command.forecast.save",
      targetType: "forecast_scenario",
      targetId: id,
      afterValue: { name: payload.name, kind: payload.kind, horizonMonths: payload.horizonMonths },
    });
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not save scenario." };
  }
}

export async function duplicateScenarioAction(id: string): Promise<Ok<{ id: string }> | Err> {
  const admin = await gate();
  if (!admin) return { ok: false, error: "Not authorised." };
  try {
    const newId = await duplicateScenario(id);
    if (!newId) return { ok: false, error: "Scenario not found." };
    await recordAdminActionSafe({
      adminUserId: admin.id,
      action: "command.forecast.save",
      targetType: "forecast_scenario",
      targetId: newId,
      afterValue: { duplicatedFrom: id },
    });
    return { ok: true, id: newId };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not duplicate scenario." };
  }
}

export async function archiveScenarioAction(
  id: string,
  archived: boolean,
): Promise<Ok<{ id: string }> | Err> {
  const admin = await gate();
  if (!admin) return { ok: false, error: "Not authorised." };
  try {
    await setScenarioArchived(id, archived);
    await recordAdminActionSafe({
      adminUserId: admin.id,
      action: "command.forecast.archive",
      targetType: "forecast_scenario",
      targetId: id,
      afterValue: { archived },
    });
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not update scenario." };
  }
}

// Live recompute for (possibly unsaved) edits. Recomputes the committed-cost
// baseline server-side so the client never imports the engine or pricing code.
export async function previewForecastAction(input: {
  startMonthIso: string;
  horizonMonths: number;
  openingCashPence: number;
  assumptions: MonthlyAssumptions[];
}): Promise<Ok<{ view: ForecastView }> | Err> {
  const admin = await gate();
  if (!admin) return { ok: false, error: "Not authorised." };
  try {
    const view = await forecastViewFromPayload(input);
    return { ok: true, view };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not compute forecast." };
  }
}
