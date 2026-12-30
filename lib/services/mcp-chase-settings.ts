import "server-only";
import type { Prisma } from "@prisma/client";
import type { AccountPlan, BusinessChange } from "@/lib/mcp/actions/account-requests";
import { MIN_GRACE, MIN_REPEAT, PRESETS, scaleVal } from "@/lib/chase/timing-presets";
import { applyChasePolicy, getEditableChaseRules, validateChasePolicyInput,
  type UpdateAgencyChasePolicyInput, type EditableChaseRule, type ChasePolicyRuleInput } from "./chase-cadence";

type Tx = Prisma.TransactionClient;
type Target = { agencyId: string } | { businessId: string };
type Change = Extract<BusinessChange, {
  operation: "agencyOption" | "clientHandBack" | "clientTiming" | "resetClientTiming" | "clientPreset";
}>;

const select = { milestoneCode: true, graceDays: true, repeatEveryDays: true, escalateAfterChases: true, enabled: true };
export async function chaseDefaults(db: Tx, target: Target) {
  const agency = "agencyId" in target;
  const flags = agency ? await db.agency.findUniqueOrThrow({
    where: { id: target.agencyId },
    select: { chaseEmailsEnabled: true, solicitorChaseEnabled: true, enquiryRaiseChaseEnabled: true,
      enquiryReplyChaseEnabled: true, weeklyClientUpdatesEnabled: true, chainNeighbourUpdatesEnabled: true,
      stepConfirmEmailsEnabled: true, clientChaseEscalateAfter: true },
  }) : null;
  const agencyOptions = flags && {
    client: flags.chaseEmailsEnabled, solicitor: flags.solicitorChaseEnabled,
    enquiries: flags.enquiryRaiseChaseEnabled === flags.enquiryReplyChaseEnabled ? flags.enquiryRaiseChaseEnabled : "mixed",
    weekly: flags.weeklyClientUpdatesEnabled, chain: flags.chainNeighbourUpdatesEnabled, stepConfirm: flags.stepConfirmEmailsEnabled,
  };
  const business = agency ? null : await db.progressionBusiness.findUniqueOrThrow({
    where: { id: target.businessId }, select: { clientChaseEscalateAfter: true, chaseClientsEnabled: true },
  });
  const overrides = agency
    ? await db.agencyChaseRuleOverride.findMany({ where: { agencyId: target.agencyId }, select })
    : await db.businessChaseRuleOverride.findMany({ where: { progressionBusinessId: target.businessId }, select });
  const afterChases = flags?.clientChaseEscalateAfter ?? business!.clientChaseEscalateAfter;
  const rules = await getEditableChaseRules(overrides, afterChases, db);
  return {
    agencyOptions, clientChasesEnabled: flags?.chaseEmailsEnabled ?? business!.chaseClientsEnabled,
    ...(flags ? { enquiryRaise: flags.enquiryRaiseChaseEnabled, enquiryReply: flags.enquiryReplyChaseEnabled } : {}),
    afterChases, rules,
  };
}

type Defaults = Awaited<ReturnType<typeof chaseDefaults>>;
const onOff = (on: boolean) => on ? "On" : "Off";
const timing = (r: ChasePolicyRuleInput, after: number) =>
  [onOff(r.enabled ?? true), "First reminder after " + r.graceDays + (r.graceDays === 1 ? " working day" : " working days"),
    "Repeat every " + r.repeatEveryDays + " working days",
    "Hand back after " + (r.escalateAfterChases ?? after) + (r.escalateAfterChases == null ? " (default)" : " (override)")].join(" · ");
function current(rule: EditableChaseRule) {
  return { milestoneCode: rule.milestoneCode, graceDays: rule.graceDays, repeatEveryDays: rule.repeatEveryDays,
    enabled: rule.enabled, escalateAfterChases: rule.escalateOverridden ? rule.escalateAfterChases : null };
}

