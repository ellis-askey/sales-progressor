import { getDefaultUpdateCore, getSolicitorUpdateClause, isGeneralUpdateCode } from "./updates-copy";

type Side = "vendor" | "purchaser";
type Source = "agent" | "client" | "helper" | "solicitor" | "broker" | "automatic";
export type MilestoneUpdatePresentation = { actor: string; description: string };

export function milestoneParties(
  contacts: readonly { name: string; roleType: string; isPrincipal: boolean; isBusiness: boolean;
    companyName: string | null; buyerRoundId: string | null; updatedAt: Date; createdAt: Date }[],
  side: Side, round: string | null, at: Date,
): string[] {
  return contacts.filter(c => c.isPrincipal && c.roleType === side && (side === "vendor" || c.buyerRoundId === round)
    && c.updatedAt <= at && c.createdAt <= at)
    .map(c => (c.isBusiness ? c.companyName : c.name)?.trim() ?? "").filter(Boolean);
}

function partyList(names: string[]) {
  if (names.length < 2) return names[0] ?? "";
  if (names.length === 2) return names.join(" & ");
  return names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
}

const possessive = (name: string) => name + (name.endsWith("s") ? "'" : "'s");

function asSentence(text: string) {
  const trimmed = text.trim() || "Milestone completed";
  return trimmed[0].toUpperCase() + trimmed.slice(1) + (/[.!?]$/.test(trimmed) ? "" : ".");
}

export function formatFutureGlassMilestone({
  code, side, source, actorName, parties = [], recordedFirm, milestoneName, desktopValuation, recordedSummary,
}: {
  code: string; side: Side; source: Source; actorName?: string | null; parties?: string[];
  recordedFirm?: string | null; milestoneName: string; desktopValuation?: boolean; recordedSummary?: string | null;
}): MilestoneUpdatePresentation {
  const party = side === "vendor" ? "seller" : "buyer";
  const names = [...new Set(parties.map(name => name.trim()).filter(Boolean))];
  const clients = partyList(names);
  const partyName = clients || "the " + party;
  const firm = recordedFirm?.trim();
  const fallback = { agent: "Team member", client: side === "vendor" ? "Seller" : "Buyer",
    helper: "Client representative", solicitor: side === "vendor" ? "Seller’s solicitor" : "Buyer’s solicitor",
    broker: "Mortgage adviser", automatic: "Automatic update" }[source];
  const actor = actorName?.trim() || (source === "solicitor" ? firm : "") || fallback;
  const core = code === "PM6" && desktopValuation
    ? "lender is carrying out a desktop valuation, so there's no visit to arrange"
    : code === "VM19" || code === "PM26" ? "contracts have been exchanged" : getDefaultUpdateCore(code);
  const ownConfirmation = source === "client" && (!clients || (names.length === 1 && names[0] === actor));
  const useClientPronoun = ownConfirmation || source === "helper";
  const solicitorClause = source === "solicitor" ? getSolicitorUpdateClause(code) : undefined;
  let fact = core;
  if (solicitorClause) {
    fact = solicitorClause.replace("{clients}", partyName);
  } else if (core && !isGeneralUpdateCode(code)) {
    const clientPossessive = useClientPronoun ? "their" : possessive(partyName);
    const firmWithSide = firm ? firm + " (" + party + "’s solicitor)" : null;
    if (code === "PM4" || code === "PM11") {
      const subject = useClientPronoun ? "they" : partyName;
      const verb = useClientPronoun || names.length > 1 ? " have " : " has ";
      fact = subject + verb + (code === "PM4"
        ? "paid money on account to " + (firmWithSide ?? "the " + party + "’s solicitor")
        : "received their mortgage offer");
    } else if (core.startsWith("solicitor ")) {
      const solicitor = firm
        ? firm + ", acting for " + partyName + (clients ? " (" + party + " side)," : ",")
        : clientPossessive + " solicitor";
      fact = solicitor + " " + core.slice("solicitor ".length);
    } else if (firmWithSide && (code === "VM3" || code === "PM21")) {
      fact = "the " + (code === "VM3" ? "welcome pack" : "final report") + " from " + firmWithSide + " has arrived";
    } else {
      fact = clientPossessive + " " + core;
    }
  }

  const description = source === "automatic" ? asSentence(fact ?? (recordedSummary?.trim() || milestoneName))
    : source === "helper" ? asSentence("Confirmed on behalf of " + partyName + (fact ? " that " + fact : ": " + milestoneName))
    : asSentence(fact ? "Confirmed that " + fact : "Confirmed: " + milestoneName);
  return { actor, description };
}
