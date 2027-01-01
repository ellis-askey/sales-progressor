import "server-only";
import { parse, type DefaultTreeAdapterMap } from "parse5";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isDeepStrictEqual } from "node:util";
import { hashPayload } from "@/lib/mcp/actions/approval";
import { designKeys, type AccountPlan, type DesignChange, type DesignEdit } from "@/lib/mcp/actions/account-requests";
import type { Membership } from "@/lib/mcp/oauth/permissions";
import { safeActivityInput } from "@/lib/mcp/secure-copy";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import { sanitizeEmailThemeInput, type EmailThemeInput } from "@/lib/email/brand-theme";
import { LOOKS } from "@/lib/email/email-theme-studio";
import { emailStudioEnabled } from "@/lib/email/studio-flag";
import { renderStudioSampleEmail } from "@/lib/email/studio-render";
import { isNonDeliverableRecipient, isSuppressed, sendEmail } from "@/lib/email";
import { getAgencyLogoUrl } from "@/lib/supabase-storage";
import { isMcpDeliveryLive } from "./mcp-controls";

type Actor = Membership & {id:string};
type Db = Prisma.TransactionClient;
type Target = DesignChange["target"];
type Test = Extract<DesignChange["edit"],{type:"test"}>;
type Logo = {tileColor:string; scale:string; align:string};
const logoFields = {logoPath:true,logoTileColor:true,logoScale:true,logoAlign:true} as const;

// The studio owns validation. Offer only its current selectors and units.
// Numeric values outside the range are refused before review, never rounded.
export const designOptions = {
  typeSystem: ["humanist","grotesque","geometric","rounded","condensed","classic","oldstyle","didone","slab","editorial","technical"],
  headerStyle: ["gradient","solid","minimal","logoband","banner","centered","duotone","none"],
  buttonFill: ["filled","soft","outline"],
  buttonShape: ["rounded","pill","square"],
  buttonSize: ["sm","md","lg"],
  width: ["narrow","standard","wide"],
  density: ["cozy","comfy","roomy"],
  sectionStyle: ["plain","cards"],
  dividerStyle: ["none","hairline","thick","dotted"],
  footerStyle: ["none","simple","band"],
  headingSize: ["s","m","l","xl"],
  headingWeight: ["400","600","800","900"],
  tracking: ["tight","normal","wide"],
  leading: ["tight","normal","airy"],
  align: ["left","center"],
  cardShadow: ["none","soft","strong"],
  logoMode: ["monogram","wordmark","logo"],
  headlinePx: {"min":20,"max":46},
  headingWeightNum: {"min":300,"max":900},
  trackingEm: {"min":-0.05,"max":0.12},
  lineHeight: {"min":1.2,"max":2},
  widthPx: {"min":380,"max":620},
  padX: {"min":14,"max":44},
  buttonRadiusPx: {"min":0,"max":999},
  buttonPadY: {"min":8,"max":22},
  buttonPadX: {"min":14,"max":48},
  buttonFontPx: {"min":12,"max":18},
  cardRadiusPx: {"min":0,"max":28},
  shadowAmt: {"min":0,"max":100},
  gradAngle: {"min":0,"max":360},
  gradStop1: {"min":0,"max":100},
  gradStop2: {"min":0,"max":100},
  bannerScene: {"min":0,"max":3},
  bannerOverlay: {"min":0,"max":100},
  gradientDir: ["horizontal","diagonal","vertical"],
  bandShape: ["rounded","square"],
  headerColor: "#RRGGBB",
  headerColor2: "#RRGGBB",
  buttonColor: "#RRGGBB",
  headerTextColor: "#RRGGBB",
  linkColor: "#RRGGBB",
  footerBg: "#RRGGBB",
  footerText: "#RRGGBB",
  accentColor: "#RRGGBB",
  cardBg: "#RRGGBB",
  pageBg: "#RRGGBB",
  buttonArrow: "boolean",
  buttonFullWidth: "boolean",
  buttonShadow: "boolean",
  cardBorder: "boolean",
  showEyebrow: "boolean",
  heroPhoto: "boolean",
} as const satisfies Record<typeof designKeys[number],unknown>;

