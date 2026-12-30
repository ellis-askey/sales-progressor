// Shared loader for the per-milestone grace/repeat cadence editor
// (AutomationSettingsForm). Overlays a scope's own overrides on the platform
// default (ReminderRule), filters to client-chaseable milestones, and sorts
// vendor-then-purchaser by the milestone engine's canonical order.
//
// Used by the agency director automation page and the business-owner Automation
// tab (/agent/settings/chases). Pass the scope's override rows; the platform
// defaults + milestone names are read here.

import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { isClientChaseable, CLIENT_CHASE_ESCALATE_MIN, CLIENT_CHASE_ESCALATE_MAX } from "@/lib/chase/chaseable-milestones";

export type EditableChaseRule = {
  milestoneCode: string;
  milestoneName: string;
  side: "vendor" | "purchaser";
  orderIndex: number;
  graceDays: number;
  repeatEveryDays: number;
  // The platform default (before this scope's override) — the baseline the timing
  // presets scale from, and what "Reset to defaults" restores.
  defaultGraceDays: number;
  defaultRepeatEveryDays: number;
  // Resolved "hand back after N chases" for this milestone: its own override if
  // set, otherwise the scope's global default.
  escalateAfterChases: number;
  // True when this milestone carries its own escalate override (vs inheriting
  // the scope global).
  escalateOverridden: boolean;
  // Per-milestone client-chase on/off.
  enabled: boolean;
};

export type ChaseRuleOverrideRow = {
  milestoneCode: string;
  graceDays: number;
  repeatEveryDays: number;
  escalateAfterChases: number | null;
  enabled: boolean;
};

export async function getEditableChaseRules(
  overrides: ChaseRuleOverrideRow[],
  globalEscalateAfter: number,
  db: Prisma.TransactionClient = prisma,
): Promise<EditableChaseRule[]> {
  const [rules, defs] = await Promise.all([
    db.reminderRule.findMany({
      where: { isActive: true, targetMilestoneCode: { not: null } },
      select: { targetMilestoneCode: true, graceDays: true, repeatEveryDays: true },
    }),
    db.milestoneDefinition.findMany({
      select: { code: true, name: true, side: true, orderIndex: true },
    }),
  ]);

  const defByCode = new Map(defs.map((d) => [d.code, d]));
  const overrideByCode = new Map(overrides.map((o) => [o.milestoneCode, o]));

  return rules
    .filter((r) => r.targetMilestoneCode && isClientChaseable(r.targetMilestoneCode))
    .map((r) => {
      const def = defByCode.get(r.targetMilestoneCode!);
      const ov = overrideByCode.get(r.targetMilestoneCode!);
      return {
        milestoneCode: r.targetMilestoneCode!,
        milestoneName: def?.name ?? r.targetMilestoneCode!,
        side: (def?.side ?? "vendor") as "vendor" | "purchaser",
        orderIndex: def?.orderIndex ?? 9999,
        graceDays: ov?.graceDays ?? r.graceDays,
        repeatEveryDays: ov?.repeatEveryDays ?? r.repeatEveryDays,
        defaultGraceDays: r.graceDays,
        defaultRepeatEveryDays: r.repeatEveryDays,
        escalateAfterChases: ov?.escalateAfterChases ?? globalEscalateAfter,
        escalateOverridden: ov?.escalateAfterChases != null,
        enabled: ov?.enabled ?? true,
      };
    })
    .sort((a, b) => {
      if (a.side !== b.side) return a.side === "vendor" ? -1 : 1;
      return a.orderIndex - b.orderIndex;
    });
}

export type ChasePolicyRuleInput = {
  milestoneCode: string;
  graceDays: number;
  repeatEveryDays: number;
  // null = inherit the scope's global escalate default; a number overrides it
  // for this milestone only.
  escalateAfterChases?: number | null;
  // Per-milestone client-chase on/off (default true). false = never chase the
  // client on this step.
  enabled?: boolean;
};

export type UpdateAgencyChasePolicyInput = {
  // Optional: when omitted (undefined), the master on/off flag is left untouched.
  // Used when the cadence editor is embedded under a page that already owns the
  // client-chase toggle (the business Automation tab), so the two don't fight.
  chaseEmailsEnabled?: boolean;
  // The scope's global "hand back after N unanswered chases" default. Omitted =
  // left untouched.
  escalateAfterChases?: number;
  rules: ChasePolicyRuleInput[];
};

