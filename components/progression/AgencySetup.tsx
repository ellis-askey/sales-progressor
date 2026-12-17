"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CaretDown, CaretRight, Copy, ImageSquare, Trash, WarningCircle } from "@phosphor-icons/react";
import { Button } from "@/components/arc/button/button";
import { ContactAvatar } from "@/components/ui/Avatar";
import { Collapse } from "@/components/ui/Collapse";
import { Popover } from "@/components/ui/Popover";
import { NeutralCardEmpty } from "@/components/futureglass/states";
import { Skeleton } from "@/components/ui/Skeleton";
import { BrandColorPicker } from "@/components/account/v2/BrandColorPicker";
import { StudioLogoUpload } from "@/components/account/v2/EmailStudio";
import { ACCEPT, ClassicEmailSample, fileToBase64 } from "@/components/account/v2/EmailBrandingStudio";
import { resolveEmailTheme } from "@/lib/email/brand-theme";
import { resolveStudioTheme } from "@/lib/email/email-theme-studio";
import { effectiveLogoMode, renderStudioEmail } from "@/lib/email/studio-render";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import type { ClientAgencyDetail as Detail, ClientBranding } from "@/lib/services/progression-clients";
import { beginClientAction } from "./ClientFeedback";
import { MailFrame, Resize } from "./BrandStudio";
import { brandingRequest } from "./AgencyBrand";
import "./agency-setup.css";

export function AgencySetupUnavailable({retry}:{retry:()=>void}){
  return <section className="fa-panel fg-surface"><h2>Agency setup</h2>
    <NeutralCardEmpty icon={<WarningCircle size={22}/>} heading="Setup details unavailable" text="We couldn’t load the account and branding details."/>
    <div className="asu-actions"><Button variant="contextual" onClick={retry}>Retry</Button></div>
  </section>
}

export function AgencySetupLoading({compact=false}:{compact?:boolean}){
  return <section className="fa-panel fg-surface fa-setup" aria-label="Loading agency setup" aria-busy>
    <Skeleton width="38%" height={18}/>
    <AccountAccessLoading/>
    <Skeleton width="35%" height={16}/><Skeleton variant="block" height={compact?48:120}/>
    {!compact&&<Skeleton variant="block" height={236}/>}
  </section>;
}

export function BrandSample({name,brand,studio}:{name:string;brand:ClientBranding;studio:boolean}){
  const {theme,logoUrl,tileColor,scale,align}=brand;
  const html=studio?renderStudioEmail({...resolveStudioTheme(theme),logoMode:effectiveLogoMode(theme,!!logoUrl)},{
    eyebrow:"Sale update",headline:"Your valuation is booked",
    blocks:[{html:"Your lender has arranged a visit to the property."}],
    cta:{label:"View your portal",url:"#"}
  },{identityName:name,logoUrl,tileColor}):"";
  return <div className="asu-sample" aria-label="Example email">
    {studio?<MailFrame html={html}/>:<ClassicEmailSample name={name} shownLogo={logoUrl} theme={resolveEmailTheme(theme)}
      scale={scale??undefined} align={align??undefined} tileColor={tileColor??undefined}/>}
  </div>;
}

type Task="upload"|"remove"|"colour";
type SetupProps={
  d:Detail;demo?:string;studio?:boolean;logo:ReactNode;pending:string;problem:string;resent:boolean;
  invite:(copy:boolean,done:()=>void)=>Promise<void>;access:()=>void;branding:()=>void;saved:(b:ClientBranding)=>void;
};

