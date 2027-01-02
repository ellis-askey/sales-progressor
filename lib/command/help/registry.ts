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
