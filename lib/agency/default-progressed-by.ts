// Per-agency default for the new-sale form's "progressed by" toggle.
//
// Background: the agencies in LEGACY_PROGRESSOR_AGENCIES pre-date the
// self-progress option and have always used our team to progress. New sales
// added on their accounts should default to "send to us" (progressor),
// matching their established workflow. Agents on these agencies can still
// flip the toggle to self-progress on a per-sale basis — only the default
// changes, not the option.
//
// We also honour Agency.modeProfile = "progressor_managed" as a forward
// gate so any future agency that's manually flagged gets the same default
// without needing a code change. Mixed-mode agencies (Agency.modeProfile =
// "mixed", e.g. Danny Bailey) still get the progressor default because the
// legacy-name match wins over their modeProfile.

const LEGACY_PROGRESSOR_AGENCIES: ReadonlyArray<string> = [
  "Meldone Estates",
  "Oplah Ltd",
  "Akeman Residential",
  "Via Properties",
  "Danny Bailey • A Bespoke & Personal Estate Agent",
];

// Normalise a name for matching: lowercase, strip every non-alphanumeric
// character (bullets, punctuation, extra spaces) to a single space. So a stray
// "•" / "&" / punctuation or spacing drift in the stored name no longer flips an
// agency out of the legacy set — the specific fragility the 24h audit flagged.
function normName(n: string | null | undefined): string {
  return (n ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();
}

const LEGACY_NORM = new Set(LEGACY_PROGRESSOR_AGENCIES.map(normName));

// Stable key: an explicit allowlist of the legacy agencies' IDs, configured per
// environment (LEGACY_TSP_AGENCY_IDS, comma-separated — set in Vercel for staging
// + prod). An ID never changes on rename, so when this is populated it is the
// authoritative gate. Until it's set we fall back to the normalised-name /
// modeProfile derivation below, so behaviour is unchanged out of the box.
const LEGACY_TSP_AGENCY_IDS = new Set(
  (process.env.LEGACY_TSP_AGENCY_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean),
);

export function deriveDefaultProgressedBy(
  agencyName: string | null | undefined,
  modeProfile: string | null | undefined,
): "agent" | "progressor" {
  if (agencyName && LEGACY_NORM.has(normName(agencyName))) {
    return "progressor";
  }
  if (modeProfile === "progressor_managed") {
    return "progressor";
  }
  return "agent";
}

// The single, canonical gate for "may this agency send sales to TSP's own team?".
// Use this EVERYWHERE the "Send to us" option is offered or enforced (the new-sale
// form, the create server action, the handover action + its file-page pill) so the
// UI and the server never disagree. Prefers the stable ID allowlist; falls back to
// the (now robustly-normalised) name / modeProfile derivation.
export function agencyOutsourcesToTsp(
  agency: { id?: string | null; name?: string | null; modeProfile?: string | null } | null | undefined,
): boolean {
  if (!agency) return false;
  if (LEGACY_TSP_AGENCY_IDS.size && agency.id) return LEGACY_TSP_AGENCY_IDS.has(agency.id);
  return deriveDefaultProgressedBy(agency.name, agency.modeProfile) === "progressor";
}
