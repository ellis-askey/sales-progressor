// The gate for TSP's own "send to us" relationship.
//
// TSP's in-house progression team isn't modelled as a marketplace progression
// business you connect to — it's the platform default. So "which agencies may
// hand sales to us / default to us" is a per-agency flag, Agency.connectedToTsp,
// toggled in the Command Centre. This replaced the old hardcoded agency-name list
// (fragile to renames) + the progressor_managed heuristic (too broad — it also
// matched external-progressor clients). External-progressor agencies route through
// their own marketplace connection (invitingProgressor / agencyProgressors); they
// never use this flag.

// The single, canonical gate for "may this agency send sales to TSP's own team
// (and default to us)?". Use this EVERYWHERE the "Send to us" option is offered or
// enforced — the new-sale form, the create server action, the handover action + its
// file-page pill — so the UI and the server never disagree.
export function agencyOutsourcesToTsp(
  agency: { connectedToTsp?: boolean | null } | null | undefined,
): boolean {
  return !!agency?.connectedToTsp;
}
