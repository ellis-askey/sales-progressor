// Agent file-detail — Overview tab (the file's index route).
//
// 2026-09-20 perf overhaul (Layer 1): the shell (hero, milestone strip, sidebar,
// tab bar, banners) now lives in layout.tsx and each tab is its own route
// segment. This file is just the Overview tab body. Opening a file renders the
// shell + this — nothing else fetches until another tab is clicked.

import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getAvatarPublicUrl } from "@/lib/supabase-storage";
import { loadFilePageContext } from "@/lib/services/file-page-context";
import { contactCalls, directEnabled } from "@/lib/services/appointments/direct";
import { getExperimentalAppearanceState } from "@/lib/agent/experimental-appearance";
import { OverviewPanel } from "@/components/transaction/OverviewPanel";
import { ClientMortgageExpiryCard } from "@/components/transaction/ClientMortgageExpiryCard";
import { TabEnter } from "@/components/transaction/TabEnter";
import { EnquiriesTriageList } from "@/components/enquiries/EnquiriesTriageList";
import { getAccessScope } from "@/lib/security/access-scope";
import { getOpenEnquiries } from "@/lib/services/enquiries";
import { getSignedUrlMap } from "@/lib/supabase-storage";

export const unstable_dynamicStaleTime = 300;

// The Overview tab hosts the "next step" confirm widget, which can confirm an
// exchange/completion. That confirm runs a heavy DB transaction budgeted up to
// ~40s; the Vercel default (~15s) killed it mid-write and read as a freeze.
// Match the budget — see app/agent/transactions/[id]/milestones/page.tsx.
export const maxDuration = 60;

// Legacy deep-links used ?tab=<key>. Tabs are now route segments, so bounce
// those to the segment; ?tab=overview (or none) stays here.
const TAB_SEGMENTS = new Set([
  "setup", "milestones", "chain", "reminders", "chase", "todos", "documents", "activity", "whatsapp",
]);

export default async function AgentTransactionOverviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ id }, { tab }] = await Promise.all([params, searchParams]);
  if (tab && TAB_SEGMENTS.has(tab)) {
    redirect(`/agent/transactions/${id}/${tab}`);
  }

  const ctx = await loadFilePageContext(id);
  const { session, transaction, isInternalStaff, isDirectorRole, isEllis } = ctx;

  // Current user's avatar for optimistic note rows — so a just-added note shows
  // their photo immediately (with the avatar's shimmer) rather than the SVG
  // fallback until refresh. Superadmins are masked to "the team" with no photo
  // server-side (comms.ts resolveCommActor), so mirror that: no photo here.
  // Parallel: the viewer's avatar + this file's open enquiry loop (for the
  // always-visible enquiries row, critique #295) + mailbox-connected flags.
  const scope = getAccessScope(session);
  const [me, enqRows, outlookCount, imapCount, appointments] = await Promise.all([
    session.user.role === "superadmin"
      ? Promise.resolve(null)
      : prisma.user.findUnique({ where: { id: session.user.id }, select: { image: true } }).catch(() => null),
    getOpenEnquiries(scope, { transactionId: id }).catch(() => []),
    prisma.outlookConnection.count({ where: { userId: session.user.id, needsReconnect: false } }).catch(() => 0),
    prisma.imapConnection.count({ where: { userId: session.user.id } }).catch(() => 0),
    directEnabled() ? getExperimentalAppearanceState(session).then(appearance =>
      appearance.enabled || appearance.coreUniversal ? contactCalls(prisma,session,id) : []).catch(() => []) : [],
  ]);
  const currentUserImage = getAvatarPublicUrl(me?.image);

  // Enquiries row (#295): the single open loop for this file, embedded above the
  // contacts. Empty → null slot → nothing renders (the file isn't at enquiries).
  const enqSigned = enqRows.length
    ? await getSignedUrlMap(enqRows.map((r) => r.photoStoragePath).filter((p): p is string => !!p)).catch(() => new Map<string, string>())
    : new Map<string, string>();
  const enquiriesSlot = enqRows.length
    ? <EnquiriesTriageList rows={enqRows} signedPhotos={Object.fromEntries(enqSigned)} emailConnected={outlookCount + imapCount > 0} embedded />
    : null;

  return (
    <TabEnter stage>
      <OverviewPanel
        transaction={transaction}
        appointments={appointments}
        agencyId={session.user.agencyId}
        isInternalStaff={isInternalStaff}
        allowIntroCall={isInternalStaff || transaction.serviceType === "self_managed"}
        isDirectorRole={isDirectorRole}
        currentUserId={session.user.id}
        currentUserRole={session.user.role}
        currentUserName={session.user.name ?? ""}
        currentUserImage={currentUserImage}
        recommendedFirms={null}
        isEllis={isEllis}
        viewerIsExternalProgressor={session.user.role === "sales_progressor" && !!session.user.progressionBusinessId}
        enquiriesSlot={enquiriesSlot}
      />
      <div className="mt-5">
        <ClientMortgageExpiryCard transactionId={transaction.id} />
      </div>
    </TabEnter>
  );
}
