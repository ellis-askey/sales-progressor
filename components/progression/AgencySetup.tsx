"use client";
import { useState, useRef, useEffect, type ReactNode } from "react";
import { Collapse } from "@/components/ui/Collapse";
import { CaretDown, CheckCircle } from "@phosphor-icons/react";
import { Button } from "@/components/arc/button/button";
import { ACCEPT, CustomColor, fileToBase64 } from "@/components/account/v2/EmailBrandingStudio";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { StackedBar } from "@/components/ui/StackedBar";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import type { ClientAgencyDetail as Detail, ClientBranding } from "@/lib/services/progression-clients";
import { brandingRequest } from "./AgencyBrand";

export function AgencySetup({d,demo,logo,resend,first,branding,saved,studio}:{
  d:Detail;demo?:string;logo:ReactNode;resend:ReactNode;first:ReactNode;
  branding:()=>void;saved:(b:ClientBranding)=>void;studio?:boolean;
}){
  const input=useRef<HTMLInputElement>(null);
  const [busy,working]=useState("");
  const [error,fail]=useState("");
  const [draft,preview]=useState("");
  const [file,remember]=useState<File>();
  const feedback=useShellFeedback();
  const colour=d.branding.theme?.buttonColor||d.branding.theme?.accentColor;
  const steps=[!!d.logoUrl,!!colour,!d.pending,!!d.sales.length];
  const [expanded,setExpanded]=useState(false);
  const pct=steps.filter(Boolean).length*25;
  const tick=(done:boolean)=>done&&<span className="fa-ok"><CheckCircle size={16} weight="fill" aria-label="Complete"/></span>;
  const readOnly=d.independent||d.removed;
  useEffect(()=>{if(!busy)preview("")},[colour]);
  async function submit(image?:File){
    if(readOnly||busy)return;
    working(image?"logo":"colour");fail("");remember(image);
    try{
      if(image&&(!ACCEPT.split(",").includes(image.type)||!image.size||image.size>2*1024*1024)){
        remember(undefined);fail("Choose a PNG, JPG, WebP, GIF or SVG logo under 2 MB.");return;
      }
      const theme={...d.branding.theme,buttonColor:draft,...(studio?{accentColor:draft}:{})};
      const body=image?{mimetype:image.type,dataBase64:await fileToBase64(image)}:{theme};
      const result=await brandingRequest(demo)("/api/agent/clients/"+d.agencyId+"/logo",{
        method:image?"POST":"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify(body)
      });
      const json=await result.json();
      if(!result.ok||image&&!json.url){fail(json.error||"Couldn’t save branding.");return}
      saved(image?{...d.branding,logoUrl:json.url,tileColor:json.tileColor,scale:json.scale,align:json.align}:{...d.branding,theme});
      if(!image)preview("");
      remember(undefined);feedback.notify(image?"Logo saved":"Brand colour saved");
    }catch{fail("Couldn’t confirm the save. Please try again.")}
    finally{working("")}
  }
  return <section className="fa-panel fg-surface fa-setup">
    <div className="fa-meter">
      <div className="fa-line"><h2>Finish setup</h2><strong><AnimatedNumber value={pct}/>%</strong></div>
      <StackedBar height={6} segments={[{pct,color:d.brandColor}]}/>
    </div>
    <div>
      <div className="fa-line fa-check">
        <div><div className="fa-actions"><strong>Agent account</strong>{tick(!d.pending)}</div><p>{d.pending?"Setup pending":"Joined"}</p></div>
        {d.pending&&!readOnly&&resend}
      </div>
      <div className="fa-line fa-check">
        <div><div className="fa-actions"><strong>First sale</strong>{tick(steps[3])}</div>
          <p>{steps[3]?"Added":d.feeModel?"Pricing configured":"Pricing required"}</p></div>
        {!steps[3]&&first}
      </div>
      <button type="button" className="fa-line fa-check fa-brand-toggle" aria-expanded={expanded}
        onClick={()=>setExpanded(open=>!open)}>
        <span><span className="fa-actions"><strong>Branding</strong>{tick(steps[0]&&steps[1])}</span>
          <small>{steps[0]&&steps[1]?"Logo and colour set":steps[0]?"Add a colour (optional)":steps[1]?"Add a logo (optional)":"Logo and colour (optional)"}</small>
        </span>
        <span className="fa-actions">{d.logoUrl&&logo}{colour&&<span className="fa-brand-chip" style={{backgroundColor:colour}}/>}<CaretDown size={16}/></span>
      </button>
      <Collapse open={expanded}>
        <div inert={!expanded}>
      <div className="fa-line fa-check">
        <div className="fa-actions"><strong>Agency logo</strong>{tick(steps[0])}</div>
        {!readOnly&&<><input ref={input} type="file" hidden aria-label="Agency logo" accept={ACCEPT} onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)void submit(f)}}/>
          <Button variant="ghost" size="sm" loading={busy==="logo"} disabled={!!busy} onClick={()=>input.current?.click()}>{busy==="logo"?"Uploading…":d.logoUrl?"Replace logo":"Upload logo"}</Button></>}
      </div>
      <div className="fa-line fa-check">
        <div><div className="fa-actions"><strong>Brand colour</strong>{tick(steps[1])}</div></div>
        {readOnly?<span>{colour||"Not set"}</span>:<fieldset disabled={!!busy} className="fa-actions fa-colour">
          <CustomColor value={draft||colour||d.brandColor} label={draft||colour||"Choose colour"} onChange={v=>{fail("");remember(undefined);preview(v)}}/>
          {draft&&draft!==colour&&<><Button variant="secondary" loading={busy==="colour"} onClick={()=>submit()}>Save colour</Button>
          <button className="hw-quiet" onClick={()=>{preview("");fail("")}}>Cancel</button></>}
        </fieldset>}
      </div>
      {error&&<div className="fa-line"><p role="alert">{error}</p>{file&&<Button variant="secondary" onClick={()=>submit(file)}>Retry</Button>}</div>}
    <button className="hw-quiet fa-link" data-t="coral" onClick={branding}>{readOnly?"View branding":"Customise branding"}</button>
        </div>
      </Collapse>
    </div>
  </section>
}
