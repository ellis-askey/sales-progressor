"use client";

import { useCallback, useLayoutEffect, useEffect, useRef, useState } from "react";
import { Users, Scales, Chats, EnvelopeSimple, LinkSimple, Eye, ArrowLeft, ArrowRight, CheckCircle, X } from "@phosphor-icons/react";
import { GlassTabs } from "@/app/dev/futureglass/liquid-glass/glass-tabs";
import { Switch } from "@/app/dev/futureglass/liquid-glass/controls/Switch";
import { Button } from "@/components/arc/button/button";
import { Skeleton } from "@/components/ui/Skeleton";
import { AutomationInformation } from "./AutomationInformation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import "@/app/dev/futureglass/futureglass.css";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { EmailPreviewFrame } from "@/components/email/EmailPreviewFrame";
import { welcomePreview, welcomeFixture, welcomeTest } from "@/app/actions/welcome-examples";
import type { Example } from "@/lib/email/welcome-examples";
import type { ProgressorChasePrefs as Preferences } from "@/lib/services/progressor-chase-prefs";
import "./welcome-automations.css";

export const messages: Record<Example, [string, string]> = {
  buyer: ["Buyer", "Alex Taylor · Buyer"],
  seller: ["Seller", "Sam Morgan · Seller"],
  solicitor: ["Milestone", "Example Legal · Seller’s solicitor"],
  raiseBuyer: ["Buyer", "Alex Taylor · Buyer"],
  raise: ["Solicitor", "Jo · Buyer’s solicitor"],
  reply: ["Replies", "Jo · Seller’s solicitor"],
  weeklyBuyer: ["Buyer", "Alex Taylor · Buyer"],
  weeklySeller: ["Seller", "Sam Morgan · Seller"],
  chain: ["Chain update", "Jamie · Connected agent"],
};

const summaries: Record<Example, string> = {
  buyer: "Due steps are chased until confirmed or flagged for you.",
  seller: "Due steps are chased until confirmed or flagged for you.",
  solicitor: "We group due steps and flag any left unanswered.",
  raiseBuyer: "We check after 7 working days and flag delays at day 13.",
  raise: "If still outstanding, we ask the solicitor on working day 10.",
  reply: "We chase outstanding replies and flag stalled enquiries.",
  weeklyBuyer: "A weekly check-in when there’s been no recent update.",
  weeklySeller: "A weekly check-in when there’s been no recent update.",
  chain: "We group confirmed steps into one update for connected agents.",
};

function EmailSkeleton() {
  return <div className="wa-skeleton" role="status" aria-label="Loading email preview">
    <Skeleton width="46%"/><Skeleton width="74%"/>
    <Skeleton variant="block" width="32%" height={22}/>
    <Skeleton width="95%"/><Skeleton width="86%"/><Skeleton width="56%"/>
    <Skeleton variant="block" width="42%" height={36}/>
  </div>;
}

type Mail = Awaited<ReturnType<typeof welcomePreview>>;
type Key = keyof Preferences;
type Props = {
  business: boolean; dark: boolean; address?: string; prefs: Preferences;
  change: (next: Preferences) => void; back: () => void;
  save: (prefs: Preferences) => Promise<{ok:boolean;error?:string}>;
  next: () => void; fixture?: string;
};

export function automationOptions(business: boolean) {
  const rows: { key:Key; title:string; detail:string; icon:typeof Eye; choices:Example[] }[] = [
    { key:"client", title:business ? "Buyer & seller chases" : "Client chases", detail:"Ask buyers and sellers to confirm outstanding steps in their portal.", icon:Users, choices:["buyer","seller"] },
    { key:"solicitor", title:"Solicitor chases", detail:business ? "Follow up on milestones and check that enquiries have been raised." : "Ask solicitors to confirm outstanding milestones.", icon:Scales, choices:business ? ["solicitor","raiseBuyer","raise"] : ["solicitor"] },
    { key:"enquiries", title:"Enquiry chases", detail:business ? "Follow up with the solicitor who owes replies." : "Check enquiries have been raised and follow up on replies.", icon:Chats, choices:business ? ["reply"] : ["raiseBuyer","raise","reply"] },
    { key:"weekly", title:"Weekly client updates", detail:"Keep buyers and sellers informed during quieter weeks.", icon:EnvelopeSimple, choices:["weeklyBuyer","weeklySeller"] },
    { key:"chain", title:"Chain updates", detail:"Share relevant progress with connected agents.", icon:LinkSimple, choices:["chain"] },
  ];
  return rows;
}