function sameTarget(a: Target,b: Target) {
  return a.kind===b.kind && (a.kind!=="client" || (b.kind==="client" && a.clientRef===b.clientRef));
}

async function current(db: Db, me: Actor, clientRef?: string) {
  const {agencyId,progressionBusinessId:businessId}=me;
  const director = me.role==="director" && agencyId && !businessId;
  const owner = me.role==="sales_progressor" && businessId && !agencyId &&
    me.progressionBusinessRole==="owner" && progressionBusinessesEnabled();
  if ((!director && !owner) || (clientRef && !owner)) throw new Error();
  const actor=await db.user.findFirstOrThrow({
    where:{id:me.id,agencyId,progressionBusinessId:businessId,deactivatedAt:null,isDemo:false},
    select:{email:true},
  });
  const target:Target = clientRef ? {kind:"client",clientRef} : director ? {kind:"agency"} : {kind:"business"};
  if (target.kind!=="business" && !emailStudioEnabled(actor.email)) throw new Error();

  // The client workspace requires an active, provisioned relationship.
  // Connecting to an independent agency does not grant control over its brand.
  const link=clientRef ? await db.progressionBusinessClient.findFirstOrThrow({
    where:{progressionBusinessId:businessId!,agencyId:clientRef,removedAt:null,provisionedByBusiness:true},
    select:{id:true,updatedAt:true},
  }) : null;
  const agency=clientRef || agencyId ? await db.agency.findUniqueOrThrow({
    where:{id:clientRef || agencyId!}, select:{id:true,name:true,updatedAt:true,emailTheme:true,...logoFields},
  }) : null;
  const row=agency ?? await db.progressionBusiness.findFirstOrThrow({
    where:{id:businessId!,isTsp:false,mcpEnabled:true},select:{id:true,name:true,updatedAt:true,emailTheme:true},
  });
  if (!safeActivityInput(row.name) || /[<>\r\n]/.test(row.name)) throw new Error();
  const theme=sanitizeEmailThemeInput(row.emailTheme);
  // Preserve other settings stored by a different version of the studio.
  // Do not echo or silently erase new or unrecognised keys.
  if (row.emailTheme!==null && !isDeepStrictEqual(row.emailTheme,theme ?? {})) throw new Error();
  const logo:Logo|null = agency?.logoPath ? {
    tileColor:agency.logoTileColor ?? "#ffffff",scale:agency.logoScale ?? "md",align:agency.logoAlign ?? "left",
  } : null;
  if (logo && (!/^#[0-9A-Fa-f]{6}$/.test(logo.tileColor) || !["sm","md","lg"].includes(logo.scale) ||
      !["left","center"].includes(logo.align))) throw new Error();
  const effect = target.kind==="business"
    ? "Default for future client emails on your managed sales where the agency has no design of its own."
    : "Agency design for future buyer and seller emails, including sales progressed by a separate business.";
  const version=hashPayload({target,actor:me.id,businessId,row,link});
  return {id:row.id,name:row.name,agency,target,logo,theme,effect,version,address:actor.email};
}
type State=Awaited<ReturnType<typeof current>>;

export async function readDesign(db: Db,me: Actor,clientRef?: string) {
  const {target,name,logo,theme,effect,version}=await current(db,me,clientRef);
  return {emailDesign:{
    target,name,version,effect,theme,logo,options:designOptions,
    looks:LOOKS.map(({key,label,cat})=>({key,label,category:cat})),
    note:"Use a look to replace the theme or adjust individual settings. Null clears an override. A test uses your own account email and does not save the design. Choose or upload images in TSP.",
  }};
}


