// Only return to a read-only MCP review GET. Each route rechecks the signed-in
// account and validates its own request. No approval is carried through login.
export function reviewDestination(input?: string | string[]): string | null {
  if (typeof input !== "string" || /[\\#\u0000-\u001f\u007f]/.test(input)) return null;
  const separator = input.indexOf("?");
  if (separator < 0) return null;
  const path = input.slice(0, separator);
  const params = new URLSearchParams(input.slice(separator + 1));
  if (path === "/confirm-action") {
    return params.size === 1 && params.get("ref")?.trim() ? input : null;
  }
  if (path !== "/api/mcp/oauth/authorize" || params.get("response_type") !== "code") return null;
  const required = ["response_type", "client_id", "redirect_uri", "code_challenge", "code_challenge_method"];
  if (!required.every(key => params.get(key)?.trim())) return null;
  if (new Set(params.keys()).size !== params.size) return null;
  return input;
}