function LinkExpiry({at}:{at:number}){
  const [expired,set]=useState(()=>Date.now()>=at);
  useEffect(()=>{
    let timer:ReturnType<typeof setTimeout>;
    function check(){
      const left=at-Date.now();
      set(left<=0);
      if(left>0)timer=setTimeout(check,Math.min(left,86400000));
    }
    check();return ()=>clearTimeout(timer);
  },[at]);
  return <small className={expired?"fa-warn":undefined}>{expired?"Setup link expired":"Link expires "+new Date(at).toLocaleString("en-GB",{day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",timeZone:"Europe/London"})}</small>;
}

type AccessProps=Pick<SetupProps,"d"|"demo"|"pending"|"problem"|"resent"|"invite"|"access"> & {busy?:boolean};

export function AccountAccessLoading(){
  const block=(width:number,height:number)=><Skeleton variant="block" width={width} height={height} style={{backgroundColor:"var(--agent-border-default)"}}/>;
  return <div className="asu-account fg-surface-inset" aria-label="Loading account access" aria-busy>
    {block(104,16)}
    <div className="asu-access">
      <div className="asu-person"><Skeleton variant="block" width={36} height={36} style={{borderRadius:"50%",backgroundColor:"var(--agent-border-default)"}}/><div className="asu-editor">{block(104,14)}{block(128,13)}</div></div>
      {block(108,36)}
    </div>
  </div>;
}

export function AccountAccess({d,demo,pending,problem,resent,invite,access,busy=false}:AccessProps){
  const restricted=demo==="Restricted";
  const immutable=d.independent||d.removed||restricted||demo==="Read only";
  const blocked=busy||!!pending;
  const [generated,mark]=useState(false);
  const [copy,copying]=useState(false);
  const main=restricted?undefined:d.people.find(p=>p.role==="director")??d.people[0];
  const role=main?.jobTitle?.trim()||({director:"Director",negotiator:"Negotiator",sales_progressor:"Sales progressor"} as Record<string,string>)[main?.role||""];
  const canInvite=!immutable&&d.pending&&main?.role==="director";
  const showExpiry=!!main&&d.pending&&!d.independent&&main.role==="director";
  const status=restricted?"Account access restricted":d.independent?"Account managed by the agency":!main?"Account details unavailable":d.pending?"Awaiting account setup":"Account connected";
  const link=main?.inviteExpiresAt;
  function request(asCopy:boolean){
    copying(asCopy);
    void invite(asCopy,()=>mark(true));
  }
  useEffect(()=>{
    if(demo==="Processing"&&canInvite)request(false);
  },[demo]);
  return <section className="asu-account fg-surface-inset" aria-label="Account access">
    <div className="asu-row"><h3>Account access</h3>
      {!immutable&&<Button variant="contextual" onClick={access}>Review access<CaretRight data-chevron/></Button>}
    </div>
    <div className="asu-access">
        <div className="asu-person">
          {main&&<ContactAvatar size={36} identityRole="agent" art={false} contact={{name:main.name}} image={main.image}/>}
          <div>{main&&<><strong>{main.name||main.email}</strong>{role&&<p>{role}</p>}</>}
          <div className="asu-status" key={status} data-state={main&&!d.independent&&!d.pending?"active":undefined}>{status}</div>
          {showExpiry&&!!link&&(!demo||!generated)&&<LinkExpiry at={link}/>}
          {canInvite&&demo&&generated&&<small role="status">{copy?"Setup link copied (preview)":"Invitation submitted (preview)"}</small>}</div>
        </div>
        {canInvite?<div className="asu-actions">
          <Button variant="contextual" disabled={blocked||resent} loading={pending==="setup-resend"} onClick={()=>request(false)}>Resend link</Button>
          <Button icon size="sm" variant="ghost" aria-label="Copy setup link" title="Copy setup link" disabled={blocked} loading={pending==="setup-copy"} onClick={()=>request(true)}><Copy size={16}/></Button>
        </div>:null}
        {canInvite&&problem&&<div className="asu-error" role="alert">{problem}<Button variant="contextual" disabled={blocked} onClick={()=>request(copy)}>Retry</Button></div>}
    </div>
  </section>;
}

export function AgencySetup({d,demo,studio=false,logo,pending,problem,resent,invite,access,branding,saved}:SetupProps){
  const feedback=useShellFeedback();
  const input=useRef<HTMLInputElement>(null);
  const locked=useRef(false),failedOnce=useRef(false);
  const [busy,working]=useState<Task>();
  const [failure,fail]=useState<{message:string;task?:Task;file?:File}>();
  const [confirmation,confirm]=useState("");
  const [expanded,expand]=useState<boolean>();
  const [seen,remember]=useState(false);
  const [draft,preview]=useState(["Unsaved colour","Save failure","Saving"].includes(demo||"")?"#157864":"");
  const [picker,setPicker]=useState(demo==="Colour picker");
  const brand=d.branding;
  const colour=studio?brand.theme?.accentColor||brand.theme?.buttonColor:brand.theme?.buttonColor||brand.theme?.accentColor;
  const effective=studio?resolveStudioTheme(brand.theme).accent:resolveEmailTheme(brand.theme).buttonBg;
  const value=draft||effective;
  const dirty=!!draft&&draft.toLowerCase()!==colour?.toLowerCase();
  const theme=dirty?{...brand.theme,buttonColor:value,...(studio?{accentColor:value}:{})}:brand.theme;
  const restricted=demo==="Restricted";
  const immutable=d.independent||d.removed||restricted||demo==="Read only";
  const open=!immutable&&((expanded??(!d.sales.length&&d.pending))||!!busy||dirty||!!failure||picker);
  const blocked=!!busy||!!pending;
  async function submit(task:Task,file?:File){
    if(immutable||blocked||locked.current)return;
    confirm("");
    if(file&&(!ACCEPT.split(",").includes(file.type)||!file.size||file.size>2*1024*1024)){
      fail({message:"Choose a PNG, JPG, WebP, GIF or SVG logo up to 2 MB."});return;
    }
    locked.current=true;working(task);fail(undefined);
    const op=beginClientAction(feedback,{upload:"Uploading logo…",remove:"Removing logo…",colour:"Saving colour…"}[task],!demo);
    try{
      const body=file?{mimetype:file.type,dataBase64:await fileToBase64(file)}:task==="colour"?{theme}:undefined;
      const simulate=demo&&["Save failure","Upload failure"].includes(demo)&&!failedOnce.current?"Save fails":demo;
      const result=await brandingRequest(simulate)("/api/agent/clients/"+encodeURIComponent(d.agencyId)+"/logo",{
        method:task==="remove"?"DELETE":file?"POST":"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify(body)
      });
      const json=await result.json();
      if(!result.ok||file&&!json.url){
        failedOnce.current=true;fail({task,file,message:json.error||"Couldn’t save branding."});return;
      }
      saved(task==="colour"?{...brand,theme}:{...brand,logoUrl:json.url??null,tileColor:json.tileColor??null,scale:json.scale??null,align:json.align??null});
      if(task==="colour")preview("");
      const message={upload:"Logo saved",remove:"Logo removed",colour:"Brand colour saved"}[task];
      op.success(message);if(demo)confirm(message);
    }catch{fail({task,file,message:"Couldn’t confirm the change. Please try again."})}
    finally{op.clear();working(undefined);locked.current=false}
  }
  useEffect(()=>{
    if(!demo)return;
    if(demo==="Saving")void submit("colour");
    if(demo==="Invalid file")fail({message:"Choose a PNG, JPG, WebP, GIF or SVG logo up to 2 MB."});
    if(demo==="Uploading"||demo==="Upload failure"){
      const file=new File(['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 40"><text x="10" y="28" font-size="24">Riverside</text></svg>'],"example.svg",{type:"image/svg+xml"});
      void submit("upload",file);
    }
  },[demo]);

  const swatch=<span aria-hidden className="asu-swatch" style={{backgroundColor:value}}/>;
  return <section className="fa-panel fg-surface fa-setup">
    <div className="asu-row"><h2>Agency setup</h2>{demo==="Refreshing"&&<small role="status">Refreshing…</small>}</div>
    <Resize><div className="asu-body">
      <AccountAccess {...{d,demo,pending,problem,resent,invite,access}} busy={!!busy}/>
      {!restricted&&<>
      <div className="asu-row">
        <div><h3>Brand identity</h3>{open&&<small>Optional</small>}</div>
        {!immutable&&<Button variant="contextual" disabled={dirty||!!busy||!!failure||picker} aria-expanded={open} onClick={()=>{remember(true);expand(!open)}}>{open?"Collapse":"Customise"}<CaretDown className={open?"asu-up":""}/></Button>}
      </div>
      {!open&&<div className="asu-row">
        <div className="asu-person">{d.logoUrl&&logo}{swatch}<div>
          <strong>{d.logoUrl?"Agency logo":"No logo"}</strong>
          <p>{colour?colour.toUpperCase():"Default colour"}</p>
        </div></div>
        {immutable&&<Button variant="contextual" onClick={branding}>View branding<CaretRight data-chevron/></Button>}
      </div>}
      {!immutable&&<Collapse open={open}><div inert={!open} className="asu-layout"><div className="asu-editor">
        <div className="asu-tools">
          <div className="asu-tool">
            <div className="asu-art">{d.logoUrl?logo:<ImageSquare size={28}/>}</div>
            <div><strong>Agency logo</strong><div className="asu-actions">
              <StudioLogoUpload inputRef={input} compact replace={!!d.logoUrl} busy={busy==="upload"} disabled={blocked} change={e=>{
                const file=e.target.files?.[0];e.target.value="";if(file)void submit("upload",file)
              }}/>
              {d.logoUrl&&<Popover preset="popover" width={260} placement="bottom-end" restoreTriggerFocus focusFirstOnKeyboardOpen
                trigger={show=><Button variant="ghost" size="sm" icon title="Remove logo" aria-label="Remove logo" aria-expanded={show} disabled={blocked} loading={busy==="remove"}><Trash size={16}/></Button>}>
                {close=><div className="asu-editor"><strong>Remove the agency logo?</strong><div className="asu-actions"><Button variant="secondary" onClick={close}>Cancel</Button><Button variant="contextual" onClick={()=>{close();void submit("remove")}}>Remove</Button></div></div>}
              </Popover>}
            </div></div>
          </div>
          <div className="asu-tool">
            {swatch}<div><strong>Brand colour</strong><p>{dirty?"Unsaved · ":!colour?"Default · ":""}{value.toUpperCase()}</p>
            <Button variant="contextual" disabled={blocked} aria-expanded={picker} onClick={()=>setPicker(!picker)}>{picker?"Close picker":colour?"Change colour":"Choose colour"}<CaretDown className={picker?"asu-up":""}/></Button></div>
          </div>
        </div>
        <Collapse open={picker}><fieldset inert={!picker} disabled={blocked} className="asu-fields fg-surface-inset">
          <BrandColorPicker value={value} onChange={v=>{preview(v);confirm("");if(failure?.task==="colour")fail(undefined)}}/>
        </fieldset></Collapse>
        {dirty&&<div className="asu-actions asu-save">
          <Button variant="contextual" disabled={blocked} onClick={()=>{preview("");setPicker(false);if(failure?.task==="colour")fail(undefined)}}>Cancel</Button>
          <Button variant="accountPrimary" loading={busy==="colour"} disabled={blocked} onClick={()=>void submit("colour")}>{failure?.task==="colour"?"Retry save":"Save colour"}</Button>
        </div>}
        {failure&&<div role="alert" className="asu-error">{failure.message}
          {failure.task&&failure.task!=="colour"&&<Button variant="contextual" onClick={()=>void submit(failure.task!,failure.file)}>Retry</Button>}
          <Button variant="contextual" onClick={()=>fail(undefined)}>Dismiss</Button>
        </div>}
        {confirmation&&<small role="status">{confirmation}</small>}
        </div><div className="asu-editor"><div className="asu-row asu-caption"><strong>Example email</strong><Button variant="contextual" disabled={blocked||dirty} onClick={branding}>Customise further<CaretRight data-chevron/></Button></div>
        {(seen||open)&&<BrandSample name={d.name} brand={{...brand,theme}} studio={studio}/>}
      </div></div></Collapse>}
      </>}
    </div></Resize>
  </section>
}
