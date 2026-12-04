import { notFound } from "next/navigation";
import { requireSession } from "@/lib/session";
import { getAccessScope } from "@/lib/security/access-scope";
import { prisma } from "@/lib/prisma";
import { getOpenEnquiries } from "@/lib/services/enquiries";
import { resolveAgentVisibility } from "@/lib/services/agent";
import { agencyUserHasSelfManagedFiles } from "@/lib/agent/self-managed-nav";
import { getSignedUrlMap } from "@/lib/supabase-storage";
import { PageHeader } from "@/components/layout/PageHeader";
import { EnquiriesTriageList } from "@/components/enquiries/EnquiriesTriageList";
import { EnquiriesEmptyState } from "@/components/enquiries/EnquiriesEmptyState";
import { BloomStage } from "@/components/agent/BloomStage";

// Enquiries triage. Internal staff plus customer agency staff (director /
// negotiator) who progress their own files. The read is agency-scoped via
// getAccessScope, so an agency user only ever sees their own agency's open
// loops (and an all-outsourced agency simply sees an empty list). The nav item
// mirrors this with the self-managed gate. See docs/active/enquiries-triage/00-spec.md.
export default async function EnquiriesPage() {
  const session = await requireSession();
  const role = session.user.role;
  if (!(role === "admin" || role === "sales_progressor" || role === "superadmin" || role === "director" || role === "negotiator")) {
    notFound();
  }

  // Critique #298: an agency with no self-managed files (outsources everything, or
  // brand new) gets the onboarding empty state — header hidden, the hero is the
  // page. It flips to the real triage once they have an in-house file. Non-agency
  // roles pass the helper and keep the real page.
  if (!(await agencyUserHasSelfManagedFiles(session.user.role, session.user.id, session.user.agencyId))) {
    return (
      <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>
        <PageHeader title="Enquiries" subtitle="See what's outstanding, who has it and what needs chasing." />
        <BloomStage>
          <div className="hub-content-pad" style={{ padding: "0 32px 24px" }}>
            <EnquiriesEmptyState hasSales={false} />
          </div>
        </BloomStage>
      </div>
    );
  }

  const scope = getAccessScope(session);
  // Honour the agency viewer's "All files / Just mine" toggle (bug: it was
  // ignored here — every director/negotiator saw the whole agency's enquiries
  // regardless of the toggle). "mine" → files they agreed/progress; a view
  // filter only. Internal staff are unaffected.
  const isAgencyUser = role === "director" || role === "negotiator";
  const mineOwnerUserId = isAgencyUser
    ? ((await resolveAgentVisibility(session.user.id, session.user.agencyId)).seeAll ? undefined : session.user.id)
    : undefined;
  // Is the current user's mailbox ingest connected? If so, their sent chase emails
  // are captured automatically, so the Email chip stays one-tap; if not, it opens
  // the logger so they can record the send themselves (critique #6).
  const [rows, outlookCount, imapCount] = await Promise.all([
    getOpenEnquiries(scope, { ownerUserId: mineOwnerUserId }),
    prisma.outlookConnection.count({ where: { userId: session.user.id, needsReconnect: false } }),
    prisma.imapConnection.count({ where: { userId: session.user.id } }),
  ]);
  const emailConnected = outlookCount + imapCount > 0;
  // When there are no open loops the list renders its OWN in-content empty state
  // (the stat cards + search stay, like To-Do) rather than the page re-showing the
  // big onboarding hero. The hero stays only for the genuine first-run case (no
  // self-managed files), handled above. Skip photo signing when nothing to show.
  const signed = rows.length
    ? await getSignedUrlMap(
        rows.map((r) => r.photoStoragePath).filter((p): p is string => !!p),
      ).catch(() => new Map<string, string>())
    : new Map<string, string>();

  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>
      <PageHeader title="Enquiries" subtitle="See what's outstanding, who has it and what needs chasing.">
      </PageHeader>
      <BloomStage>
      <div className="hub-content-pad" style={{ padding: "0 32px 24px" }}>
        <EnquiriesTriageList rows={rows} signedPhotos={Object.fromEntries(signed)} emailConnected={emailConnected} />
      </div>
      </BloomStage>
    </div>
  );
}

// Perceived-performance (2026-09-18): let the client router reuse this
// page for 5 minutes after a visit — moving around a working burst never
// re-renders a page you just saw. Per-page opt-in rather than a global
// staleTimes so buyer/seller portal navigation keeps its default
// always-fresh behaviour. Every mutation still purges this via its
// revalidatePath calls, and the "As of" button force-refreshes.
export const unstable_dynamicStaleTime = 300;