// Shared validation for both the agency and business chase-policy actions.
// Returns an error string, or null when the input is valid.
export function validateChasePolicyInput(input: UpdateAgencyChasePolicyInput): string | null {
  if (
    input.escalateAfterChases !== undefined &&
    (!Number.isInteger(input.escalateAfterChases) ||
      input.escalateAfterChases < CLIENT_CHASE_ESCALATE_MIN ||
      input.escalateAfterChases > CLIENT_CHASE_ESCALATE_MAX)
  ) {
    return `Escalation count must be between ${CLIENT_CHASE_ESCALATE_MIN} and ${CLIENT_CHASE_ESCALATE_MAX}.`;
  }
  for (const r of input.rules) {
    if (!Number.isInteger(r.graceDays) || r.graceDays < 1) {
      return `Grace days must be at least 1 (got ${r.graceDays} for ${r.milestoneCode}).`;
    }
    if (!Number.isInteger(r.repeatEveryDays) || r.repeatEveryDays < 2) {
      return `Repeat days must be at least 2 (got ${r.repeatEveryDays} for ${r.milestoneCode}).`;
    }
    if (
      r.escalateAfterChases != null &&
      (!Number.isInteger(r.escalateAfterChases) ||
        r.escalateAfterChases < CLIENT_CHASE_ESCALATE_MIN ||
        r.escalateAfterChases > CLIENT_CHASE_ESCALATE_MAX)
    ) {
      return `Escalation count for ${r.milestoneCode} must be between ${CLIENT_CHASE_ESCALATE_MIN} and ${CLIENT_CHASE_ESCALATE_MAX}.`;
    }
  }
  return null;
}

// Both callers derive the target from the current director or business owner.
// The caller owns the transaction so an MCP approval and its effect commit together.
export async function applyChasePolicy(db: Prisma.TransactionClient, target: { agencyId: string } | { businessId: string },
  input: UpdateAgencyChasePolicyInput) {
  const invalid = validateChasePolicyInput(input);
  if (invalid) throw new Error(invalid);
  const defaults = await db.reminderRule.findMany({
    where: { isActive: true, targetMilestoneCode: { in: input.rules.map((r) => r.milestoneCode) } },
    select: { targetMilestoneCode: true, graceDays: true, repeatEveryDays: true },
  });
  const defaultByCode = new Map(defaults.map((d) => [d.targetMilestoneCode!, d]));
  const master = input.chaseEmailsEnabled;
  const after = input.escalateAfterChases;
  if (master !== undefined || after !== undefined) {
    if ("agencyId" in target) {
      await db.agency.update({ where: { id: target.agencyId },
        data: { chaseEmailsEnabled: master, clientChaseEscalateAfter: after } });
    } else {
      await db.progressionBusiness.update({ where: { id: target.businessId },
        data: { chaseClientsEnabled: master, clientChaseEscalateAfter: after } });
    }
  }
  for (const rule of input.rules) {
    const { milestoneCode, graceDays, repeatEveryDays } = rule;
    const baseline = defaultByCode.get(milestoneCode);
    const data = { graceDays, repeatEveryDays, escalateAfterChases: rule.escalateAfterChases ?? null, enabled: rule.enabled ?? true };
    const reset = baseline && baseline.graceDays === graceDays && baseline.repeatEveryDays === repeatEveryDays &&
      data.enabled && data.escalateAfterChases === null;
    if ("agencyId" in target) {
      const key = { agencyId: target.agencyId, milestoneCode };
      if (reset) await db.agencyChaseRuleOverride.deleteMany({ where: key });
      else await db.agencyChaseRuleOverride.upsert({ where: { agencyId_milestoneCode: key }, create: { ...key, ...data }, update: data });
    } else {
      const key = { progressionBusinessId: target.businessId, milestoneCode };
      if (reset) await db.businessChaseRuleOverride.deleteMany({ where: key });
      else await db.businessChaseRuleOverride.upsert({ where: { progressionBusinessId_milestoneCode: key }, create: { ...key, ...data }, update: data });
    }
  }
}
