import type { AppointmentPlatform } from "@prisma/client";
import type { Access } from "./access";
import { callLength, durations } from "./availability";

// Ownership is the operator resolved for this sale by authorize(), never a
// tenant, service type, host or role accepted from an invitation form.
type Owner = Pick<Access["binding"], "operator" | "operatorAgencyId" | "operatorBusinessId">;
type Override = { durationMin?: number; platform?: AppointmentPlatform; hostUserId?: string };

export type Policy = {
  owner: Owner;
  showIntroduction: boolean;
  enabled: boolean;
  trigger: "manual" | "creation" | "handover" | "introduction";
  recipients: "vendor" | "purchaser" | "both";
  hostUserId: string | null;
  platform: AppointmentPlatform;
  durationMin: number;
  allowPersonalDuration: boolean;
  allowOverride: { host: boolean; duration: boolean; platform: boolean };
  followUp: null | { days: number; count: number };
  portal: boolean;
  otherParty: "private" | "status" | "date";
};

export function permittedLengths(host: readonly number[], provider: readonly number[]) {
  return durations.filter((n) => host.includes(n) && provider.includes(n));
}

function sameOwner(a: Owner, b: Owner) {
  return (
    a.operator === b.operator &&
    a.operatorAgencyId === b.operatorAgencyId &&
    a.operatorBusinessId === b.operatorBusinessId &&
    (a.operator === "agency"
      ? !!a.operatorAgencyId && a.operatorBusinessId === null
      : a.operator === "independent"
        ? !!a.operatorBusinessId && a.operatorAgencyId === null
        : a.operator === "tsp" && a.operatorAgencyId === null && a.operatorBusinessId === null)
  );
}

export function validPolicy(p: Policy, owner: Owner) {
  return (
    sameOwner(p.owner, owner) &&
    (p.trigger === "manual" ||
      p.trigger === "introduction" ||
      p.trigger === (owner.operator === "agency" ? "creation" : "handover")) &&
    (p.platform !== "manual" || (p.trigger === "manual" && p.followUp === null)) &&
    (p.followUp === null ||
      ([1, 2, 3, 5, 7].includes(p.followUp.days) && [1, 2, 3, 4].includes(p.followUp.count))) &&
    durations.some((n) => n === p.durationMin) &&
    (p.portal || p.otherParty === "private")
  );
}

type Host = {
  userId: string;
  personalDuration: number | null;
  lengths: readonly number[];
  providers: Partial<Record<AppointmentPlatform, readonly number[]>>;
};

type Input = {
  binding: Access["binding"];
  policy: Policy | null;
  // Only hosts already eligible for this specific sale, loaded server-side.
  hosts: Host[];
  override?: Override;
  mode: "direct" | "invitation";
};

export function resolvePolicy({ binding, policy: p, hosts, override = {}, mode }: Input) {
  if (!p || !validPolicy(p, binding) || !p.enabled) return { problem: "disabled" } as const;
  const allow = p.allowOverride;
  if (
    (override.durationMin !== undefined && !allow.duration) ||
    (override.platform !== undefined && !allow.platform) ||
    (override.hostUserId !== undefined && !allow.host)
  )
    return { problem: "denied" } as const;
  const hostId = override.hostUserId ?? p.hostUserId ?? binding.hostUserId;
  const host = hosts.find((h) => h.userId === hostId);
  if (!host) return { problem: "host" } as const;
  const platform = override.platform ?? p.platform;
  if (mode === "invitation" && (platform === "manual" || p.platform === "manual")) {
    return { problem: "direct_only" } as const;
  }
  const lengths = permittedLengths(host.lengths, host.providers[platform] ?? []);
  const durationMin = callLength(
    p.durationMin,
    host.personalDuration,
    p.allowPersonalDuration,
    override.durationMin,
  );
  if (!lengths.some((n) => n === durationMin)) return { problem: "duration" } as const;
  return { hostUserId: host.userId, platform, durationMin, lengths } as const;
}
