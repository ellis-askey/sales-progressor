export const AUTOMATED_EMAIL_TABS = ["sale", "outbox", "history", "problems", "insights"] as const;
export type AutomatedEmailTab = (typeof AUTOMATED_EMAIL_TABS)[number];

const aliases = new Map<string, AutomatedEmailTab>([
  ["pending", "outbox"], ["upcoming", "outbox"], ["sent", "history"], ["errored", "problems"],
  ["files", "insights"], ["chase-performance", "insights"], ["email-health", "insights"],
]);

export function cockpitEnabledForRole(role: string): boolean {
  return role === "sales_progressor" || role === "admin" || role === "superadmin";
}

export function resolveAutomatedEmailTab(raw: string | null | undefined, hasCockpit: boolean, futureGlass: boolean): AutomatedEmailTab {
  const requested = AUTOMATED_EMAIL_TABS.find(tab => tab === raw) ?? aliases.get(raw ?? "");
  if (requested === "sale" && !hasCockpit) return "outbox";
  return requested ?? (hasCockpit && !futureGlass ? "sale" : "outbox");
}
