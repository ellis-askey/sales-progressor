import { createHash } from "node:crypto";

// Bind a self-test to the original workspace and email without keeping another
// copy of the address in preferences. This is not proof of mailbox ownership.
export function signupAddressKey(workspace: string, email: string) {
  return createHash("sha256").update(workspace + ":" + email.trim().toLowerCase()).digest("hex");
}
