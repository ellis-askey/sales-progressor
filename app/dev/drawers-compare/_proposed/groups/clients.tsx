// Proposed GlassDrawer impls — "clients" group (clients / people / business /
// whatsapp). Each entry mirrors the matching /dev/sheets fixture exactly and
// adds `glass` so the production component renders its forward GlassDrawer
// variant (critique #271). Default (glass=false) production is untouched.

import type { ProposedEntry } from "../types";
import { ClientsWorkspace } from "@/components/progression/ClientsWorkspace";
import { ClientPeople } from "@/components/progression/ClientPeople";
import { BusinessTeamView } from "@/components/progression/BusinessTeamView";
import { WhatsappGroupModal } from "@/components/contacts/WhatsappGroupModal";
import { DEMO_TX_ID, ADDRESS, NAME, LONG_NAME, EMAIL, LONG_EMAIL, DATE_PAST } from "@/app/dev/sheets/_registry/fixtures";
import type {
  ClientsOverview,
  OutgoingConnectionRequest,
  AgencyPerson,
  RemovedPerson,
  BusinessTeamMember,
} from "@/lib/services/progression-clients";

// Local copies of the non-exported /dev/sheets fixtures (modals.tsx keeps these
// private, and the spec forbids editing that file), so this group fragment is
// self-contained. Replicated verbatim from app/dev/sheets/_registry/modals.tsx.
const CLIENTS_OVERVIEW: ClientsOverview = {
  business: { name: "Harbour & Co Sale Progression", shortName: "Harbour & Co" },
  totals: { agencies: 2, activeSales: 14, pipelinePence: 123400000, exchangedThisMonth: 3 },
  clients: [
    { linkId: "demo-cl-1", agencyId: "demo-agency-1", name: "Hartwell & Co Estate Agents", contact: NAME, email: EMAIL, pending: false, logoUrl: null, tileColor: null, people: 4, active: 9, pipelinePence: 89200000, exchanged: 2, status: "active", removed: false },
    { linkId: "demo-cl-2", agencyId: "demo-agency-2", name: "Featherstonehaugh & Worthington-Smythe Residential Sales and Lettings", contact: "Jordan Blake", email: null, pending: true, logoUrl: null, tileColor: null, people: 1, active: 5, pipelinePence: 34200000, exchanged: 1, status: "invite", removed: false },
    { linkId: "demo-cl-3", agencyId: "demo-agency-3", name: "Beckside Homes", contact: "Sam Rai", email: null, pending: false, logoUrl: null, tileColor: null, people: 0, active: 0, pipelinePence: 0, exchanged: 0, status: "removed", removed: true },
  ],
};

const CLIENT_REQUESTS: OutgoingConnectionRequest[] = [
  { id: "demo-req-1", agencyId: "demo-agency-4", agencyName: "Oak & Key", createdAt: new Date(DATE_PAST) },
];

const CLIENT_PEOPLE: AgencyPerson[] = [
  { id: "demo-p-1", name: NAME, email: EMAIL, role: "director", pending: false, image: null, canViewAll: true, inviteExpiresAt: null, lastLoginAt: Date.now() - 2 * 86400000 },
  { id: "demo-p-2", name: "Jordan Blake", email: "jordan@hartwell.co.uk", role: "negotiator", pending: false, image: null, canViewAll: false, inviteExpiresAt: null, lastLoginAt: Date.now() - 16 * 86400000 },
  { id: "demo-p-3", name: LONG_NAME, email: LONG_EMAIL, role: "negotiator", pending: true, image: null, canViewAll: true, inviteExpiresAt: Date.now() + 5 * 86400000, lastLoginAt: null },
];

const CLIENT_PEOPLE_REMOVED: RemovedPerson[] = [
  { id: "demo-p-4", name: "Sam Rai", email: "sam@hartwell.co.uk", image: null },
];

const BUSINESS_TEAM: BusinessTeamMember[] = [
  { id: "demo-m-1", name: NAME, email: "priya@harbourprogression.co.uk", role: "owner", canViewAllFiles: true, isYou: true, pending: false, removed: false, image: null, imageFocusX: 50, imageFocusY: 50 },
  { id: "demo-m-2", name: "Jordan Blake", email: "jordan@harbourprogression.co.uk", role: "progressor", canViewAllFiles: false, isYou: false, pending: false, removed: false, image: null, imageFocusX: 50, imageFocusY: 50 },
  { id: "demo-m-3", name: LONG_NAME, email: LONG_EMAIL, role: "progressor", canViewAllFiles: true, isYou: false, pending: true, removed: false, image: null, imageFocusX: 50, imageFocusY: 50 },
  { id: "demo-m-4", name: "Sam Rai", email: "sam@harbourprogression.co.uk", role: "progressor", canViewAllFiles: false, isYou: false, pending: false, removed: true, image: null, imageFocusX: 50, imageFocusY: 50 },
];

