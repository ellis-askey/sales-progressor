// Pilot contracts contain applicability and evidence only. Copy lives in HelpRevision.
import { workflows } from "./workflows";
export const people = {
  director: "Agency director", negotiator: "Negotiator",
  owner: "Progression business owner", member: "Progression team member",
} as const;
export type Person = keyof typeof people;
export const roles = Object.keys(people) as Person[];
export type Variant = "list" | "first";
type Part = { key: string; label: string; for?: Person[]; version?: Variant };
export interface Guide {
  id: string; area: string; path: string; aliases: string[];
  evidence: string[]; reason: string; access: string;
  workflow?: string; review?: string;
  audience?: Person[]; parts: Part[];
}
const steps: Part[] = [
  {key:"title",label:"Question"}, {key:"answer",label:"Short answer"},
];
const recovery: Part = {key:"retry",label:"If you’re stuck"};
const appointmentEvidence = [
  "lib/services/appointments/pilot.ts","lib/services/appointments/access.ts",
  "lib/services/appointments/settings.ts","lib/services/appointments/settings-model.ts",
  "lib/services/appointments/availability.ts","lib/services/appointments/policy.ts",
  "components/appointments/Settings.jsx","components/appointments/AppointmentSettings.jsx",
  "components/appointments/settings-form.js","components/appointments/SettingsPage.tsx",
  "app/actions/appointment-settings.ts","lib/agent/account-nav.ts",
  "components/account/chrome/AccountLeftNav.tsx","components/account/chrome/AccountShell.tsx",
  "components/account/chrome/BusinessSettingsNav.tsx","app/(account)/layout.tsx","app/(business-settings)/layout.tsx",
];
const pilot: Guide[] = [
  {
    id:"files.find", area:"Files", path:"/agent/transactions",
    aliases:["missing", "property","my files","colleague","assignment","all sales"],
    evidence:["lib/services/file-page-context.ts","lib/security/access-scope.ts","app/agent/transactions/(list)/page.tsx","lib/security/agent-file-access.ts","lib/mcp/repo/sale-reader.ts","lib/mcp/tools.ts","lib/mcp/server-instructions.ts"],
    reason:"Seeing all sales and being able to open a particular file are different decisions.",
    access:"A negotiator’s wider access may be limited to a firm. A business member may have assigned or wider access.",
    parts:[...steps,{key:"filter",label:"Check the list"},
      ...roles.map(person=>({key:person,label:people[person],for:[person]})),recovery],
  },
  {
    id:"mail.pending.move", area:"Auto emails",path:"/agent/automated-emails",
    aliases:["scheduled","move","reschedule","send later","outbox","queued"],
    evidence:["lib/email/business-hours.ts","lib/email/pending-claim.ts","components/automated-emails/EmailDetailDrawer.tsx","app/actions/automated-emails.ts","lib/emails/working-hours.ts","lib/agent/self-managed-nav.ts","app/agent/automated-emails/page.tsx","lib/mcp/pending-mail-tools-canonical.ts","lib/services/automated-emails-scope.ts"],
    reason:"A queued email has a stored send date. An estimated future chase can have different controls.",
    access:"Requires access to the file and an editable queued email. Agency queue availability depends on self-managed sales.",
    parts:[...steps,{key:"select",label:"Find the message"},{key:"earliest",label:"Change the date"},recovery],
  },
  {
    id:"completion.confirm",area:"Completions",path:"/agent/completions",
    aliases:["keys","date","exchange","complete sale","already completed"],
    evidence:["app/actions/completions.ts","lib/services/agent.ts","components/completions/CompletionDetailPanel.tsx","components/completions/CompletionsGroupList.tsx"],
    reason:"A planned date is not proof of completion. A date changed by another person needs a fresh check.",
    access:"Requires access to the sale. The action checks its current state again when saved.",
    parts:[...steps,{key:"confirm",label:"Record the date"},{key:"limits",label:"Date checks"},recovery],
  },
  {
    id:"templates.share",area:"Email templates",path:"/agent/account/email-templates",
    aliases:["templates","whole company","only me","saved email","team","duplicate"],
    evidence:["components/account/templates/EmailTemplatesManager.tsx","lib/email/templates/access.ts","app/actions/email-templates.ts","app/(business-settings)/agent/settings/email-templates/page.tsx",
      "lib/email/templates/variables.ts","lib/email/templates/resolve.ts","lib/chase/rich-text.ts","lib/mcp/account-tools-canonical.ts","lib/mcp/actions/account-requests.ts","lib/services/mcp-account.ts","lib/services/mcp-email-templates.ts"],
    reason:"Personal templates and shared templates have different editing permissions. This is the reusable template manager, not automated email settings.",
    access:"Only directors and business owners manage shared templates. Personal copies belong to their creator.",
    parts:[...steps,{key:"agency",label:"Agency location",for:["director","negotiator"]},{key:"business",label:"Business location",for:["owner","member"]},
      {key:"manage",label:"Share with the team",for:["director","owner"]},{key:"personal",label:"Personal use",for:["member","negotiator"]},recovery],
  },
  {
    id:"clients.first",area:"Clients",path:"/agent/clients",audience:["owner"],
    aliases:["invite","agency","first client","connect","new agency","existing agency"],
    evidence:["app/agent/clients/page.tsx","components/progression/ClientsEmptyState.tsx","components/progression/ClientForm.tsx","components/progression/ClientsWorkspace.tsx","app/actions/progression-clients.ts","lib/services/progression-clients.ts","lib/auth/create-director-with-agency.ts","lib/auth/company-name.ts","lib/emails/client-agent-invite.ts","lib/services/mcp-client-agencies.ts","lib/services/mcp-business-settings.ts","lib/mcp/actions/account-requests.ts","lib/services/mcp-account.ts","lib/mcp/account-tools-canonical.ts","lib/mcp/http/approval-shell.ts","lib/mcp/oauth/permissions.ts","lib/mcp/http/review-access.ts","lib/mcp/http/confirm-page.ts","lib/mcp/server-instructions.ts"],
    reason:"Creating an agency and requesting a connection have different consequences. The first-use form also has different labels.",
    access:"Only a progression business owner with Clients enabled. Members cannot connect agencies.",
    parts:[...steps,{key:"standard",label:"Clients workspace",version:"list"},{key:"first",label:"First visit",version:"first"},
      {key:"new",label:"New agency"},{key:"connect",label:"Existing agency"},recovery],
  },
  {
    id:"appointments.availability",workflow:"W112",area:"Appointments",path:"/agent/account/availability",
    aliases:["working hours","time off","holiday","buffer","preview times","daily limit"],
    evidence:[...appointmentEvidence,"app/(account)/agent/account/availability/page.tsx","app/(business-settings)/agent/settings/availability/page.tsx"],
    reason:"Changing hours changes future options. Existing appointments stay booked.",
    access:"Hosts with appointment settings enabled can change their own availability.",
    parts:[...steps,{key:"hours",label:"Hours and breaks"},{key:"preview",label:"Check times"},recovery],
  },{
    id:"appointments.policy",workflow:"W113",area:"Appointments",path:"/agent/account/appointments",
    aliases:["appointment defaults","introduction milestone","staff overrides","video appointments"],
    audience:["director","owner"], evidence:[...appointmentEvidence,"app/(account)/agent/account/appointments/page.tsx",
      "app/(business-settings)/agent/settings/appointments/page.tsx","lib/services/appointments/sale-availability.ts"],
    reason:"Only the operating team controls defaults. The introduction milestone has a separate switch.",
    access:"Agency directors and progression business owners with appointment settings enabled.",
    parts:[...steps,{key:"agency",label:"Self-managed sales",for:["director"]},
      {key:"business",label:"Progression team",for:["owner"]},{key:"overrides",label:"Host defaults"},recovery],
  },{
    id:"appointments.direct",workflow:"W114",area:"Appointments",path:"/agent/transactions/[id]",
    aliases:["book now","video appointment","joining link","no-show","record outcome"],
    evidence:["lib/services/appointments/live-calendar.ts","lib/services/appointments/pilot.ts","lib/services/appointments/access.ts","app/actions/appointments.ts","app/actions/intro-call.ts","components/contacts/ContactsSection.tsx",
      "components/appointments/Appointment.tsx","components/appointments/DirectBooking.tsx","components/appointments/Diary.tsx",
      "components/transaction/IntroCallDrawer.tsx","lib/services/appointments/direct.ts","lib/services/appointments/sale-availability.ts",
      "lib/services/appointments/booking.ts","lib/services/appointments/meeting-link.ts","app/agent/hub/hub-view.tsx",
      "lib/services/appointments/direct-change.ts","lib/services/appointments/activity.ts","app/agent/hub/workspace/HubWorkspaceLive.tsx",
      "components/transaction/OverviewPanel.tsx","app/agent/transactions/[id]/page.tsx","lib/services/activity.ts"],
    reason:"A direct booking is separate from the introduction and requires explicit attendance.",
    access:"Approved test operators and hosts on an eligible active staging sale.",
    parts:[...steps,{key:"book",label:"Choose a time"},{key:"change",label:"Change a booking"},{key:"result",label:"After the call"},recovery],
  },{
    id:"appointments.connections",workflow:"W115",area:"Appointments",path:"/agent/account/connections",
    aliases:["busy calendars","Teams","Google Meet","Zoom","Outlook"],
    evidence:[...appointmentEvidence,"app/(account)/agent/account/connections/page.tsx","app/(business-settings)/agent/settings/connections/page.tsx",
      "components/appointments/ConnectionsSection.tsx","components/appointments/Connections.tsx","app/actions/appointments.ts",
      "lib/services/appointments/calendar.ts","lib/services/appointments/test-boundary.ts",
      "lib/services/appointments/live-calendar.ts","lib/services/appointments/provider-auth.ts","app/api/integrations/appointments/callback/[provider]/route.ts"],
    reason:"Calendar choices affect client availability. Calendar access is separate from email.",
    access:"Approved staging hosts only.",
    parts:[...steps,{key:"video",label:"Joining links"},recovery],
  },{
    id:"appointments.invitations",workflow:"W116",area:"Appointments",path:"/agent/transactions/[id]",
    aliases:["send booking link","video call","invitation follow-up","appointment reminders","reschedule"],
    evidence:["app/actions/appointments.ts","app/actions/appointment-client.ts","app/actions/transactions.ts","app/actions/intro-call.ts",
      "app/portal/appointments/page.tsx","app/portal/[token]/page.tsx","app/agent/work-queue/page.tsx","app/agent/hub/hub-view.tsx",
      "components/appointments/Appointment.tsx","components/appointments/DirectBooking.tsx","components/appointments/BookingJourney.tsx",
      "components/appointments/ClientBooking.tsx","components/appointments/ClientPortal.tsx","components/appointments/AppointmentEmail.tsx",
      "components/appointments/AppointmentWork.tsx","components/todos/FutureGlassTodo.tsx","lib/email/appointment.ts",
      "app/api/portal/appointments/worker/route.ts",
      ...["access","pilot","live-calendar","direct","direct-change","activity","client","scoped","booking","records","jobs","work","automation","calendar","test-boundary"].map(name=>"lib/services/appointments/"+name+".ts")],
    reason:"Each client has independent access and reminders. Attendance is recorded separately.",
    access:"Approved staging operators and recipient addresses only.",
    parts:[...steps,{key:"client",label:"After inviting"},{key:"reminders",label:"Reminders"},recovery],
  }
];
// Command preview only. Never changes application permissions.
const pilotIds: Record<string,string> = {
  "files.find":"W021", "mail.pending.move":"W069", "completion.confirm":"W042",
  "templates.share":"W103", "clients.first":"W092",
};
export const workflowId = (g:Guide) => g.workflow ?? pilotIds[g.id];
export const guides: Guide[] = [...pilot, ...workflows.map(item => ({
  ...item, parts:[...steps,{key:"start",label:"First step"},{key:"finish",label:"Next step"},recovery],
}))];
export type Scenario = "current"|"removed"|"personal";
export function visibleParts(guide:Guide,person:Person,variant:Variant,scenario:Scenario="current"){
  if (scenario==="removed") return [];
  if (scenario==="personal" && guide.id==="templates.share") {
    person = person==="director"?"negotiator":person==="owner"?"member":person;
  }
  if(guide.audience && !guide.audience.includes(person))return [];
  return guide.parts.filter(part=>(!part.for || part.for.includes(person)) && (!part.version || part.version===variant));
}
export function destination(g:Guide,person:Person){
  if(g.id.startsWith("appointments.") && ["member","owner"].includes(person))return g.path.replace("/agent/account/","/agent/settings/");
  return g.id==="templates.share" && ["member","owner"].includes(person)?"/agent/settings/email-templates":g.path;
}
export type Copy = Record<string,string>;
export type Decision = "draft"|"approved"|"rejected";
export interface Revision {
  guide:string; version:number; decision:Decision; copy:Copy; reason:string;
  createdAt:string; source:string; fingerprint:string;
}
export type Snapshot = {pending?:import("./coverage").Change[];changes?:import("./proposals").Rename[];releases?:{guide:string;version:number}[];metrics?:{guide:string;event:string;total:number}[];history:Revision[]; fingerprints:Record<string,string>; source:string};
export function validCopy(guide:Guide,copy:Copy){
  return Object.keys(copy).length===guide.parts.length && guide.parts.every(({key})=>
    Object.prototype.hasOwnProperty.call(copy,key) && !!copy[key].trim() && copy[key].length<=(key==="title"?140:900));
}
