"use client";

// components/automation/AgencyChaseGrid.tsx
//
// The agency "Automated chasing" toggle grid: the 5 chases we run across a
// self-managed agency's files (Client / Solicitor / Enquiry / Weekly / Chain),
// set once in the welcome pop-up and editable here. The agency counterpart of
// BusinessAutomationForm — same grid, same copy — but it reads/writes the Agency
// flags via getAgentChasePrefs + saveAgentChasePrefsAction (which owns the 5->6
// flag mapping). Director-gated server-side by the action. (Kept as a parallel
// component so the live business form is untouched; a shared presentational grid
// is a later tidy.)

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Gauge } from "@/components/icons/ph";
import { AccountCard } from "@/components/account/chrome/AccountCard";
import { InfoTip } from "@/components/ui/InfoTip";
import { Button } from "@/components/arc/button/button";
import { useAgentToast } from "@/components/agent/AgentToaster";

const coralVars = { "--foreground": "#FF6B4A", "--background": "#ffffff" } as React.CSSProperties;
import { saveAgentChasePrefsAction } from "@/app/actions/automation";
import { LiquidToggle } from "@/components/ui/LiquidToggle";
import type { ProgressorChasePrefs } from "@/lib/services/progressor-chase-prefs";

// Agency grid adds one agency-only control on top of the shared 5 chase prefs:
// the buyer/seller step-confirmation email master (Agency.stepConfirmEmailsEnabled).
// Kept off the shared ProgressorChasePrefs so the progression-business form is
// untouched.
export type AgencyChasePrefs = ProgressorChasePrefs & { stepConfirm: boolean };

type Key = keyof AgencyChasePrefs;

const CHASES: Array<{ key: Key; title: string; desc: string; info: string }> = [
  { key: "client",    title: "Client chases",         desc: "Remind buyers and sellers to confirm outstanding steps through their portal.",
    info: "We'll remind buyers and sellers about outstanding steps through their portal. If they don't respond after the scheduled follow-ups, you'll be alerted to take over." },
  { key: "solicitor", title: "Solicitor chases",      desc: "Follow up with solicitors to confirm the steps they're responsible for.",
    info: "Follow up with solicitors on outstanding legal milestones, including contract packs, searches and replies. Chases stop once the relevant step is confirmed." },
  { key: "enquiries", title: "Enquiry chases",        desc: "Chase solicitors to raise enquiries and provide replies. You'll still be alerted if enquiries stall, even with this switched off.",
    info: "Follow up with solicitors to ensure enquiries are raised and replies are provided, helping prevent either side from holding up the sale." },
  { key: "weekly",    title: "Weekly client updates", desc: "Send buyers and sellers a short weekly update on their sale's progress.",
    info: "Keep buyers and sellers informed during quieter weeks with a short progress update, without sending unnecessary emails when there's already been activity." },
  { key: "chain",     title: "Chain updates",         desc: "Keep connected agents informed when something changes on a linked sale.",
    info: "We'll notify connected agents when important dates or statuses change on linked sales, keeping everyone informed as the chain progresses." },
  { key: "stepConfirm", title: "Step confirmation emails", desc: "Email buyers and sellers an update each time a step on their sale is confirmed.",
    info: "Every confirmed step sends buyers and sellers a short progress update through their portal. Switch this off to stop those emails across all of your sales. You and your team still see each step, and individual files or contacts can still be paused separately when this is on." },
];

export function AgencyChaseGrid({ initial }: { initial: AgencyChasePrefs }) {
  const { toast } = useAgentToast();
  const router = useRouter();
  const [state, setState] = useState<AgencyChasePrefs>(initial);
  const [saving, setSaving] = useState(false);

  const dirty = (Object.keys(state) as Key[]).some((k) => state[k] !== initial[k]);

  async function handleSave() {
    setSaving(true);
    const res = await saveAgentChasePrefsAction(state);
    setSaving(false);
    if (res.ok) { toast.success("Chase settings saved"); router.refresh(); }
    else { toast.error(res.error ?? "Couldn't save. Try again."); }
  }

  const Toggle = ({ k }: { k: Key }) => (
    <LiquidToggle
      checked={state[k]}
      onChange={(next) => setState((s) => ({ ...s, [k]: next }))}
      width={42}
      height={24}
      color={"var(--agent-coral-deep, #FF6B4A)"}
      aria-label="Toggle"
    />
  );

  const saveButton = (cls: string) => (
    <Button variant="primary" size="sm" className={cls} onClick={handleSave} disabled={!dirty} loading={saving} style={coralVars}>
      Save changes
    </Button>
  );

  return (
    <AccountCard
      icon={<Gauge size={20} weight="bold" />}
      title="What we chase"
      subtitle="Choose which chases we handle for you. Switch off anything you'd rather manage yourself."
      headerAction={saveButton("acg-save-desktop")}
    >
      <div className="acg-group">
        {CHASES.map((c) => (
          <div key={c.key} className="acg-row">
            <div className="acg-tx">
              <span className="acg-t">{c.title}<InfoTip label={c.title}>{c.info}</InfoTip></span>
              <span className="acg-d">{c.desc}</span>
            </div>
            <Toggle k={c.key} />
          </div>
        ))}
      </div>

      <p className="acg-note">When a chase is switched off, no automated emails are sent for that chase. Anything needing your attention will still appear in your reminders.</p>

      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 18 }}>
        {saveButton("acg-save-mobile")}
      </div>

      <style>{`
        .acg-group { display: flex; flex-direction: column; border-radius: 14px; overflow: hidden; border: 1px solid rgba(0,0,0,0.08); }
        .acg-row { display: flex; gap: 14px; align-items: flex-start; padding: 15px; background: #fff; border-top: 1px solid rgba(0,0,0,0.07); }
        .acg-row:first-child { border-top: 0; }
        .acg-tx { flex: 1; min-width: 0; }
        .acg-t { display: block; font-size: 13.8px; font-weight: 700; color: var(--agent-text-primary); letter-spacing: -0.2px; }
        .acg-d { display: block; margin-top: 3px; font-size: 12.5px; line-height: 1.45; color: var(--agent-text-muted); }
        .acg-note { margin: 12px 2px 0; font-size: 12px; line-height: 1.5; color: var(--agent-text-tertiary); }
        .acg-save-mobile { display: none; }
        @media (max-width: 640px) {
          .acg-save-desktop { display: none !important; }
          .acg-save-mobile { display: inline-flex !important; }
        }
      `}</style>
    </AccountCard>
  );
}
