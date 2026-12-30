// Do not infer write access from the client's name, role or tool hints.
export const READ = "sales:read";
export const WRITE = "sales:write";
export const SUPPORTED_SCOPES = [READ, WRITE];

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
