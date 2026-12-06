// Proposed GlassDrawer impls — "account" group (account shell / member / bring-in
// / danger-zone / reassign). Mirrors the matching /dev/sheets fixtures exactly,
// adding `glass` so each production component renders its forward GlassDrawer
// variant. Nothing here is wired into production; only this dev workspace passes
// `glass`.
import type { ProposedEntry } from "../types";
import { AccountDrawer } from "@/components/account/chrome/AccountDrawer";
import { MemberManageDrawer, type ManageableMember } from "@/components/account/v2/MemberManageDrawer";
import { BringInSaleDrawer } from "@/components/progression/BringInSaleDrawer";
import type { MilestoneDefinitionLite } from "@/components/milestones/ReconcileMilestonePicker";
import { AccountDangerZonePlain } from "@/components/account/v2/AccountDangerZonePlain";
import { ReassignOwnerControl } from "@/components/transaction/ReassignOwnerControl";
import type { AssignableAgent } from "@/lib/services/agency-team";
import { DEMO_TX_ID, NAME, EMAIL, SHORT_NOTE, LONG_NAME, LONG_EMAIL } from "@/app/dev/sheets/_registry/fixtures";

// Local fixtures replicating the non-exported consts in app/dev/sheets/_registry
// (MEMBER / MEMBER_LONG / BRING_IN_DEFS in drawers.tsx, ASSIGNABLE_AGENTS in
// modals.tsx) so this fragment stays self-contained without editing the sheets
// registry. Kept value-for-value identical to the sheets side.
const MEMBER: ManageableMember = {
  id: "demo-member",
  name: NAME,
  email: "priya@brightmove.co.uk",
  jobTitle: "Sales Negotiator",
  directMobile: "07700 900555",
  image: null,
};

const MEMBER_LONG: ManageableMember = {
  id: "demo-member-long",
  name: LONG_NAME,
  email: LONG_EMAIL,
  jobTitle: "Senior Residential Sales & Lettings Progression Coordinator",
  directMobile: "07700 900666",
  image: null,
};

const BRING_IN_DEFS: MilestoneDefinitionLite[] = [
  { id: "demo-md-vm1", code: "VM1", name: "Instruct your solicitor", side: "vendor", orderIndex: 0, blocksExchange: false },
  { id: "demo-md-vm2", code: "VM2", name: "Receive memorandum of sale", side: "vendor", orderIndex: 1, blocksExchange: false },
  { id: "demo-md-vm3", code: "VM3", name: "Receive welcome pack from solicitor", side: "vendor", orderIndex: 2, blocksExchange: false },
  { id: "demo-md-vm4", code: "VM4", name: "Complete ID & AML checks", side: "vendor", orderIndex: 3, blocksExchange: false },
  { id: "demo-md-vm5", code: "VM5", name: "Receive property information forms", side: "vendor", orderIndex: 4, blocksExchange: false },
  { id: "demo-md-vm6", code: "VM6", name: "Return completed property forms", side: "vendor", orderIndex: 5, blocksExchange: false },
  { id: "demo-md-vm7", code: "VM7", name: "Draft contract pack issued", side: "vendor", orderIndex: 6, blocksExchange: true },
  { id: "demo-md-vm8", code: "VM8", name: "Management pack requested", side: "vendor", orderIndex: 7, blocksExchange: false },
  { id: "demo-md-vm9", code: "VM9", name: "Management pack received", side: "vendor", orderIndex: 8, blocksExchange: false },
  { id: "demo-md-vm10", code: "VM10", name: "Initial enquiries received", side: "vendor", orderIndex: 9, blocksExchange: false },
  { id: "demo-md-vm16", code: "VM16", name: "Contract documents issued to you", side: "vendor", orderIndex: 10, blocksExchange: true },
  { id: "demo-md-vm18", code: "VM18", name: "Solicitor confirms ready to exchange", side: "vendor", orderIndex: 11, blocksExchange: true },
  { id: "demo-md-pm1", code: "PM1", name: "Instruct your solicitor", side: "purchaser", orderIndex: 0, blocksExchange: false },
  { id: "demo-md-pm3", code: "PM3", name: "Complete ID & AML checks", side: "purchaser", orderIndex: 1, blocksExchange: false },
  { id: "demo-md-pm4", code: "PM4", name: "Pay money on account to solicitor", side: "purchaser", orderIndex: 2, blocksExchange: false },
  { id: "demo-md-pm5", code: "PM5", name: "Submit mortgage application", side: "purchaser", orderIndex: 3, blocksExchange: false },
  { id: "demo-md-pm6", code: "PM6", name: "Lender valuation booked", side: "purchaser", orderIndex: 4, blocksExchange: false },
  { id: "demo-md-pm8", code: "PM8", name: "Searches ordered", side: "purchaser", orderIndex: 5, blocksExchange: false },
  { id: "demo-md-pm11", code: "PM11", name: "Mortgage offer received", side: "purchaser", orderIndex: 6, blocksExchange: true },
  { id: "demo-md-pm13", code: "PM13", name: "Search results received", side: "purchaser", orderIndex: 7, blocksExchange: false },
  { id: "demo-md-pm24", code: "PM24", name: "Transfer the deposit", side: "purchaser", orderIndex: 8, blocksExchange: true },
  { id: "demo-md-pm25", code: "PM25", name: "Solicitor confirms ready to exchange", side: "purchaser", orderIndex: 9, blocksExchange: true },
];

