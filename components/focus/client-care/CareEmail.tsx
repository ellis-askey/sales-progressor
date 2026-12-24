"use client";

import {useShellFeedback} from "@/components/layout/futureglass/shell-feedback";
import {useAgentToast} from "@/components/agent/AgentToaster";
import {useState} from "react";
import {ComposeEmailModal} from "@/components/compose/ComposeEmailModal";
import type {ComposeRecipient} from "@/lib/services/compose-recipients";
import {textToHtml} from "@/lib/chase/rich-text";
import {assess,display,today,type Side} from "./care";

export function CareEmail({row,fail,close,save,minimized,minimize,stackIndex}:{
  row:Side;fail:boolean;close:()=>void;save:(row:Side,msg:string)=>void;
  minimized:boolean;minimize:(v:boolean)=>void;stackIndex:number;
}){
  const feedback=useShellFeedback(),{toast}=useAgentToast();
  const [attempted,retry]=useState(false);
  if(row.transactionId)return <ComposeEmailModal open frame="floating" onClose={close}
    minimized={minimized} stackIndex={stackIndex} onMinimize={()=>minimize(true)} onRestore={()=>minimize(false)}
    onSendConfirmation={message=>{if(!feedback.notify(message).id)toast.success(message)}}
    initialTransactionId={row.transactionId}
    initialToContactIds={row.people.filter(p=>p.email&&p.id).sort((a,b)=>Number(b.name===row.primary)-Number(a.name===row.primary)).map(p=>p.id!)}/>;
  const side=row.side==="Buyer"?"purchaser":"vendor";
  const recipients:ComposeRecipient[]=row.people
    .filter((p,i,people)=>p.email&&people.findIndex(other=>other.email.toLowerCase()===p.email.toLowerCase())===i)
    .sort((a,b)=>Number(b.name===row.primary)-Number(a.name===row.primary))
    .map((p,index)=>({id:"sample-"+row.id+"-"+index,name:p.name,email:p.email,
      kind:side,side,roleLabel:row.side,group:"sale",avatarUrl:null}));
  const address=row.address+", "+row.town;
  const progress=assess(row,5).recent.map(e=>e.title+" ("+display(e.at)+").");
  if(row.waiting)progress.push(row.waiting);
  return <ComposeEmailModal open frame="floating" onClose={close}
    minimized={minimized} stackIndex={stackIndex} onMinimize={()=>minimize(true)} onRestore={()=>minimize(false)}
    shareSummaryHtml={textToHtml(progress.join("\n"))}
    devSeed={{
      ctx:{
        sale:{id:"preview-"+row.id,address,line1:row.address,location:row.town,photoPath:null},
        recipients,fromEmail:"Alex Morgan <alex@example.com>",photoUrl:row.photo,
      },
      to:recipients.map(rec=>({email:rec.email,name:rec.name,rec})),
      subject:"Update on "+address,
      bodyHtml:'<p><br></p><p><br></p><p><br></p><p data-cem-signoff="1">Kind regards,</p><div data-cem-sig="1"><strong>Alex Morgan</strong><br>Sales Progressor</div>',
      simulate(sent){
        if(fail&&!attempted){retry(true);return "Couldn’t send. Your draft is still here. Try again."}
        const clients=recipients.filter(r=>sent.recipients.includes(r.email.toLowerCase()));
        if(!clients.length)return "Include a "+row.side.toLowerCase()+" from this file to record contact.";
        save({...row,until:undefined,reason:row.paused?row.reason:undefined,
          events:[{kind:"personal",title:"Email to "+clients.map(c=>c.name).join(" & "),at:today,text:sent.subject+" — "+sent.text},...row.events]},"Email simulated");
      },
    }}
  />;
}
