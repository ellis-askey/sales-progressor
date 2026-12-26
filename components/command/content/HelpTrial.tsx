"use client";
import {useMemo,useState} from "react";
import {guides,people,roles,type Snapshot,type Person} from "@/lib/command/help/registry";
import {forReader} from "@/lib/help/filter";
import {HelpPanel} from "@/components/feedback/HelpPanel";
import {GlassDrawer} from "@/components/ui/GlassDrawer";

export function HelpTrial({data,inspect,locked}:{data:Snapshot;inspect:(id:string)=>void;locked:boolean}){
  const [open,show]=useState(false),[person,as]=useState<Person>("director"),[path,page]=useState("/agent/hub");
  const [all,features]=useState(true),[first,visit]=useState(false);
  const {articles,review}=useMemo(()=>{
    const latest=guides.map(g=>data.history.find(r=>r.guide===g.id)!).filter(r=>r&&r.decision!=="rejected");
    const articles=forReader(latest,data.fingerprints,{person,path,first,queue:all,news:all,migration:all,
      mailbox:all,messages:all&&path.includes("/sample"),hasClients:!first,file:path.includes("/sample")?"sample":undefined});
    const review=guides.map(g=>{
      const count=(event:string)=>data.metrics?.find(m=>m.guide===g.id&&m.event===event)?.total??0;
      return {id:g.id,title:latest.find(r=>r.guide===g.id)?.copy.title??g.area,no:count("unhelpful"),yes:count("helpful"),sent:count("after_help"),support:count("support"),views:count("view")};
    }).filter(r=>r.no||r.sent||r.support||r.views||r.yes).sort((a,b)=>b.sent-a.sent||b.no-a.no||b.support-a.support||b.views-a.views);
    return {articles,review};
  },[all,first,data,path,person]);
  const metrics=data.metrics??[];
  const total=(event:string)=>metrics.filter(m=>m.event===event).reduce((sum,m)=>sum+m.total,0);
  const topics=metrics.filter(m=>m.event==="enquiry").sort((a,b)=>b.total-a.total);
  const pending=data.pending??[];
  return <>
    {!!pending.length&&<details open><summary>{pending.length} application changes to review</summary>
      {pending.map(p=><div key={p.file}><b>{p.reason}</b><p>{p.question}</p><code>{p.file}</code>
        {p.ids.length?p.ids.map(id=><button key={id} disabled={locked} onClick={()=>inspect(id)}>{data.history.find(r=>r.guide===id)?.copy.title||id}</button>):<p>Not linked to a guide yet. Check whether a new guide is needed.</p>}
      </div>)}
    </details>}
    <details><summary>Where readers need help · last 30 days</summary>
      <p>{total("enquiry")} new conversations · {total("after_help")} started within 15 minutes of opening support from Help.</p>
      <p>Only consenting visits count towards usage. Topics are estimates. No message or search text is stored here.</p>
      {topics.map(m=><p key={m.guide}>{m.guide.slice(6)} · {m.total} new {m.total===1?"conversation":"conversations"}{m.total>=3?" · Check coverage":""}</p>)}
      {data.metrics?.filter(m=>m.event==="miss"&&m.guide.startsWith("topic:")).sort((a,b)=>b.total-a.total).map(m=><p key={m.guide}>{m.guide.slice(6)} · {m.total} searches without results</p>)}
      {review.length?review.map(r=><p key={r.id}><button disabled={locked} onClick={()=>inspect(r.id)}>{r.title}</button> {r.sent} conversations after Help · {r.no} unhelpful · {r.yes} helpful · {r.support} support clicks · {r.views} views</p>):<p>No guide activity recorded yet.</p>}
    </details>
    <details><summary>Try the private Help Centre</summary>
      <p>Includes matching drafts. All actions are simulated. Invitation guides appear only on their own screens.</p>
      <label>Account <select value={person} onChange={e=>as(e.target.value as Person)}>{roles.map(p=><option key={p} value={p}>{people[p]}</option>)}</select></label>{" "}
      <label>Page <select value={path} onChange={e=>page(e.target.value)}>
        {Object.entries({hub:"Hub","work-queue":"Reminders",completions:"Completions",focus:"Client care",enquiries:"Enquiries","automated-emails":"Auto emails","transactions/sample":"Sale","transactions/sample/messages":"Messages",help:"Help Centre"}).map(([p,t])=><option key={p} value={"/agent/"+p}>{t}</option>)}
      </select></label>
      <p><label><input type="checkbox" checked={all} onChange={e=>features(e.target.checked)}/> Include conditional features</label>{" "}
      <label><input type="checkbox" checked={first} onChange={e=>visit(e.target.checked)}/> First visit without clients</label></p>
      <button onClick={()=>show(true)}>Preview {articles.length} guides</button>
    </details>
    {open&&<GlassDrawer title="Private preview" open mode="modal" width={path==="/agent/help"?760:520} onClose={()=>show(false)}>
      <HelpPanel full={path==="/agent/help"} sample={articles}/>
    </GlassDrawer>}
  </>
}