export function WelcomeAutomations({business,dark,address,prefs,change,back,save,next,fixture}: Props) {
  const rows = automationOptions(business);
  const [key, select] = useState<Example>("buyer");
  const current = rows.find(r => r.choices.includes(key))!;
  const [cache, setCache] = useState<Partial<Record<Example, Mail>>>({});
  const pending = useRef(new Map<Example, Promise<Mail>>());
  const reduced = useReducedMotion();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const [sending, setSending] = useState<Example|null>(fixture === "Sending" ? "buyer" : null);
  const [sent, setSent] = useState<Example|null>(fixture === "Success" ? "buyer" : null);
  const [problem, setProblem] = useState<{key:Example;message:string}|null>(fixture === "Failure" ? {key:"buyer",message:"We couldn’t send this test."} : null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [compact, setCompact] = useState(false);
  const [opening, setOpening] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const message = useRef<HTMLDivElement>(null);
  const mail = cache[key];
  useLayoutEffect(() => {
    if (message.current) message.current.scrollTop = 0;
  }, [key, opening, mail]);
  const count = rows.filter(r => prefs[r.key]).length;
  useLayoutEffect(() => {
    const container = root.current!;
    const scroll = container.closest(".gdw-body") ?? container.closest(".pw-card");
    if (!fixture && scroll) scroll.scrollTop = 0;
    setCompact(container.clientWidth < 810);
    const observer = new ResizeObserver(([entry]) => {
      const small = entry.contentRect.width < 810;
      setCompact(small);
      if (!small) dialog.current?.close();
    });
    observer.observe(root.current!);
    return () => observer.disconnect();
  }, [fixture]);

  // One request per example per welcome session, shared by intent and click.
  const load = useCallback((value: Example) => {
    const existing = pending.current.get(value);
    if (existing) return existing;
    const request = (fixture ? welcomeFixture(value, business, fixture === "No branding") : welcomePreview(value))
      .then(result => {
        setCache(old => ({...old, [value]: result}));
        return result;
      }).finally(() => pending.current.delete(value));
    pending.current.set(value, request);
    return request;
  }, [business, fixture]);

  useEffect(() => {
    if ((compact && !opening) || mail || fixture === "Loading") return;
    let live = true;
    if (fixture === "Unavailable" && !attempt) { setFailed(true); return; }
    load(key).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [key, mail, attempt, fixture, compact, opening, load]);
  function choose(value:Example) { if (key !== value) { setFailed(false); select(value); } }
  async function test() {
    if (sending || !mail) return;
    setSending(key); setProblem(null); setSent(null);
    try {
      const issue = fixture ? await new Promise<null>(resolve => setTimeout(() => resolve(null),800)) : await welcomeTest(key);
      if (issue) setProblem({key,message:issue});
      else setSent(key);
    } catch { setProblem({key,message:"We couldn’t send this test. Please try again."}); }
    finally { setSending(null); }
  }
  async function confirm() {
    if (saving) return;
    setSaving(true); setError("");
    try {
      const result = await save(prefs);
      if (result.ok) { if (fixture) setSaving(false); next(); return; }
      setError(result.error || "Couldn’t save your choices. Please try again.");
    } catch { setError("Couldn’t save your choices. Please try again."); }
    setSaving(false);
  }
  // Consume Escape in the innermost layer before it reaches either welcome shell.
  useEffect(() => {
    function dismiss(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      const trigger = root.current?.querySelector<HTMLButtonElement>(".ui-pop-anchor[data-open] button");
      if (!trigger && !dialog.current?.open) return;
      e.preventDefault();
      e.stopPropagation();
      if (trigger) { trigger.click(); trigger.focus({preventScroll:true}); }
      else dialog.current?.close();
    }
    document.addEventListener("keydown", dismiss, true);
    return () => document.removeEventListener("keydown", dismiss, true);
  }, []);

  const testState = sending === key ? "sending" : sent === key ? "sent" : problem?.key === key ? "failed" : "idle";
  const preview = <section className="wa-preview fg-surface-inset" aria-label="Communication preview">
    <div className="wa-bar">
      <strong>{current.title}</strong>
      {current.choices.length > 1 && <GlassTabs futureGlass size="sm" aria-label="Example email" value={key} onValueChange={choose}
        options={current.choices.map(value=>({value,label:messages[value][0]}))}/>}
      {compact && <Button type="button" size="sm" icon variant="ghost" className="wa-round" aria-label="Close example" onClick={()=>dialog.current?.close()}><X size={18}/></Button>}
    </div>
    <div className="wa-summary">
      <span key={key}>{summaries[key]}</span>
      <AutomationInformation dark={dark} portalRef={dialog} example={key}/>
    </div>
    <div className="wa-letter">
      <AnimatePresence initial={false}>
        <motion.div key={key + (mail ? "-ready" : failed ? "-error" : "-pending")} className="wa-layer"
          initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0,pointerEvents:"none"}}
          transition={{duration:reduced ? 0 : .22, ease:[.22,1,.36,1]}}>
          {mail ? <div className="wa-mail" ref={message} tabIndex={0} role="region" aria-label="Example message" data-plain={key==="raise" || key==="reply"}>
            <div className="wa-envelope">
              <strong>{mail.subject}</strong>
              <div><span>From {mail.from}</span>
                <AutomationInformation dark={dark} portalRef={dialog} sender={{business, from:mail.from}}/></div>
              <span>To {messages[key][1]}</span>
            </div>
            <EmailPreviewFrame fluid key={opening} html={mail.html} title={current.title + " example"}/>
          </div> : failed ? <div className="wa-retry" role="alert">Preview unavailable
            <Button type="button" size="sm" variant="secondary" onClick={()=>{setFailed(false);retry(n=>n+1)}}>Retry</Button>
          </div> : <EmailSkeleton/>}
        </motion.div>
      </AnimatePresence>
    </div>
    <div className="wa-bar wa-send" data-test-state={testState}>
      <span role="status"><span key={testState}>{problem?.key === key ? problem.message : sent === key ? "Sent to your account email" : "Example email"}</span></span>
      <Button type="button" size="sm" variant="secondary" loading={sending === key}
        disabled={!mail || !!sending || sent === key} onClick={test} aria-label={testState === "sending" ? "Sending test email" : undefined}>
        {sending === key ? "Sending…" : sent === key ? <><CheckCircle size={16} weight="fill"/> Test sent</> : problem?.key === key ? "Retry test" : "Send me a test email"}
      </Button>
    </div>
  </section>;
  return <div ref={root} className="wa" data-appearance="futureglass" data-theme={dark?"dark":"light"}>
    <h2>Choose what we handle for you</h2>
    <p>Preview the communications we'll send on your behalf. Choose what to automate, and stay in control at every stage.</p>
    <div className="wa-grid">
      <div className="wa-list">
        <div className="wa-bar"><strong>Automations{address && <span className="wa-address"> · {address}</span>}</strong>
          <Button type="button" size="sm" variant="ghost" disabled={saving} onClick={()=>change({client:!count,solicitor:!count,enquiries:!count,weekly:!count,chain:!count})}>
            {count ? "Switch all off" : "Use recommended settings"}
          </Button>
        </div>
        {rows.map(({key:id,title,detail,icon:Icon,choices})=>{
          const selected = id === current.key && !compact;
          const label = selected ? "Viewing example" : "See an example";
          const warm = () => {
            if (!fixture && !selected && !cache[choices[0]]) void load(choices[0]).catch(()=>{});
          };
          return <div key={id} className="wa-row">
            <span className="pw-chip" aria-hidden="true"><Icon size={16} weight="regular"/></span>
            <div><strong>{title}</strong><p>{detail}</p>
              <label className="wa-example" onMouseEnter={warm}>
                <Button type="button" icon variant={selected ? "secondary" : "ghost"} size="xs" className="wa-round"
                aria-pressed={compact ? undefined : selected} aria-haspopup={compact ? "dialog" : undefined}
                aria-label={label + " of " + title} onFocus={warm}
                onClick={()=>{
                  if (id !== current.key) choose(choices[0]);
                  if (compact) { dialog.current?.showModal(); setOpening(n=>n+1); }
                }}>
                  <Eye size={15} weight={selected?"fill":"regular"}/>
                </Button>
                <span>{label}</span>
              </label>
            </div>
            <Switch label="" ariaLabel={title} size="sm" theme={dark?"dark":"light"} color="#ff6b4a"
              checked={prefs[id]} onChange={value=>change({...prefs,[id]:value})} disabled={saving}/>
          </div>;
        })}
        <div className="wa-reassurance">
          <strong>Nothing is enabled until you confirm.</strong>
          <p>Pause or adjust your automations at any time in Settings.</p>
        </div>
      </div>
      {compact ? <dialog className="wa-sheet" ref={dialog} aria-label="Communication example">{preview}</dialog> : preview}
    </div>
    <div className="wa-foot">
      {error && <p role="alert">{error}</p>}
      <Button type="button" variant="ghost" disabled={saving} onClick={back}><ArrowLeft size={16}/> Back</Button>
      <span aria-live="polite"><AnimatedNumber value={count}/> of 5 selected</span>
      <button className="pw-cta" type="button" aria-busy={saving} disabled={saving} onClick={confirm}>
        {saving ? "Saving…" : count ? "Enable " + count + (count===1 ? " automation" : " automations") : "Continue manually"} <ArrowRight size={18} weight="bold"/>
      </button>
    </div>
  </div>;
}
