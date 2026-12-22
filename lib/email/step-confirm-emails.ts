// Single policy for whether a buyer/seller "step confirmed" update email may send
// for a given file. Consulted by EVERY send path so the agency-wide master and the
// per-file master are enforced identically everywhere (no drift between senders).
//
//   - agency.stepConfirmEmailsEnabled === false  -> hard off for the whole agency
//     (a director's switch on the Automated chasing page). Wins over everything.
//   - transaction.suppressPortalConfirmEmails    -> the per-file master (internal
//     staff + self-managed directors) pauses this one file.
//
// Per-contact pauses (Contact.stepConfirmPausedAt) are layered ON TOP by the
// callers that iterate individual recipients — this helper is the FILE-WIDE gate
// only. Select `agency: { select: { stepConfirmEmailsEnabled: true } }` alongside
// `suppressPortalConfirmEmails` wherever this is used.
export function stepConfirmFileEmailsAllowed(tx: {
  suppressPortalConfirmEmails: boolean;
  agency: { stepConfirmEmailsEnabled: boolean } | null;
}): boolean {
  if (tx.agency?.stepConfirmEmailsEnabled === false) return false;
  return !tx.suppressPortalConfirmEmails;
}
