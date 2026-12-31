import "server-only";
import { renderEditedEmailHtml } from "@/lib/email/milestone-digest";
import { agencyLogoBand } from "@/lib/email/agency-logo-band";
import { renderEditedChaseEmailHtml } from "@/lib/email/client-chase-digest";
import type { StudioTheme } from "@/lib/email/email-theme-studio";
import { resolveAgencySenderForTransaction } from "@/lib/email/agency-sender";
import { resolveEmailTheme } from "@/lib/email/brand-theme";

// Rebuild the branded HTML shell around an edited subject/body — the SAME
// render the real send uses, so a preview matches what ships. Returns null for
// older rows that lack the stored shell ingredients (they keep their original
// html on save).
export async function rebuildEmailHtml(
  email: { emailType: string; payload: unknown; recipientContact: { propertyTransactionId: string | null } | null },
  agencyId: string,
  subject: string,
  text: string,
): Promise<string | null> {
  const currentPayload = (email.payload ?? {}) as Record<string, unknown>;
  // Brand theme (agency colours; coral default) so the rebuilt shell matches
  // what actually sends — resolved from the file it belongs to.
  const rebuildTxId = email.recipientContact?.propertyTransactionId ?? null;
  const rebuildTheme = rebuildTxId
    ? (await resolveAgencySenderForTransaction(rebuildTxId)).theme ?? resolveEmailTheme(null)
    : resolveEmailTheme(null);
  if (email.emailType === "MILESTONE_CONFIRMATION") {
    const address = typeof currentPayload.address === "string" ? currentPayload.address : null;
    const portalUrl = typeof currentPayload.portalUrl === "string" ? currentPayload.portalUrl : null;
    if (address && portalUrl) {
      return renderEditedEmailHtml({
        address,
        heading: subject,
        text,
        portalUrl,
        logoBand: await agencyLogoBand(agencyId),
        theme: rebuildTheme,
      });
    }
  } else if (email.emailType === "CLIENT_CHASE") {
    const agencyName = typeof currentPayload.agencyName === "string" ? currentPayload.agencyName : null;
    const respondUrl = typeof currentPayload.respondUrl === "string" ? currentPayload.respondUrl : null;
    const pauseUrl = typeof currentPayload.pauseUrl === "string" ? currentPayload.pauseUrl : null;
    const unsubscribeUrl = typeof currentPayload.unsubscribeUrl === "string" ? currentPayload.unsubscribeUrl : null;
    // Studio theme ingredients stored at enqueue — present only for customised
    // agencies/businesses, so the edited chase re-renders through the studio shell.
    const pStudioTheme = (currentPayload.studioTheme && typeof currentPayload.studioTheme === "object") ? currentPayload.studioTheme as StudioTheme : undefined;
    const pIdentity = typeof currentPayload.identityName === "string" ? currentPayload.identityName : undefined;
    const pLogoUrl = typeof currentPayload.studioLogoUrl === "string" ? currentPayload.studioLogoUrl : undefined;
    const pTileColor = typeof currentPayload.studioTileColor === "string" ? currentPayload.studioTileColor : undefined;
    if (agencyName && respondUrl && pauseUrl && unsubscribeUrl) {
      return renderEditedChaseEmailHtml({
        agencyName,
        subject,
        text,
        respondUrl,
        pauseUrl,
        unsubscribeUrl,
        theme: rebuildTheme,
        studioTheme: pStudioTheme,
        identityName: pIdentity,
        logoUrl: pLogoUrl,
        tileColor: pTileColor,
      });
    }
  }
  return null;
}
