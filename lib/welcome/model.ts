import type { ProgressorChasePrefs } from "@/lib/services/progressor-chase-prefs";

export const automationKeys = ["client", "solicitor", "enquiries", "weekly", "chain"] as const;
export function preferenceMask(prefs: ProgressorChasePrefs) {
  return automationKeys.reduce((mask, k, i) => (prefs[k] ? mask | (1 << i) : mask), 0);
}
export function preferences(mask: number): ProgressorChasePrefs {
  return {
    client: !!(mask & 1),
    solicitor: !!(mask & 2),
    enquiries: !!(mask & 4),
    weekly: !!(mask & 8),
    chain: !!(mask & 16),
  };
}
export type WelcomeStep = "intro" | "choices" | "start" | "sale" | "client" | "complete";
export type WelcomeContext = {
  userId: string;
  workspace: string;
  company: string;
  logoUrl?: string | null;
  logoTile?: string | null;
  name: string;
  kind: "agency" | "owner" | "team" | "linked" | "member" | "existing";
  mask: number;
  liveMask: number;
  step: WelcomeStep;
  deferred: boolean;
  offer: boolean;
  verified: boolean;
  firstClient: boolean;
  needsClientFee: boolean;
  accountEmail: string;
};
export type WelcomeIntent =
  | { kind: "memo"; file: File }
  | { kind: "manual"; postcode: string; street?: string; town?: string }
  | { kind: "client" }
  | { kind: "hub" }
  | { kind: "later" };
export function isSetup(kind: WelcomeContext["kind"]) {
  return kind === "owner" || kind === "agency";
}
export function nextStep(value: unknown, canManage: boolean): WelcomeStep {
  if (value === "complete") return "complete";
  if (canManage && (value === "choices" || value === "start" || value === "sale" || value === "client"))
    return value;
  return "intro";
}