export const GROUP_CLIENTS: Record<string, ProposedEntry> = {
  "modal-clients-workspace": {
    version: 1,
    width: 512,
    differences: [
      "Coral SheetBand header -> frosted GlassDrawer header on BOTH embedded modals; the add-client UserPlus icon and the business-settings Gear icon are dropped (no header icon slot)",
      "Add-client modal keeps its lg width (512); business-settings modal keeps its md width (448)",
      "Footer buttons unchanged (Cancel + primary), wrapped in a flex row matching the modal footer (justify flex-end, gap 8)",
      "zLayer escalated preserved on both; body + copy + two-route choices + form logic unchanged",
    ],
    render: () => (
      <div style={{ maxWidth: 1000, margin: "40px auto 0" }}>
        <ClientsWorkspace data={CLIENTS_OVERVIEW} pendingRequests={CLIENT_REQUESTS} glass />
      </div>
    ),
  },
  "modal-client-people": {
    version: 1,
    differences: [
      "Coral SheetBand header -> frosted GlassDrawer header on both the invite and the edit modal; the UserPlus header icon is dropped",
      "Width left at the GlassDrawer modal default (manifest width is default); legacy was md (448)",
      "Footer buttons unchanged (Cancel + primary), wrapped in a flex row (justify flex-end, gap 8); zLayer escalated preserved",
      "Row menu, make-main-contact, remove and cancel still use window.confirm (not modals), unchanged",
    ],
    render: () => (
      <div style={{ maxWidth: 760, margin: "60px auto 0" }}>
        <ClientPeople agencyId="demo-agency-1" agencyName="Hartwell & Co" people={CLIENT_PEOPLE} removed={CLIENT_PEOPLE_REMOVED} glass />
      </div>
    ),
  },
  "modal-business-team-invite": {
    version: 1,
    differences: [
      "Bespoke bt-cf portal overlay -> frosted GlassDrawer; the UserPlus confirm icon is dropped (no header icon slot)",
      "Title moves into the GlassDrawer header; the coral name emphasis (.nm) is preserved via a .gdw-title .nm rule",
      "+£39/mo cost block and both buttons (Cancel + Send invite) unchanged; footer wrapped in a flex row (gap 10) to match bt-cf-actions",
      "Width left at the GlassDrawer modal default (manifest width is default); backdrop-dismiss still blocked while the invite is sending (dismissOnBackdrop={!pending}); zLayer default (legacy overlay z-index 200)",
    ],
    render: () => (
      <div style={{ maxWidth: 820, margin: "40px auto 0" }}>
        <BusinessTeamView team={BUSINESS_TEAM} glass />
      </div>
    ),
  },
  "modal-whatsapp-group": {
    version: 1,
    width: 512,
    differences: [
      "Coral SheetBand-style header (WhatsApp logo + title + address + side switch) -> frosted GlassDrawer header (title + address subtitle only); the WhatsApp logo icon is dropped",
      "JUDGEMENT: the seller/buyer side switch lived in the coral header, which GlassDrawer has no widget slot for; it moves to a segmented control at the TOP OF THE BODY (first child), keeping the exact state and reset behaviour (setEditing(false) / clear link / clear error on switch)",
      "Body (invite + create stages) and the footer (access note + Done) unchanged; the Modal.Body gap:16 moves into the shared body wrapper so spacing holds under either shell",
      "Width preserved at 512 (legacy lg); zLayer default",
    ],
    render: (ctx) => (
      <WhatsappGroupModal
        open={ctx.open}
        onClose={ctx.onClose}
        transactionId={DEMO_TX_ID}
        address={ADDRESS}
        contacts={[
          { id: "demo-c1", name: NAME, phone: "07700 900111", roleType: "vendor" },
          { id: "demo-c2", name: "Tom Whitfield", phone: "07700 900222", roleType: "purchaser" },
          { id: "demo-c3", name: "Rebecca Whitfield", phone: null, roleType: "purchaser" },
        ]}
        sellerUrl={ctx.stateId === "linked" ? "https://chat.whatsapp.com/DemoInviteCode123" : null}
        buyerUrl={null}
        glass
      />
    ),
  },
};
