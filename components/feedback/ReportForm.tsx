"use client";
import {useEffect,useState,useRef} from "react";
import {Button} from "@/components/ui/Button";
import {CheckCircle,Paperclip} from "@phosphor-icons/react";
import styles from "./HelpPanel.module.css";

async function image(blob:Blob){
  if(!blob.size||blob.size>2900000||!["image/jpeg","image/png","image/webp"].includes(blob.type))throw Error();
  return new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(blob);
  });
}
export function ReportForm({category,back,sample}:{category:"bug"|"suggestion";back:()=>void;sample:boolean}){
  const bug=category==="bug";
  const [first,setFirst]=useState(""),[second,setSecond]=useState("");
  const [shot,setShot]=useState("");
  const [capture,setCapture]=useState(bug&&!sample?"Preparing screenshot…":"");
  const [sending,setSending]=useState(false),[sent,setSent]=useState(false),[error,setError]=useState("");
  const ticket=useRef(0),lock=useRef(false);
  useEffect(()=>{
    if(!bug||sample)return;
    const current=++ticket.current;
    const deadline=setTimeout(()=>{if(current===ticket.current){ticket.current++;setCapture("Screenshot unavailable. You can still attach an image.")}},8000);
    const timer=setTimeout(async()=>{
      try{
        const {domToBlob}=await import("modern-screenshot");
        const blob=await domToBlob(document.body,{width:window.innerWidth,height:window.innerHeight,
          type:"image/jpeg",quality:.78,scale:Math.min(1,1600/window.innerWidth),
          filter:n=>!(n instanceof Element&&n.matches(".gdw-root,[data-help-panel],input,textarea,[contenteditable=true],[data-private]"))});
        const url=await image(blob);
        if(current===ticket.current){setShot(url);setCapture("")}
      }catch{if(current===ticket.current)setCapture("No screenshot captured. You can attach an image or continue without one.")}
      finally{clearTimeout(deadline)}
    },300);
    return ()=>{clearTimeout(deadline);clearTimeout(timer);ticket.current++};
  },[bug,sample]);
  async function submit(e:React.FormEvent){
    e.preventDefault();
    if(lock.current||capture==="Preparing screenshot…"||!first.trim()||(bug&&!second.trim()))return;
    lock.current=true;ticket.current++;setSending(true);setError("");
    try{
      if(!sample){
        const ext=shot.startsWith("data:image/png")?"png":shot.startsWith("data:image/webp")?"webp":"jpg";
        const res=await fetch("/api/feedback",{method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({category,field1:first.trim(),field2:second.trim()||null,url:location.origin+location.pathname,
            viewportSize:innerWidth+"x"+innerHeight,userAgent:navigator.userAgent,
            ...(shot?{screenshotBase64:shot.split(",")[1],screenshotFilename:"screen."+ext}:{})})});
        const result=await res.json();
        if(!res.ok||!result.success){setError(res.status===422?"The screenshot couldn’t upload. Remove it or try again.":"We couldn’t save this. Your text is still here. Try again.");return}
      }
      setSent(true);
    }catch{setError("We couldn’t confirm receipt. Check your connection before trying again.")}
    finally{lock.current=false;setSending(false)}
  }
  if(sent)return <div role="status"><CheckCircle size={28}/><p>{sample?"Preview complete. Nothing was sent.":bug?"Report received. Thank you.":"Suggestion received. Thank you."}</p><Button onClick={back}>Done</Button></div>;
  return <form onSubmit={submit}>
    <label>{bug?"What were you trying to do?":"What would you change?"}
      <textarea className="agent-input" required rows={3} value={first} onChange={e=>setFirst(e.target.value)}/></label>
    <label>{bug?"What happened instead?":"Why would this help? (optional)"}
      <textarea className="agent-input" required={bug} rows={3} value={second} onChange={e=>setSecond(e.target.value)}/></label>
    {shot?<aside>
      <img src={shot} alt="Screenshot to be sent"/>
      <p>Check for private information before sending.</p>
      <Button type="button" disabled={sending} size="sm" variant="secondary" onClick={()=>{ticket.current++;setShot("");setCapture("");setError("")}}>Remove screenshot</Button>
    </aside>:<>
      {capture&&<p role="status">{capture}</p>}
      <label className={styles.file}><Paperclip/>Attach image
        <input disabled={sending} type="file" aria-label="Attach image" accept="image/png,image/jpeg,image/webp" onChange={async e=>{
          const f=e.target.files?.[0];if(!f)return;
          const mine=++ticket.current;setCapture("Preparing screenshot…");e.target.value="";
          try{const url=await image(f);if(mine===ticket.current){setShot(url);setCapture("")}}
          catch{setCapture("Choose a PNG, JPG or WebP image under 2.9 MB.")}
        }}/>
      </label>
    </>}
    {error&&<p role="alert">{error}</p>}
    <div className={styles.row}><Button variant="primary" type="submit" disabled={sending||!first.trim()||bug&&!second.trim()||capture==="Preparing screenshot…"}>{sending?"Sending…":sample?"Preview submission":bug?"Send report":"Send suggestion"}</Button></div>
  </form>
}