// Called with a current, eligible director or owner from businessSnapshot.
// No operation here can write shared ReminderRule or solicitor platform settings.
export function chasePlan(db: Tx, target: Target, state: Defaults, change: Change, rows: AccountPlan["rows"]): AccountPlan {
  const agency = "agencyId" in target;
  const paths: [string][] = [[agency ? "/agent/account/chasing" : "/agent/settings/chases"], ["/agent/settings/automation"]];
  rows.push({ label: "Applies to", value: agency ? "Sales your agency progresses itself" : "Sales progressed by your business" });
  if (change.operation === "agencyOption") {
    if (!agency || !state.agencyOptions) throw new Error();
    const { field, enabled } = change;
    const currentOption = state.agencyOptions[field];
    if (currentOption === enabled) throw new Error();
    const labels = {
      client: "Client chases", solicitor: "Solicitor chases", enquiries: "Chase both enquiry raising and replies",
      weekly: "Weekly client updates", chain: "Chain updates", stepConfirm: "Step confirmation emails",
    };
    // The agency's enquiries switch owns two flags. Never rewrite an unrelated
    // toggle when changing one option, even if the two streams differ today.
    const data = {
      client: { chaseEmailsEnabled: enabled }, solicitor: { solicitorChaseEnabled: enabled },
      enquiries: { enquiryRaiseChaseEnabled: enabled, enquiryReplyChaseEnabled: enabled },
      weekly: { weeklyClientUpdatesEnabled: enabled }, chain: { chainNeighbourUpdatesEnabled: enabled },
      stepConfirm: { stepConfirmEmailsEnabled: enabled },
    };
    rows.push({ label: "Current", value: typeof currentOption === "boolean" ? onOff(currentOption) :
      "Raising " + onOff(!!state.enquiryRaise) + " · Replies " + onOff(!!state.enquiryReply) },
      { label: "Proposed", value: onOff(enabled) });
    return { heading: labels[field], rows, state, apply: async () => {
      await db.agency.update({ where: { id: target.agencyId }, data: data[field] });
      return { paths };
    } };
  }
  const input: UpdateAgencyChasePolicyInput = { rules: [] };
  const label = (r: EditableChaseRule) => [r.milestoneCode, r.milestoneName, r.side === "vendor" ? "Seller" : "Buyer"].join(" · ");
  let heading = "Change client reminders";
  rows.push({ label: "Client chases", value: onOff(state.clientChasesEnabled) + " (unchanged)" },
    { label: "Timing", value: "New sales only. Existing sales keep their saved schedules." });
  if (change.operation === "clientHandBack") {
    if (change.afterChases === state.afterChases) throw new Error();
    input.escalateAfterChases = change.afterChases;
    heading = "Change when unanswered reminders come back to you";
    rows.push({ label: "Current default", value: String(state.afterChases) },
      { label: "New default", value: String(change.afterChases) }, { label: "Individual overrides", value: "Kept" });
  } else {
    const preset = change.operation === "clientPreset" ? PRESETS.find(p => p.key === change.preset) : undefined;
    if (new Set(state.rules.map(r => r.milestoneCode)).size !== state.rules.length) throw new Error();
    if (preset) {
      input.escalateAfterChases = preset.esc;
      heading = "Apply the " + preset.name + " reminder schedule";
      rows.push({ label: "All eligible steps", value: "Turn on each step and replace its individual timing and hand-back setting" },
        { label: "Default unanswered reminders", value: "From " + state.afterChases + " to " + preset.esc });
    }
    for (const rule of state.rules) {
      const before = current(rule);
      let next: ChasePolicyRuleInput;
      if (change.operation === "clientPreset") {
        if (!preset) throw new Error();
        next = { milestoneCode: rule.milestoneCode, enabled: true, escalateAfterChases: null,
          graceDays: scaleVal(rule.defaultGraceDays, preset.mult, MIN_GRACE),
          repeatEveryDays: scaleVal(rule.defaultRepeatEveryDays, preset.mult, MIN_REPEAT) };
      } else {
        if (rule.milestoneCode !== change.milestoneCode) continue;
        next = change.operation === "resetClientTiming"
          ? { milestoneCode: rule.milestoneCode, enabled: true, escalateAfterChases: null,
              graceDays: rule.defaultGraceDays, repeatEveryDays: rule.defaultRepeatEveryDays }
          : { ...before, enabled: change.enabled ?? before.enabled, graceDays: change.graceDays ?? before.graceDays,
              repeatEveryDays: change.repeatEveryDays ?? before.repeatEveryDays,
              escalateAfterChases: change.afterChases === undefined ? before.escalateAfterChases : change.afterChases };
      }
      const from = timing(before, state.afterChases);
      const to = timing(next, input.escalateAfterChases ?? state.afterChases);
      if (from === to) continue;
      rows.push({ label: label(rule) + " (current)", value: from }, { label: label(rule) + " (proposed)", value: to });
      input.rules.push(next);
    }
    if (!input.rules.length && (!preset || !state.rules.length || input.escalateAfterChases === state.afterChases)) throw new Error();
  }
  if (validateChasePolicyInput(input)) throw new Error();
  return { heading, rows, state, apply: async () => {
    await applyChasePolicy(db, target, input);
    return { paths };
  } };
}
