// Supply the Services ID and a current Apple-signed client secret on the server only.
export const appleEnabled = Boolean(
  process.env.APPLE_CLIENT_ID?.trim() && process.env.APPLE_CLIENT_SECRET?.trim(),
);
export function isRelay(email: string) {
  return /@privaterelay\.appleid\.com$/i.test(email.trim());
}