const ASSIGNABLE_AGENTS: AssignableAgent[] = [
  { id: "demo-user-1", name: NAME, email: "priya@hartwell.co.uk", role: "director" },
  { id: "demo-user-2", name: "Jordan Blake", email: "jordan@hartwell.co.uk", role: "negotiator" },
  { id: "demo-user-3", name: LONG_NAME, email: LONG_EMAIL, role: "negotiator" },
];

export const GROUP_ACCOUNT: Record<string, ProposedEntry> = {
  "drawer-account-shell": {
    version: 1,
    width: 520,
    differences: [
      "Light SheetBand header (coral band, white close) -> frosted GlassDrawer header with the coral underline; this generic shell moves from a light-register header to the forward glass header (visible change, flagged for review)",
      "Kicker 'Account' dropped (GlassDrawer header has no kicker slot); title + optional subtitle pass through unchanged",
      "Body (children) + width preserved at 520; ScrollFade body padding gives way to the GlassDrawer body scroll + fades",
    ],
    render: (ctx) => (
      <AccountDrawer
        open={ctx.open}
        onClose={ctx.onClose}
        glass
        title="Edit welcome email"
        subtitle={ctx.stateId === "with-subtitle" ? "Shown to buyers and sellers when a sale starts." : undefined}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div>
            <label style={{ display: "block", fontSize: 10, color: "#6b7280", textTransform: "uppercase", letterSpacing: 0.7, fontWeight: 500, marginBottom: 5 }}>
              Subject line
            </label>
            <input
              className="account-input"
              defaultValue="Welcome to your sale"
              style={{ width: "100%", padding: "10px 12px", fontSize: 13.5, color: "#111827", background: "#fff", border: "0.5px solid rgba(0,0,0,0.16)", borderRadius: 8, outline: "none" }}
            />
          </div>
          <div>
            <label style={{ display: "block", fontSize: 10, color: "#6b7280", textTransform: "uppercase", letterSpacing: 0.7, fontWeight: 500, marginBottom: 5 }}>
              Body
            </label>
            <textarea
              className="account-input"
              rows={6}
              defaultValue={SHORT_NOTE}
              style={{ width: "100%", padding: "10px 12px", fontSize: 13.5, color: "#111827", background: "#fff", border: "0.5px solid rgba(0,0,0,0.16)", borderRadius: 8, outline: "none", resize: "vertical" }}
            />
          </div>
        </div>
      </AccountDrawer>
    ),
  },

  "drawer-member-manage": {
    version: 1,
    width: 520,
    differences: [
      "Built on AccountDrawer; `glass` threads to that shared shell, so the same frosted header + coral underline replaces the light SheetBand header (kicker 'Account' dropped)",
      "Identity block, profile fields, photo controls and the pinned Cancel / Save footer are unchanged (footer stays inside the body, pinned via marginTop:auto); width preserved at 520",
    ],
    render: (ctx) => (
      <MemberManageDrawer
        member={ctx.stateId === "long-values" ? MEMBER_LONG : MEMBER}
        onClose={ctx.onClose}
        onSaved={ctx.onClose}
        glass
      />
    ),
  },

  "drawer-bring-in-sale": {
    version: 1,
    width: 480,
    differences: [
      "Self-owned scrim + bespoke coral-gradient header -> frosted GlassDrawer side panel; the header title stays, its subtitle moves to the GlassDrawer subtitle slot, the gradient band + white X are dropped",
      "Body (green no-charge note, countdown pill, address / price / tenure / purchase-type fields, reconciliation picker) and the Cancel / Bring in sale footer are unchanged; footer wrapped in a flex div (gap 11) to match .bis-foot",
      "The component's <style> block is lifted to a shared const rendered by both shells, so the legacy output is identical and the glass body inherits the same .bis-* classes",
      "dismissOnBackdrop={!submitting} mirrors the legacy scrim guard; width preserved at 480",
    ],
    render: (ctx) => (
      <BringInSaleDrawer
        agencyId="demo-agency-0000"
        milestoneDefinitions={BRING_IN_DEFS}
        hoursLeft={ctx.stateId === "window-closing" ? 2 : 41}
        onClose={ctx.onClose}
        glass
      />
    ),
  },

  "modal-account-danger-zone": {
    version: 1,
    width: 440,
    differences: [
      "The export / delete rows are unchanged; only the delete-confirmation modal gains the glass variant",
      "Light SheetBand header (kicker 'Account', title 'Delete account') -> frosted GlassDrawer modal header; kicker dropped, title preserved",
      "Confirm-email body + Cancel / Delete permanently footer unchanged (footer moves to the GlassDrawer footer slot); dismissOnBackdrop={!isPending} mirrors the legacy guard; width preserved at 440",
      "zLayer: legacy modal z-index 200 -> GlassDrawer default tier (210), the nearest tier",
    ],
    render: () => (
      <div style={{ maxWidth: 560, margin: "100px auto 0" }}>
        <AccountDangerZonePlain userEmail={EMAIL} glass />
      </div>
    ),
  },

  "modal-reassign-owner": {
    version: 1,
    differences: [
      "Embedded control: the 'Reassign' link is unchanged; the modal it opens gains the glass variant, with `glass` threaded through to GlassDrawer",
      "Bespoke hand-rolled centre card (rao-card) -> frosted GlassDrawer modal; the h3 title + its paragraph move to the GlassDrawer title + subtitle slots",
      "AgentPicker body + Cancel / Reassign footer unchanged; footer wrapped in a flex div (justify flex-end, gap 8) to match .rao-actions; dismissOnBackdrop={!isPending} mirrors the legacy guard",
      "JUDGEMENT: legacy modal z-index 1000 has no exact GlassDrawer tier (210 / 1500 / 2000); mapped to escalated (1500) to keep it above the filtered-glass file hero it was raised over. Default width (no override).",
    ],
    render: (ctx) => (
      <div style={{ display: "flex", justifyContent: "center", paddingTop: 120 }}>
        <ReassignOwnerControl
          transactionId={DEMO_TX_ID}
          currentAgentUserId={ctx.stateId === "unassigned" ? null : "demo-user-1"}
          currentAgentName={ctx.stateId === "unassigned" ? null : NAME}
          currentUserId="demo-user-2"
          assignableAgents={ASSIGNABLE_AGENTS}
          glass
        />
      </div>
    ),
  },
};
