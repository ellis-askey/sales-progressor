// File-detail — Steps + Activity tab (route segment). Renders only when open.
// Steps and the activity log are one surface now: Steps at ~60%, the activity
// feed as a ~40% column beside it from 1100px up, stacking BELOW Steps below
// that — so a laptop at 100% zoom gets the split while phones and smaller /
// portrait tablets (incl. iPad landscape at 1024) stay stacked. The Sale-health
// sidebar is suppressed on this tab by FileTabsChrome, so the pair runs full
// width.
// Nothing inside either panel changed — this is pure relocation (founder,
// 2026-11-17). The standalone /activity route redirects here.
import { loadFilePageContext } from "@/lib/services/file-page-context";
import { StepsPanel } from "@/components/transaction/StepsPanel";
import { ActivityPanel } from "@/components/transaction/ActivityPanel";
import { buildPartyNameContext } from "@/lib/milestones/step-name";
import { TabEnter } from "@/components/transaction/TabEnter";
import { ScrollFade } from "@/components/ui/ScrollFade";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import { getMyBillingAdjustments } from "@/app/actions/billing-adjustments-agency";
import { BillingAdjustmentStatus } from "@/components/billing/BillingAdjustmentStatus";

export const unstable_dynamicStaleTime = 300;

// Exchange/completion is confirmed on this tab. That confirm reconciles the
// outstanding late-stage steps and completes BOTH sides of the pair inside one
// DB transaction, budgeted up to ~40s (timeout 30s + up to 10s to acquire a
// pooled connection — app/actions/milestones.ts). Vercel's default function
// limit (~15s) killed the request mid-write, which the progressor saw as a
// freeze. Give the route headroom to match that budget — same fix the new-sale
// route uses (app/agent/transactions/new/page.tsx).
export const maxDuration = 60;

export default async function StepsTabPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { session, transaction, isInternalStaff, isProgressor, isAdminRole } = await loadFilePageContext(id);
  // Real party names for the Steps-tab labels (firm + seller/buyer names, titles
  // stripped, active buyer round only). Falls back to generic wording per slot.
  const partyNames = buildPartyNameContext(
    transaction.contacts,
    transaction.vendorSolicitorFirm?.name ?? null,
    transaction.purchaserSolicitorFirm?.name ?? null,
    transaction.activeBuyerRound?.id ?? null,
  );
  // Progression-business members can mark a note private to their team. They can
  // only ever reach their own business's files, so membership + flag is enough;
  // createCommunicationRecord re-checks the business scope as the boundary.
  const canMarkPrivate = progressionBusinessesEnabled() && !!session.user.progressionBusinessId;

  // D-8 Slice B: any exchange-reversal billing adjustment on THIS sale, for the agency it belongs to
  // (agency-scoped read; returns [] for internal staff, so nothing renders for them). The agency sees
  // where the request stands and can respond when TSP has asked for more information.
  const billingAdjustments = await getMyBillingAdjustments(transaction.id);

  return (
    <TabEnter stage>
      <div className="flex flex-col min-[1100px]:flex-row gap-4 min-[1100px]:gap-5 min-[1100px]:items-start">
        <div className="min-w-0 min-[1100px]:flex-[3]">
          <BillingAdjustmentStatus rows={billingAdjustments} />
          <StepsPanel
            transactionId={transaction.id}
            agencyId={session.user.agencyId}
            userId={session.user.id}
            purchaseType={transaction.purchaseType ?? null}
            buyerNames={transaction.contacts.filter((c) => c.roleType === "purchaser").map((c) => c.name)}
            partyNames={partyNames}
          />
        </div>
        <div className="min-w-0 min-[1100px]:flex-[2]">
          {/* Cap the activity log on the split view: it no longer runs the whole
              page down. It sticks beside the steps and scrolls inside its own
              viewport-height box. Only at ≥1100px (where the split exists); below
              that it stacks under Steps and flows naturally. */}
          {/* pt-3 / px-2 give the filter bar's soft glass shadow room inside the
              scroll box — overflow-y-auto would otherwise clip it at the top and
              sides. */}
          {/* Soft top/bottom fade on the desktop activity scroll column so the
              feed dissolves into the page instead of a hard cut (critique #292).
              The fade only shows at >=1100px where this is a scroll box. */}
          <ScrollFade className="min-[1100px]:sticky min-[1100px]:top-4 min-[1100px]:max-h-[calc(100vh-7rem)] min-[1100px]:overflow-y-auto min-[1100px]:pt-3 min-[1100px]:px-2">
            <ActivityPanel
              transactionId={transaction.id}
              agencyId={session.user.agencyId}
              isInternalStaff={isInternalStaff}
              isProgressor={isProgressor}
              isAdminRole={isAdminRole}
              canMarkPrivate={canMarkPrivate}
              currentUserId={session.user.id}
              currentUserName={session.user.name ?? ""}
              currentUserRole={session.user.role ?? ""}
              contacts={transaction.contacts}
              vendorSolicitor={transaction.vendorSolicitorContact ?? null}
              purchaserSolicitor={transaction.purchaserSolicitorContact ?? null}
            />
          </ScrollFade>
        </div>
      </div>
    </TabEnter>
  );
}
