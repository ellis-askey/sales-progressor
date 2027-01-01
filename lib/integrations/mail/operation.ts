import "server-only";
import type { AccessScope } from "@/lib/security/access-scope";

// Optional constraints for an explicitly reviewed manual sync. Interactive
// and scheduled TSP syncs continue to derive their own scope from the session.
export type FilingControl = {
  scope: AccessScope;
  authorize: (transactions: string[]) => Promise<void>;
};
export class FilingAccessChanged extends Error {
  constructor() { super("Mailbox access changed."); }
}