type Proposed = {theme: EmailThemeInput|null; logo:Logo|null; title:string};
function proposed(state:State,edit?:DesignEdit):Proposed {
  const {logo,theme}=state;
  if (!edit) return {theme,logo,title:"Use the current settings"};
  switch (edit.type) {
    case "reset":
      return {theme:null,logo,title:"Remove the theme override"};
    case "look": {
      const look=LOOKS.find(item=>item.key===edit.key);
      if (!look) throw new Error();
      return {theme:sanitizeEmailThemeInput(look.theme),logo,title:"Replace the theme with "+look.label};
    }
    case "logo": {
      if (!logo || !(edit.align || edit.scale || edit.tileColor)) throw new Error();
      return {theme,logo:{
        tileColor:edit.tileColor ?? logo.tileColor,
        scale:edit.scale ?? logo.scale,
        align:edit.align ?? logo.align,
      },title:"Adjust the saved agency logo"};
    }
    case "adjust": {
      const draft:Record<string,unknown>={...theme};
      const changed=new Set<string>();
      for (const {field,value} of edit.changes) {
        if (changed.has(field)) throw new Error();
        changed.add(field);
        if (field==="logoMode" && value==="logo" && !logo) throw new Error();
        if (value===null) delete draft[field];
        else draft[field]=value;
      }
      const clean=sanitizeEmailThemeInput(draft);
      // No unrecognised values, coercion or silently adjusted settings.
      if (!isDeepStrictEqual(draft,clean ?? {})) throw new Error();
      return {theme:clean,logo,title:"Adjust individual design settings"};
    }
  }
}

function compareDesign(state:State,next:Proposed) {
  const rows:string[]=[];
  const line=(key:string,before:unknown,after:unknown)=>{
    if (before===after) return;
    const label=key.replace(/([A-Z])/g," $1").toLowerCase();
    rows.push(label.charAt(0).toUpperCase()+label.slice(1)+" • "+String(before ?? "default")+" → "+String(after ?? "default"));
  };
  for (const field of designKeys) line(field,state.theme?.[field],next.theme?.[field]);
  for (const field of ["tileColor","scale","align"] as const) {
    line("logo"+field.charAt(0).toUpperCase()+field.slice(1),state.logo?.[field],next.logo?.[field]);
  }
  return rows.join("\n");
}

// Read only text nodes from TSP's own sample. Keep attributes, links,
// inline CSS, private image paths and markup out of the signed review.
function sampleWords(html:string) {
  function visit(node:DefaultTreeAdapterMap["node"]):string {
    if ("value" in node && node.nodeName==="#text") return node.value;
    if (!("childNodes" in node) || ["style","script"].includes(node.nodeName)) return "";
    return node.childNodes.map(visit).join(" ").trim();
  }
  return visit(parse(html)).replace(/\s+/g," ").trim();
}

const subjects:Record<Test["sample"],string> = {
  milestone:"Your email design (test): milestone update",
  invite:"Your email design (test): portal invite",
  completion:"Your email design (test): completion",
};

