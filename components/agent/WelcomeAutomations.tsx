"use client";

import { useCallback, useLayoutEffect, useEffect, useRef, useState } from "react";
import { Users, Scales, Chats, EnvelopeSimple, LinkSimple, Eye, ArrowLeft, ArrowRight, CheckCircle, Info, X } from "@phosphor-icons/react";
import { GlassTabs } from "@/app/dev/futureglass/liquid-glass/glass-tabs";
import { Switch } from "@/app/dev/futureglass/liquid-glass/controls/Switch";
import { Button } from "@/components/arc/button/button";
import { AccountPrimaryButton } from "@/components/ui/AccountPrimaryButton";
import { Skeleton } from "@/components/ui/Skeleton";
import { Popover } from "@/components/ui/Popover";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import "@/app/dev/futureglass/futureglass.css";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { EmailPreviewFrame } from "@/components/email/EmailPreviewFrame";
import { welcomePreview, welcomeFixture, welcomeTest } from "@/app/actions/welcome-examples";
import type { Example } from "@/lib/email/welcome-examples";
import type { ProgressorChasePrefs as Preferences } from "@/lib/services/progressor-chase-prefs";
import "./welcome-automations.css";

const raiseRule = "If enquiries haven’t been raised, we ask the buyer after 7 working days from searches being ordered. We follow up with their solicitor 3 working days later. At 13 working days we stop and flag it for you.";
const clientRule = "We follow up on due steps at the interval set for each step. Confirmation stops reminders. We flag unanswered steps after the final response window or 14 days of silence, whichever comes first.";
const weeklyRule = "We check active sales weekly. If you’ve already sent an update in the past 7 days, we skip it. Paused or unsubscribed clients are excluded. This example shows the standard check-in.";
const messages: Record<Example, [string,string,string]> = {
  buyer: ["Buyer","Alex Taylor · Buyer",clientRule],
  seller: ["Seller","Sam Morgan · Seller",clientRule],
  solicitor: ["Milestone","Example Legal · Seller’s solicitor","We group due steps and follow up at the configured working-day interval. Confirmation stops reminders. If the last reminder goes unanswered, we flag the step for you."],
  raiseBuyer: ["Buyer","Alex Taylor · Buyer",raiseRule],
  raise: ["Solicitor","Jo · Buyer’s solicitor",raiseRule],
  reply: ["Replies","Jo · Seller’s solicitor","For outstanding replies, the first chase is due after 6 working days, then every 5. A recent touch changes the timing. After 13 working days without progress we stop and flag it for you."],
  weeklyBuyer: ["Buyer","Alex Taylor · Buyer",weeklyRule],
  weeklySeller: ["Seller","Sam Morgan · Seller",weeklyRule],
  chain: ["Chain update","Jamie · Connected agent","When a relevant step is confirmed, we group updates over 10 minutes for the connected agent. There’s no repeat chase or escalation."],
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

export function WelcomeAutomations({business,dark,address,prefs,change,back,save,next,fixture}: Props) {
  const rows: { key:Key; title:string; detail:string; icon:typeof Eye; choices:Example[] }[] = [
    { key:"client", title:business ? "Buyer & seller chases" : "Client chases", detail:"Ask buyers and sellers to confirm outstanding steps in their portal.", icon:Users, choices:["buyer","seller"] },
    { key:"solicitor", title:"Solicitor chases", detail:business ? "Follow up on milestones and check that enquiries have been raised." : "Ask solicitors to confirm outstanding milestones.", icon:Scales, choices:business ? ["solicitor","raiseBuyer","raise"] : ["solicitor"] },
    { key:"enquiries", title:"Enquiry chases", detail:business ? "Follow up with the solicitor who owes replies." : "Check enquiries have been raised and follow up on replies.", icon:Chats, choices:business ? ["reply"] : ["raiseBuyer","raise","reply"] },
    { key:"weekly", title:"Weekly client updates", detail:"Keep buyers and sellers informed during quieter weeks.", icon:EnvelopeSimple, choices:["weeklyBuyer","weeklySeller"] },
    { key:"chain", title:"Chain updates", detail:"Share relevant progress with connected agents.", icon:LinkSimple, choices:["chain"] },
  ];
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
  const mail = cache[key];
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

  function info(title: string, copy: string) {
    return <Popover portalRef={dialog} preset="popover" bare neutral zIndex={1800} width={260}
      placement="bottom-end" restoreTriggerFocus
      trigger={open => <Button type="button" icon size="xs" variant="ghost" className="wa-round"
        aria-expanded={open} aria-label={title}><Info size={16}/></Button>}>
      <div className="wa-info" data-theme={dark?"dark":"light"}><strong>{title}</strong><p>{copy}</p></div>
    </Popover>;
  }
  const preview = <section className="wa-preview fg-surface-inset" aria-label="Communication preview">
    <div className="wa-bar">
      <strong>{current.title}</strong>
      {current.choices.length > 1 && <GlassTabs futureGlass size="sm" aria-label="Example email" value={key} onValueChange={choose}
        options={current.choices.map(value=>({value,label:messages[value][0]}))}/>}
      {compact && <Button type="button" size="sm" icon variant="ghost" className="wa-round" aria-label="Close example" onClick={()=>dialog.current?.close()}><X size={18}/></Button>}
    </div>
    <div className="wa-summary">
      <span key={key}>{summaries[key]}</span>
      {info("When this sends",messages[key][2])}
    </div>
    <div className="wa-letter">
      <AnimatePresence initial={false}>
        <motion.div key={key + (mail ? "-ready" : failed ? "-error" : "-pending")} className="wa-layer"
          initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0,pointerEvents:"none"}}
          transition={{duration:reduced ? 0 : .2, ease:[.22,1,.36,1]}}>
          {mail ? <div className="wa-mail" tabIndex={0} role="region" aria-label="Example message" data-plain={key==="raise" || key==="reply"}>
            <div className="wa-envelope">
              <strong>{mail.subject}</strong>
              <div><span>From {mail.from}</span>
                {info("Sender details", (business
                  ? "This example uses the platform address. Live sales use the client agency’s sender and branding where configured."
                  : "We use your agency’s sending details where available. Otherwise we use the Sales Progressor address.") +
                  " Tests come from Sales Progressor and go only to your verified account email. Links are disabled.")}</div>
              <span>To {messages[key][1]}</span>
            </div>
            <EmailPreviewFrame key={opening} html={mail.html} title={current.title + " example"}/>
          </div> : failed ? <div className="wa-retry" role="alert">Preview unavailable
            <Button type="button" size="sm" variant="secondary" onClick={()=>{setFailed(false);retry(n=>n+1)}}>Retry</Button>
          </div> : <EmailSkeleton/>}
        </motion.div>
      </AnimatePresence>
    </div>
    <div className="wa-bar wa-send">
      <span role="status">{problem?.key === key ? problem.message : sent === key ? "Sent to your account email" : "Example email"}</span>
      <Button type="button" size="sm" variant="secondary" loading={sending === key}
        disabled={!mail || !!sending || sent === key} onClick={test}>
        {sending === key ? "Sending…" : sent === key ? <><CheckCircle size={16} weight="fill"/> Test sent</> : problem?.key === key ? "Retry test" : "Send me a test email"}
      </Button>
    </div>
  </section>;
  return <div ref={root} className="wa" data-theme={dark?"dark":"light"}>
    <h2>Choose what we handle for you</h2>
    <p>{address ? "For " + address + " and your future sales." : business ? "For the sales your business progresses." : "For the sales your agency manages."} Confirm to apply your choices. You can pause them later in Settings.</p>
    <div className="wa-grid">
      <div className="wa-list">
        <div className="wa-bar"><strong>Automations</strong>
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
            <Icon size={18} aria-hidden/>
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
      </div>
      {compact ? <dialog className="wa-sheet" ref={dialog} aria-label="Communication example">{preview}</dialog> : preview}
    </div>
    <div className="wa-foot">
      {error && <p role="alert">{error}</p>}
      <Button type="button" variant="ghost" disabled={saving} onClick={back}><ArrowLeft size={16}/> Back</Button>
      <span aria-live="polite"><AnimatedNumber value={count}/> of 5 selected</span>
      <AccountPrimaryButton type="button" loading={saving} disabled={saving} onClick={confirm}>
        {saving ? "Saving…" : count ? "Enable " + count + (count===1 ? " automation" : " automations") : "Continue manually"} <ArrowRight size={17} weight="bold"/>
      </AccountPrimaryButton>
    </div>
  </div>;
}
