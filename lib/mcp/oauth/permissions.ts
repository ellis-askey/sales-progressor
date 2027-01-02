// Do not infer write access from the client's name, role or tool hints.
export const READ = "sales:read";
export const WRITE = "sales:write";
export const PERSONAL = "personal:settings";
export const BUSINESS = "business:admin";
export const SUPPORT = "support:messages";
export const OPTIONAL_SCOPES = [PERSONAL, BUSINESS, SUPPORT];
export const SUPPORTED_SCOPES = [READ, WRITE, ...OPTIONAL_SCOPES];
export const accountActions: Readonly<Record<string, string>> = {
  change_sale_draft: PERSONAL, read_draft_memo: PERSONAL, change_personal_settings: PERSONAL, change_business_settings: BUSINESS, manage_support: SUPPORT,
  read_support_attachment: SUPPORT,
};
export const accountReads: Readonly<Record<string, string>> = {
  get_sale_drafts: PERSONAL, get_personal_settings: PERSONAL, get_billing: BUSINESS, get_business_settings: BUSINESS, get_support: SUPPORT,
};
export function accountPermission(name: string): string | undefined {
  if (Object.hasOwn(accountReads, name)) return accountReads[name];
  const action = name.replace(/^preview_/, "");
  return Object.hasOwn(accountActions, action) ? accountActions[action] : undefined;
}

export interface Membership {
  role: string;
  agencyId: string | null;
  progressionBusinessId: string | null;
  progressionBusinessRole: string | null;
}

// A reconnect is required to use a different role or organisation. Never infer
// administration from wider file visibility or a sales write grant.
// Reconnect when the account consent text introduces new data. Sales-only
// grants do not carry this binding and keep their original permissions.
const CONSENT_VERSION = 24;
export function membershipKey(user: Membership) {
  if (user.agencyId && !user.progressionBusinessId && ["director","negotiator"].includes(user.role)) {
    // Existing directors must opt back in before sharing removed members or contact details.
    return JSON.stringify(["agency", user.agencyId, user.role, user.role === "director" ? `${CONSENT_VERSION}:team` : CONSENT_VERSION]);
  }
  if (user.role === "sales_progressor" && user.progressionBusinessId && !user.agencyId &&
      (user.progressionBusinessRole === "owner" || user.progressionBusinessRole === "progressor")) {
    return JSON.stringify(["business", user.progressionBusinessId, user.progressionBusinessRole,
      user.progressionBusinessRole === "owner" ? `${CONSENT_VERSION}:seats` : CONSENT_VERSION]);
  }
  return null;
}

export function offeredOptions(scopes: string[], member: Membership) {
  if (!membershipKey(member)) return [];
  return OPTIONAL_SCOPES.filter(key => scopes.includes(key) && (key !== BUSINESS ||
    member.role === "director" || (member.role === "sales_progressor" && member.progressionBusinessRole === "owner")));
}

export function consentedScopes(request: string[], selected: string[], user?: Membership) {
  const offered = user ? offeredOptions(request, user) : [];
  if (!validPermissions(request) || new Set(selected).size !== selected.length ||
      selected.some(key => !offered.includes(key))) throw new Error("Invalid permission selection");
  return request.filter(key => key === READ || key === WRITE || selected.includes(key));
}

export function validPermissions(scopes: string[]) {
  return scopes.includes(READ) && scopes.every(scope => SUPPORTED_SCOPES.includes(scope));
}

export function samePermissions(granted: string[], requested: string[]) {
  return validPermissions(granted) && validPermissions(requested) &&
    SUPPORTED_SCOPES.every(scope => granted.includes(scope) === requested.includes(scope));
}

export function pilotRole(role: string) {
  return role === "director" || role === "negotiator" || role === "sales_progressor";
}