// As in Email Studio, the only destination is the actor's own account.
// No address, HTML, image, URL or message is accepted from the assistant.
async function sample(state:State,test:Test,next:Proposed) {
  const to=state.address;
  if (!to || !/^[^,;\s<>@]+@[^,;\s<>@]+$/.test(to) || !safeActivityInput(to)) throw new Error();
  const path=state.agency?.logoPath;
  const logoUrl=getAgencyLogoUrl(path);
  if (path && (!logoUrl || !/^https?:\/\//.test(logoUrl))) throw new Error();
  const logoMode=next.theme?.logoMode ?? (logoUrl?"logo":"monogram");
  const html=renderStudioSampleEmail(next.theme,test.sample,{
    identityName:state.name.trim().slice(0,80),logoMode,tileColor:next.logo?.tileColor ?? "#ffffff",logoUrl,
  });
  const text="This is a test of your client email design. Open in an email client that renders HTML to see the full look.";
  const mail={to,subject:subjects[test.sample],text,html};
  const live=await isMcpDeliveryLive();
  return {mail,live,version:hashPayload({version:state.version,mail,live})};
}

export async function finishDesignTest(change: DesignChange,approved:{live:boolean;version:string},reload:()=>Promise<Actor>) {
  if (!approved.live) return "held" as const;
  const {edit,target}=change;
  if (edit.type!=="test") throw new Error();
  const state=await current(prisma,await reload(),target.kind==="client"?target.clientRef:undefined);
  if (!sameTarget(target,state.target) || change.version!==state.version) return "blocked" as const;
  const {mail,live,version}=await sample(state,edit,proposed(state,edit.draft));
  if (!live || version!==approved.version || isNonDeliverableRecipient(mail.to)) return "blocked" as const;
  const result=await sendEmail(mail);
  return isSuppressed(result)?"suppressed" as const:result?"accepted" as const:"unconfirmed" as const;
}

// TSP normalises new agency and invoice uploads to one PNG with a
// per-upload timestamp. Do not use a caller-controlled path for cleanup.
export function versionedLogo(path: string | null, prefix: string) {
  return !!path && /^[A-Za-z0-9_-]+$/.test(prefix) && path.startsWith(prefix + "-") &&
    /^\d{13}\.png$/.test(path.slice(prefix.length + 1));
}

async function removeAgencyLogo(db: Db, state: State): Promise<AccountPlan> {
  const { agency, id, target } = state;
  if (!agency?.logoPath || target.kind === "business" || !versionedLogo(agency.logoPath, id)) throw new Error();
  const savedPath = agency.logoPath;
  const live = process.env.VERCEL_ENV === "production" && await isMcpDeliveryLive();
  return {
    heading: "Remove the agency logo",
    rows: [
      { label: target.kind === "client" ? "Client agency" : "Your agency", value: state.name },
      { label: "Applies to", value: state.effect },
    ],
    bodyLabel: "Effect",
    body: "Clear the logo, tile colour, size and alignment. Keep other email design choices. No email will be sent. " +
      (live ? "TSP will also try to delete the stored image. Earlier emails may stop showing it." :
        "Storage cleanup is held for testing."),
    state: { version: state.version, live },
    apply: async () => {
      const { count } = await db.agency.updateMany({
        where: { id, updatedAt: agency.updatedAt, logoPath: savedPath },
        data: { logoPath: null, logoTileColor: null, logoScale: null, logoAlign: null },
      });
      if (count !== 1) throw new Error();
      return { paths: [[target.kind === "client" ? "/agent/clients/" + id : "/agent/account/emails"]],
        removedLogo: { path: savedPath, live } };
    },
  };
}

export async function designPlan(db:Db,me:Actor,change:DesignChange):Promise<AccountPlan> {
  const {target,edit}=change;
  const state=await current(db,me,target.kind==="client"?target.clientRef:undefined);
  if (!sameTarget(target,state.target) || state.version!==change.version) throw new Error();
  if (edit.type==="removeLogo") return removeAgencyLogo(db, state);
  const next=proposed(state,edit.type==="test"?edit.draft:edit);
  const diff=compareDesign(state,next);
  const rows=[
    {label:target.kind==="business"?"Business default":target.kind==="client"?"Client agency":"Your agency",value:state.name},
    {label:"Design",value:next.title},
  ];
  const details=diff ? {body:diff,bodyLabel:edit.type==="test"?"Only for this test":"Changes to save"} : {};
  if (edit.type==="test") {
    const {mail,live,version}=await sample(state,edit,next);
    return {
      heading:"Test this email design",state:version,
      bodyLabel:"Test email",
      body:[sampleWords(mail.html),mail.text,diff].filter(Boolean).join("\n\n"),
      rows:[...rows,{label:"To",value:mail.to},{label:"From",value:"Sales Progressor"},
        {label:"Branding",value:state.name+(state.logo?" with a saved agency logo":"")},{label:"Subject",value:mail.subject},
        {label:"Effect",value:live?"Send one example to your account. Nothing will be saved.":"Test hold. No email will be sent and nothing will be saved."}],
      apply:async()=>({designTest:{live,version}}),
    };
  }
  if (!diff) throw new Error();
  const data=next.theme ? next.theme as Prisma.InputJsonValue : Prisma.DbNull;
  return {
    heading:"Save this email design",state:{version:state.version,next},...details,
    rows:[...rows,{label:"Applies to",value:state.effect},{label:"Sending",value:"No email will be sent by this change."}],
    apply:async()=>{
      if (target.kind==="business") {
        await db.progressionBusiness.update({where:{id:state.id},data:{emailTheme:data}});
      } else {
        const logo=next.logo;
        await db.agency.update({where:{id:state.id},data:edit.type==="logo" && logo
          ? {logoTileColor:logo.tileColor,logoScale:logo.scale,logoAlign:logo.align}
          : {emailTheme:data}});
      }
      const path=target.kind==="client"?"/agent/clients/"+state.id:target.kind==="business"?"/agent/settings/emails":"/agent/account/emails";
      return {paths:[[path]]};
    },
  };
}
