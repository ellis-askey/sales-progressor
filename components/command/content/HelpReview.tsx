"use client";

import { appointmentDrafts, canPreviewReader, hasReader } from "@/lib/command/help/availability";
import { isEntry,entryPages } from "@/lib/help/entry";
import { suggest } from "@/lib/command/help/proposals";
import { HelpTrial } from "./HelpTrial";
import { useState } from "react";
import { reviewHelp } from "@/app/command/(protected)/content/help-actions";
import { workflowId, guides, roles, people, visibleParts, destination, validCopy,
  type Revision, type Copy, type Person, type Variant, type Scenario, type Snapshot, type Decision } from "@/lib/command/help/registry";
import { Section } from "@/components/command/ui/primitives";
import styles from "./HelpReview.module.css";

const labels = {draft:"Needs review",approved:"Approved",rejected:"Rejected"};
const date = (iso:string)=>new Date(iso).toLocaleString("en-GB",{timeZone:"Europe/London",day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"});
type Request = {decision:Decision|"publish"|"withdraw"; items:Revision[]};

export function HelpReview({initial}:{initial:Snapshot}) {
  const [data,setData]=useState(initial);
  const [chosen,setId]=useState(guides[0].id);
  const [search,setSearch]=useState("");
  const [topic,setTopic]=useState("");
  const [audience,setAudience]=useState<Person|"">("");
  const [filter,setFilter]=useState("All");
  const [person,setPerson]=useState<Person>("director");
  const [scenario,setScenario]=useState<Scenario>("current");
  const [variant,setVariant]=useState<Variant>("first");
  const [mode,setMode]=useState<"Preview"|"Compare & edit"|"History">("Preview");
  const [edit,setEdit]=useState<Copy|null>(null);
  const [selected,setSelected]=useState<string[]>([]);
  const [request,setRequest]=useState<Request|null>(null);
  const [reason,setReason]=useState("");
  const [pending,setPending]=useState(false);
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const records=guides.map(g=>{
    const history=data.history.filter(r=>r.guide===g.id);
    const latest:Revision=history[0]??{guide:g.id,version:0,decision:"draft",reason:"New guidance",source:data.source,
      fingerprint:data.fingerprints[g.id],createdAt:"",copy:appointmentDrafts[g.id] ?? Object.fromEntries(g.parts.map(p=>[p.key,""]))};
    const changed=latest && (!data.fingerprints[g.id] || latest.fingerprint!==data.fingerprints[g.id]);
    const state=!latest.version?"Missing":changed?"Check source":labels[latest.decision];
    return {g,history,latest,state,due:!!latest && Date.now()-Date.parse(latest.createdAt)>=90*86400000};
  });
  const found=records.filter(r=>(!topic||r.g.area===topic) &&
    (!audience||!r.g.audience||r.g.audience.includes(audience)) &&
    (filter==="All"||r.state===filter||(filter==="90-day check"&&r.due)) &&
    search.toLowerCase().trim().split(/\s+/).every(word=>[r.g.area,r.g.id,workflowId(r.g),...r.g.aliases,...Object.values(r.latest?.copy??{}),...r.g.parts.map(p=>p.key)].join(" ").toLowerCase().includes(word)));
  const {g,history,latest,state}=found.find(r=>r.g.id===chosen)??found[0]??records[0];
  const id=g.id;
  function resetList(){
    clear();setSelected([]);setMode("Preview");setScenario("current");setId("");
    document.getElementById("help-results")?.scrollTo(0,0);
  }
  const approved=history.find(r=>r.decision==="approved");
  const previous=history.find(r=>r.decision==="approved" && r.version!==latest.version);
  const live=data.releases?.find(r=>r.guide===g.id);
  const released=history.find(r=>r.version===live?.version);
  const metrics=data.metrics??[];
  const base=released&&released!==latest?released:latest?.decision==="approved"?previous:approved??history[1];
  const copy=edit??latest?.copy;
  const entry=isEntry(g.id)?entryPages[g.id]:null;
  const proposals=latest&&state==="Check source"?suggest(g,latest.copy,data.changes??[]):[];
  const available=hasReader(g);
  const parts=available&&!canPreviewReader(g,person)?[]:visibleParts(g,person,variant,scenario);
  const locked=!!request || pending;
  const dirty=!!edit;

  const batch=records.filter(r=>selected.includes(r.g.id)).map(r=>r.latest);
  function clear(){setRequest(null);setNotice("");setError("");setReason("");}
  function choose(next:string){
    clear();setScenario("current");setId(next);requestAnimationFrame(()=>document.getElementById("help-detail")?.scrollIntoView({block:"start"}));setMode("Preview");setEdit(null);
    const target=guides.find(x=>x.id===next)!;
    if(target.audience&&!target.audience.includes(person))setPerson(target.audience[0]);
  }
  function begin(decision:Request["decision"],items:Revision[]){
    clear();setRequest({decision,items});
    requestAnimationFrame(()=>document.getElementById("help-reason")?.focus());
  }
  async function submit(){
    if(!request||pending||!reason.trim())return;
    setPending(true);setError("");
    try{
      const {decision,items}=request;
      const result=await reviewHelp({decision,reason,items:items.map(r=>({guide:r.guide,version:r.version,
        fingerprint:data.fingerprints[r.guide],...(decision==="draft"?{copy}:{})}))});
      if("error" in result){setError(result.error);return;}
      setData(result.snapshot);if(!latest.version){setFilter("All");setId(id)}setEdit(null);setSelected([]);clear();setMode("Preview");
      setNotice(decision==="publish"?"Guide published for eligible accounts.":decision==="withdraw"?"Guide withdrawn.":decision==="draft"?"Draft saved for review.":(decision==="approved"?"Approved":"Rejected")+" in Command. Nothing was published.");
    }catch{setError("Connection lost. Keep your edits and check the latest history before retrying.");}
    finally{setPending(false);}
  }
  return <section className={styles.root} aria-label="Help Centre">
    <div className={styles.line}>
      <div><h2>Help Centre</h2><p>Approval keeps a guide private. Publish separately to show it to eligible readers.</p></div>
      <div className={styles.tally}><b>{records.filter(r=>r.state==="Approved").length} of {records.length} approved</b>
        <progress max={records.length} value={records.filter(r=>r.state==="Approved").length} aria-label="Approved guides"/></div>
    </div>
    <p>{data.releases?.length??0} selected for publication · {metrics.filter(m=>m.event==="miss").reduce((sum,m)=>sum+m.total,0)} searches with no results in the last 30 days</p>
    {records.some(r=>r.due)&&<p className={styles.warn}>{records.filter(r=>r.due).length} guides are due for a 90-day check. <button disabled={dirty||locked} onClick={()=>{setTopic("");setSearch("");setAudience("");setFilter("90-day check");resetList()}}>Review now</button></p>}
    <HelpTrial data={data} inspect={next=>{setFilter("All");setAudience("");setSearch("");setTopic("");choose(next)}} locked={dirty||locked}/>
    <div aria-live="polite">{notice&&<p className={styles.ok}>{notice}</p>}</div>
    <div className={styles.columns}>
      <aside>
        <label className={styles.sr} htmlFor="help-search">Search guidance</label>
        <input id="help-search" type="search" placeholder="Search guidance…" value={search} disabled={locked||dirty} onChange={e=>{setSearch(e.target.value);resetList();}}/>
        <select aria-label="Topic" value={topic} disabled={locked||dirty} onChange={e=>{setTopic(e.target.value);resetList()}}>
          <option value="">All topics</option>
          {[...new Set(guides.map(g=>g.area))].sort().map(area=><option key={area}>{area}</option>)}
        </select>
        <select aria-label="Audience" value={audience} disabled={locked||dirty} onChange={e=>{const v=e.target.value as Person|"";setAudience(v);if(v)setPerson(v);resetList()}}>
          <option value="">All audiences</option>
          {roles.map(role=><option value={role} key={role}>{people[role]}</option>)}
        </select>
        <select value={filter} aria-label="Review status" disabled={locked||dirty} onChange={e=>{setFilter(e.target.value);resetList();}}>
          {[...new Set(["All","90-day check",filter,...records.map(r=>r.state)])].map(x=><option key={x} value={x}>{x==="All"?"All statuses":x} ({records.filter(r=>x==="All"||r.state===x||(x==="90-day check"&&r.due)).length})</option>)}
        </select>
        <div className={styles.line}><span>{found.length} of {guides.length} guides</span>
          <button disabled={locked||dirty} onClick={()=>{setTopic("");setAudience("");setFilter("All");setSearch("");resetList()}}>Clear filters</button></div>
        <div id="help-results" className={styles.results}>
        {found.map(({g,latest,state})=><div key={g.id} className={styles.row} data-current={id===g.id}>
          {state==="Needs review"&&latest&&<input type="checkbox" aria-label={"Select "+g.area+" · "+latest.copy.title} disabled={locked||dirty} checked={selected.includes(g.id)}
            onChange={e=>setSelected(e.target.checked?[...selected,g.id]:selected.filter(k=>k!==g.id))}/>}
          <button disabled={locked||dirty||!latest} aria-current={id===g.id} onClick={()=>choose(g.id)}>
            <span>{g.area}</span><small data-state={state}>{state}</small>
            <b>{latest?.copy.title || g.aliases[0] || g.id}</b>
          </button>
        </div>)}
        </div>
        {!!batch.length&&<div className={styles.actions}>
          <button disabled={locked||dirty} onClick={()=>begin("approved",batch)}>Approve {batch.length}</button>
          <button disabled={locked||dirty} onClick={()=>begin("rejected",batch)}>Reject {batch.length}</button>
        </div>}
        {dirty&&<p>Save or discard your edits before changing guides.</p>}
      </aside>
      {!found.length&&<p role="status">No matching guides. Try another topic or clear the filters.</p>}
      {latest && (found.length>0||locked) && <div id="help-detail" className={styles.detail}>
        {request&&<form className={styles.box} onSubmit={e=>{e.preventDefault();void submit();}}>
          <h3>{request.decision==="publish"?(entry?"Publish on "+entry+", including before sign-in?":"Publish this guide to eligible readers?"):request.decision==="withdraw"?"Remove this guide from reader view?":request.decision==="draft"?"Save draft":request.decision==="approved"?"Approve guidance":"Reject guidance"}</h3>
          {request.items.map(r=><div key={r.guide}><b>{r.copy.title}</b> · v{r.version}
            <p>{guides.find(x=>x.id===r.guide)?.access}</p></div>)}
          <label htmlFor="help-reason">Reason for this {request.decision==="draft"?"change":"decision"}</label>
          <textarea id="help-reason" maxLength={500} value={reason} onChange={e=>setReason(e.target.value)} disabled={pending} required/>
          {error&&<p role="alert" className={styles.error}>{error} <a href="/command/content?tab=help">Reload</a></p>}
          <div className={styles.actions}><button type="button" disabled={pending} onClick={clear}>Cancel</button>
            <button className={styles.primary} disabled={!reason.trim()||pending}>{pending?"Saving…":"Confirm"}</button></div>
        </form>}
        <div className={styles.line}>
          <span>{workflowId(g)} · {g.area} · v{latest.version} · <small data-state={state}>{state}</small></span>
          <div className={styles.actions}>
            {(["Preview","Compare & edit","History"] as const).map(tab=>
              <button key={tab} aria-pressed={mode===tab} disabled={locked} onClick={()=>setMode(tab)}>{tab}</button>)}
          </div>
        </div>
        {state==="Check source"&&<p className={styles.warn}>The application evidence has changed or is unavailable. Check the instructions before approving a fresh draft.</p>}
        <div className={styles.box}>
          <b>Why review this?</b>
          {entry&&<p>Only appears on the relevant screen · {entry}. Publishing here may show this guidance before sign-in.</p>}
          {proposals.map(p=><div key={p.key}><h3>Suggested wording · {p.key}</h3>
            <p>“{p.before}” changed to “{p.after}” in <code>{p.file}</code>.</p>
            <p><del>{p.text}</del></p><p>{p.replacement}</p>
            <button disabled={locked||edit?.[p.key]!==undefined&&edit[p.key]!==p.text} onClick={()=>{setEdit({...copy,[p.key]:p.replacement});setMode("Compare & edit")}}>Use in draft</button>
          </div>)}
          <p>{released?(released.fingerprint===data.fingerprints[g.id]?"Published":"Hidden until rechecked")+" · v"+released.version:"Private"}</p>
          <p>Last 30 days · {["view","helpful","unhelpful","support"].map(k=>(metrics.find(m=>m.guide===g.id&&m.event===k)?.total??0)+" "+({view:"views",helpful:"helpful",unhelpful:"unhelpful",support:"support clicks"}[k])).join(" · ")}</p>
          <p>{g.reason}</p>{g.review&&<p><b>Check before release</b> · {g.review}</p>}{latest.version>1&&<p>Latest decision · {latest.reason}</p>}<p>{g.access}</p>
          <details><summary>Evidence and references</summary><code>{workflowId(g)} · {g.id} · {latest.source} · {latest.fingerprint.slice(0,10)||"Initial proposal"}</code>
            {g.evidence.map(path=><code key={path}>{path}</code>)}</details>
        </div>
        {!latest.version&&!dirty&&<p className={styles.box}>This workflow has no guide yet. Start a private draft and complete each field before saving.</p>}
        {mode==="Preview"&&(latest.version>0||dirty)&&<Section title={dirty?"Unsaved preview":"Reader preview"}>
          <div className={styles.actions}><select value={person} onChange={e=>setPerson(e.target.value as Person)} aria-label="Preview as">
            {roles.map(role=><option value={role} key={role}>{people[role]}</option>)}</select>
            <select aria-label="Test a change" value={scenario} onChange={e=>setScenario(e.target.value as Scenario)}>
              <option value="current">Current access</option>
              {g.id==="templates.share"&&<option value="personal">Test · sharing permission removed</option>}
              <option value="removed">Test · feature removed</option>
            </select>
            {g.id==="clients.first"&&scenario!=="removed"&&person==="owner"&&<select aria-label="Client workspace" value={variant} onChange={e=>setVariant(e.target.value as Variant)}><option value="first">First visit</option><option value="list">Client list</option></select>}
          </div>
          {parts.length?<article className={styles.preview}>
            <small>{g.area}</small><h2>{copy.title}</h2><p>{copy.answer}</p>
            <ol>{parts.slice(2,-1).map(p=><li key={p.key}>{copy[p.key]}</li>)}</ol>
            <h3>If you’re stuck</h3><p>{copy.retry}</p>
            <code>Destination in the app · {destination(g,person)}</code>
          </article>:<p className={styles.box}>Hidden for this account. {scenario!=="removed"?"This guide is for "+(entry?g.audience??roles:roles.filter(r=>canPreviewReader(g,r))).map(r=>people[r]).join(" or ")+" accounts.":"This feature is unavailable."}</p>}
        </Section>}
        {mode==="Compare & edit"&&<div className={styles.box}>
          <h3>{base?"Compared with "+labels[base.decision].toLowerCase()+" v"+base.version:"First proposal · nothing published"}</h3>
          {g.parts.map(p=><div key={p.key}>
            <label htmlFor={g.id+p.key}>{p.label}</label>
            <code>{g.id}.{p.key}</code>
            {base&&base.copy[p.key]!==copy[p.key]&&<p className={styles.before}>Previously · {base.copy[p.key]}</p>}
            <textarea id={g.id+p.key} rows={p.key==="title"?2:3} maxLength={p.key==="title"?140:900} disabled={locked}
              value={copy[p.key]??""} onChange={e=>{setEdit({...copy,[p.key]:e.target.value});setNotice("");}}/>
          </div>)}
        </div>}
        {mode==="History"&&<Section title="Version history">
          {history.map(r=><details key={r.version} className={styles.box}>
            <summary>v{r.version} · {labels[r.decision]} · {date(r.createdAt)} UK</summary>
            <p>{r.reason}</p><code>{r.source} · {r.fingerprint.slice(0,10)||"Initial proposal"}</code>
            {g.parts.map(p=><p key={p.key}><b>{p.label}</b> · {r.copy[p.key]}</p>)}
            {r.version!==latest.version&&<button disabled={locked||dirty} onClick={()=>{clear();setEdit(r.copy);setMode("Compare & edit");}}>Restore as draft</button>}
          </details>)}
        </Section>}
        {!request&&<div className={styles.actions}>
          {(available||entry)&&!dirty&&state==="Approved"&&live?.version!==latest.version&&<button onClick={()=>begin("publish",[latest])}>Publish guide</button>}
          {!dirty&&live&&<button onClick={()=>begin("withdraw",[latest])}>Withdraw published guide</button>}
          {dirty&&<button onClick={()=>setEdit(null)}>Discard edits</button>}
          {dirty||state==="Check source"||records.find(r=>r.g.id===id)?.due?<button className={styles.primary} disabled={!validCopy(g,copy)} onClick={()=>begin("draft",[latest])}>Save draft</button>
            :!latest.version?<button onClick={()=>{setMode("Compare & edit");setEdit({...copy})}}>Start first draft</button>:latest.decision==="draft"?<>
              <button onClick={()=>begin("rejected",[latest])}>Reject</button>
              <button className={styles.primary} onClick={()=>begin("approved",[latest])}>Approve guide</button>
            </>:<button onClick={()=>{setMode("Compare & edit");setEdit(copy);}}>Create new draft</button>}
        </div>}
      </div>}
    </div>
  </section>;
}
