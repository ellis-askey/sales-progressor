"use client";

// The owner's "Your team" roster: one row per business member with a two-way
// Own-files / All-sales toggle. The owner's own row is locked to All sales. Visual
// language + hover-lift rows + SectionReveal entrance match the Clients workspace;
// the segmented toggle reuses the app's coral/cream treatment.
//
// Header is AccountPageHeader (same as every other settings tab) with a
// "Back to progression" link top-right, so the Back affordance is consistent
// across the settings area (critique #183). The invite control sits in its own
// actions row above the list.

import { useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Clock, UserPlus } from "@/components/icons/ph";
import { SectionReveal } from "@/components/hub/SectionReveal";
import {useClientToast} from "./ClientFeedback";
import {LabelInput} from "@/components/ui/LabelInput";
import {Button} from "@/components/arc/button/button";
import {ContactAvatar} from "@/components/ui/Avatar";
import {GlassTabs} from "@/components/futureglass/liquid-glass/glass-tabs";
import {isValidEmail,cleanEmail} from "@/lib/utils";
import "./client-settings.css";
import { AccountPageHeader } from "@/components/account/chrome/AccountPageHeader";
import { UserAvatar } from "@/components/ui/Avatar";
import { titleCaseKeepAcronyms } from "@/lib/utils";
import { extractFirstName } from "@/lib/contacts/displayName";
import { setBusinessMemberViewAllAction, inviteTeamMemberAction, removeTeamMemberAction, cancelTeamInviteAction, reinstateTeamMemberAction, resendTeamInviteAction } from "@/app/actions/progression-clients";
import type { BusinessTeamMember } from "@/lib/services/progression-clients";
import { GlassDrawer } from "@/components/ui/GlassDrawer";

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");
}

export function BusinessTeamView({ team, demo=false, glass = false }: { demo?:boolean;team: BusinessTeamMember[]; glass?: boolean }) {
  const router = useRouter();
  const {toast}=useClientToast(glass);
  const [issue,report]=useState("");
  const [pending, startTransition] = useTransition();
  // Optimistic see-all state per member, so the toggle responds instantly.
  const [viewAll, setViewAll] = useState<Record<string, boolean>>(
    () => Object.fromEntries(team.map((m) => [m.id, m.canViewAllFiles])),
  );
  const [savingId, setSavingId] = useState<string | null>(null);
  // Invite form + per-row remove confirm.
  const [inviting, setInviting] = useState(false);
  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  // Invite goes through a confirm step so the £39/month seat is never added by
  // surprise (founder, 2026-10-07).
  const [confirming, setConfirming] = useState(false);

  function openConfirm() {
    if (inviteName.trim() && inviteEmail.trim() && !pending) setConfirming(true);
  }

  function invite() {
    const name = inviteName.trim();
    const email = inviteEmail.trim();
    if (!name || !email || pending) return;
    const fd = new FormData();
    fd.append("name", name);
    fd.append("email", email);
    startTransition(async () => {
      if(demo){setConfirming(false);setInviting(false);report("Example only. No invitation sent.");return}
      const res = await inviteTeamMemberAction(fd).catch(()=>({ok:false as const,error:"Invitation unconfirmed. Check your team before retrying."}));
      if (res.ok) {
        setConfirming(false); setInviting(false); setInviteName(""); setInviteEmail("");
        if (res.warning) toast.warning(res.warning);
        else if(glass)toast.success("Invitation submitted");
        else toast.success("Invite sent", { description: `We've emailed ${email} a set-up link.` });
        router.refresh();
      } else {
        if(glass)report(res.error);else toast.error(res.error);
      }
    });
  }

  function remove(member: BusinessTeamMember) {
    if(demo){setConfirmRemoveId(null);report("Removal simulated.");return}
    if (pending) return;
    startTransition(async () => {
      // A pending invite (never accepted) is cancelled outright — the row goes and
      // the £39 seat drops; an accepted member is deactivated (keeps the row).
      const res = await (member.pending
        ? cancelTeamInviteAction(member.id)
        : removeTeamMemberAction(member.id)).catch(()=>({ok:false as const,error:"Could not confirm the change. Check your team before retrying."}));
      if (res.ok) {
        setConfirmRemoveId(null);
        if (res.warning) toast.warning(res.warning);
        else toast.success(member.pending ? `Invite to ${member.name} cancelled` : `${member.name} removed`);
        router.refresh();
      } else { toast.error(res.error); }
    });
  }

  function reinstate(member: BusinessTeamMember) {
    if(demo){report("Reinstatement simulated.");return}
    if (pending) return;
    startTransition(async () => {
      const res = await reinstateTeamMemberAction(member.id).catch(()=>({ok:false as const,error:"Reinstatement unconfirmed. Check your team before retrying."}));
      if (res.ok) { if(res.warning)toast.warning(res.warning);else toast.success(`${member.name} reinstated`); router.refresh(); }
      else { toast.error(res.error); }
    });
  }

  function resend(member: BusinessTeamMember) {
    if(demo){report("Resend simulated.");return}
    if (pending) return;
    startTransition(async () => {
      const res = await resendTeamInviteAction(member.id).catch(()=>({ok:false as const,error:"Invitation unconfirmed. Please retry."}));
      if (res.ok) { if(glass)toast.success("Invitation submitted");else toast.success(`Invite resent to ${member.name}`, { description: `We've emailed ${member.email} a fresh set-up link.` }); router.refresh(); }
      else { toast.error(res.error); }
    });
  }

  function setMember(member: BusinessTeamMember, next: boolean) {
    if (member.role === "owner" || viewAll[member.id] === next || pending) return;
    const prev = viewAll[member.id];
    if(demo){setViewAll(v=>({...v,[member.id]:next}));return}
    if(!glass)setViewAll((v) => ({ ...v, [member.id]: next }));
    setSavingId(member.id);
    startTransition(async () => {
      const res = await setBusinessMemberViewAllAction(member.id, next).catch(()=>({ok:false as const,error:"File access could not be confirmed."}));
      setSavingId(null);
      if (res.ok) {
        if(glass){setViewAll(v=>({...v,[member.id]:next}));toast.success("File access updated")}
        router.refresh();
      } else {
        setViewAll((v) => ({ ...v, [member.id]: prev })); // revert
        toast.error(res.error);
      }
    });
  }

  // Shared title + body + footer for the invite confirm, rendered identically by
  // the bespoke bt-cf overlay and the forward GlassDrawer (critique #271).
  const confirmTitle = <>Add <span className="nm">{inviteName.trim()}</span> to your team?</>;
  const confirmBody = (
    <>
            <p className="bt-cf-text">We&apos;ll email <strong>{inviteEmail.trim()}</strong> a link to set up their account. They can start progressing your sales as soon as they&apos;re set up.</p>
            <div className="bt-cf-cost">
              <span className="lab">
                <span className="k">Additional team member</span>
                <span className="s">£39/month while {extractFirstName(inviteName.trim())} is on your team. Remove anytime.</span>
              </span>
              <span className="amt">+£39<small>&nbsp;/mo</small></span>
            </div>
    </>
  );
  const confirmButtons = (
    <>
              <button type="button" className="agent-btn agent-btn-neutral agent-btn-md" onClick={() => setConfirming(false)} disabled={pending}>Cancel</button>
              <button type="button" className="agent-btn agent-btn-primary agent-btn-md" style={{ flex: 1 }} onClick={invite} disabled={pending}>{pending ? "Sending…" : "Send invite · +£39/mo"}</button>
    </>
  );

  if(glass)return <div className="client-team" data-appearance="futureglass">
    <section className="fg-surface">
      <header><div><h2>Your team</h2><p>Choose who can see all sales or only their assigned files.</p></div>
        <Button variant="accountPrimary" onClick={()=>{report("");setInviting(true)}}>Invite teammate</Button></header>
      {issue&&!confirming&&<p role="status">{issue}</p>}
      {team.map(m=><div className="client-member" key={m.id}>
        <ContactAvatar identityRole="agent" image={m.image} contact={{name:m.name}} size={36}/>
        <div><strong>{m.name}{m.isYou?" (you)":""}</strong><p>{m.email}</p><small>{m.removed?"Removed":m.pending?"Setup pending":m.role==="owner"?"Owner · All sales":"Progressor"}</small></div>
        {m.role!=="owner"&&<div className="client-options">
          {m.removed?<Button variant="secondary" disabled={pending} onClick={()=>reinstate(m)}>Reinstate · £39/month</Button>:<>
            <GlassTabs size="sm" futureGlass aria-label={"File access for "+m.name} value={viewAll[m.id]?"all":"own"} options={[{label:"Own files",value:"own"},{label:"All sales",value:"all"}]} onValueChange={v=>setMember(m,v==="all")}/>
            {savingId===m.id&&<span role="status">Saving…</span>}
            {m.pending&&<Button variant="ghost" disabled={pending} onClick={()=>resend(m)}>Resend</Button>}
            {confirmRemoveId===m.id?<><Button variant="ghost" onClick={()=>setConfirmRemoveId(null)}>Keep</Button><Button variant="danger" disabled={pending} onClick={()=>remove(m)}>{m.pending?"Confirm cancellation":"Confirm removal"}</Button></>:<Button variant="ghost" onClick={()=>setConfirmRemoveId(m.id)}>{m.pending?"Cancel invitation":"Remove"}</Button>}
          </>}
        </div>}
      </div>)}
    </section>
    {inviting&&<GlassDrawer open mode="modal" zLayer="default" title={confirming?"Confirm teammate":"Invite a teammate"} onClose={()=>{if(!pending){setInviting(false);setConfirming(false)}}} dismissOnBackdrop={!pending}
      footer={<div className="client-options"><Button variant="ghost" disabled={pending} onClick={()=>confirming?setConfirming(false):setInviting(false)}>{confirming?"Back":"Cancel"}</Button>
        <Button variant="accountPrimary" loading={pending} disabled={!inviteName.trim()||!isValidEmail(inviteEmail)} onClick={confirming?invite:openConfirm}>{confirming?"Send invite · £39/month":"Review invitation"}</Button></div>}>
        <div className="client-team">
        {confirming?<p>Invite {inviteName} at {inviteEmail}?</p>:<>
          <LabelInput label="Full name" size="app" density="standard" fullWidth value={inviteName} onChange={e=>setInviteName(e.target.value)} onBlur={()=>setInviteName(titleCaseKeepAcronyms(inviteName.trim()))}/>
          <LabelInput label="Email address" type="email" size="app" density="standard" fullWidth value={inviteEmail} onChange={e=>setInviteEmail(cleanEmail(e.target.value)??"")}/>
          {inviteEmail&&!isValidEmail(inviteEmail)&&<p role="alert">Enter a valid email address.</p>}
        </>}
        <p>Each additional teammate costs £39 per month until removed.</p>
        {issue&&<p role="alert">{issue}</p>}</div>
    </GlassDrawer>}
  </div>;
  return (
    <div className="bt">
      <AccountPageHeader
        title="Your team"
        subtitle="Who's in your business, and how much of your book each person can see."
        backLabel="Back to progression"
      />

      <SectionReveal order={0}>
        <div className="bt-actions">
          <button type="button" className="bt-invite-btn" onClick={() => setInviting((v) => !v)}>
            <span className="bt-invite-ico" aria-hidden>👤</span> Invite teammate
          </button>
          {inviting && (
            <div className="bt-invite-form">
              <input
                className="bt-inp" placeholder="Their name" value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                onBlur={() => setInviteName((n) => titleCaseKeepAcronyms(n))}
                disabled={pending} autoFocus
              />
              <input
                className="bt-inp" type="email" placeholder="their@email.co.uk" value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                onBlur={() => setInviteEmail((v) => v.trim().toLowerCase())}
                onKeyDown={(e) => { if (e.key === "Enter") openConfirm(); }} disabled={pending}
              />
              <button type="button" className="agent-btn agent-btn-primary agent-btn-sm" onClick={openConfirm} disabled={pending || !inviteName.trim() || !inviteEmail.trim()}>
                {pending ? "Sending…" : "Send invite"}
              </button>
              <button type="button" className="agent-btn agent-btn-ghost agent-btn-sm" onClick={() => { setInviting(false); setInviteName(""); setInviteEmail(""); }} disabled={pending}>
                Cancel
              </button>
              <p className="bt-note">
                <span className="bt-note-pill">+£39/mo</span>
                Each additional team member is £39 per month. Add or remove team members at any time.
              </p>
            </div>
          )}
        </div>
      </SectionReveal>

      <SectionReveal order={1}>
        <div className="bt-rows">
          {team.filter((m) => !m.removed).map((m) => {
            const on = viewAll[m.id];
            const isOwner = m.role === "owner";
            return (
              <div key={m.id} className="bt-row">
                {/* Owners keep the polished coral initials circle (their photo if
                    they have one); team members use the usual default avatar art,
                    which swaps to their photo once they upload one (critique #182). */}
                {isOwner ? (
                  <span className="bt-av bt-av-owner">
                    {m.image
                      ? <img src={m.image} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: `${m.imageFocusX}% ${m.imageFocusY}%`, display: "block" }} />
                      : initials(m.name)}
                  </span>
                ) : (
                  <UserAvatar user={{ name: m.name, image: m.image, imageFocusX: m.imageFocusX, imageFocusY: m.imageFocusY }} size={42} className="bt-av-shell" />
                )}

                <div className="bt-body">
                  {/* Role as plain text, top-right on the name's line (critique
                      #184): no pill background, sentence case. Owner coral,
                      Progressor muted. The email then gets the full row width. */}
                  <div className="bt-head">
                    <div className="bt-name">{m.name}</div>
                    <span className={`bt-role${isOwner ? " owner" : ""}`}>{isOwner ? "Owner" : "Progressor"}</span>
                  </div>
                  <div className="bt-email">{m.email}</div>

                  <div className="bt-controls">
                    {m.pending && <span className="bt-pending"><Clock size={11} weight="bold" /> Invite sent</span>}
                    <div className={`bt-seg${isOwner ? " locked" : ""}${savingId === m.id ? " saving" : ""}`} role="group" aria-label="File visibility">
                      <button
                        type="button"
                        className={`bt-seg-btn${!on && !isOwner ? " on-own" : ""}`}
                        aria-pressed={!on}
                        disabled={isOwner || pending}
                        onClick={() => setMember(m, false)}
                      >
                        Own files
                      </button>
                      <button
                        type="button"
                        className={`bt-seg-btn${on || isOwner ? " on-all" : ""}`}
                        aria-pressed={on || isOwner}
                        disabled={isOwner || pending}
                        onClick={() => setMember(m, true)}
                      >
                        All sales
                      </button>
                    </div>
                    {!isOwner && (
                      confirmRemoveId === m.id ? (
                        <div className="bt-rm-confirm">
                          <button type="button" className="bt-rm-yes" onClick={() => remove(m)} disabled={pending}>{pending ? "…" : (m.pending ? "Cancel invite" : "Remove")}</button>
                          <button type="button" className="bt-rm-no" onClick={() => setConfirmRemoveId(null)} disabled={pending}>Keep</button>
                        </div>
                      ) : (
                        <>
                          {m.pending && <button type="button" className="bt-resend" onClick={() => resend(m)} disabled={pending} title={`Resend invite to ${m.name}`}>Resend</button>}
                          <button type="button" className="bt-rm" onClick={() => setConfirmRemoveId(m.id)} title={m.pending ? "Cancel invite" : "Remove teammate"} aria-label={m.pending ? `Cancel invite to ${m.name}` : `Remove ${m.name}`}>{m.pending ? "Cancel invite" : "Remove"}</button>
                        </>
                      )
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </SectionReveal>

      {team.some((m) => m.removed) && (
        <SectionReveal order={2}>
          <div className="bt-removed">
            <p className="bt-removed-h">Removed</p>
            {team.filter((m) => m.removed).map((m) => (
              <div key={m.id} className="bt-removed-row">
                <div className="bt-removed-who">
                  <span className="bt-removed-name">{m.name}</span>
                  <span className="bt-removed-email">{m.email}</span>
                </div>
                <button type="button" className="agent-btn agent-btn-neutral agent-btn-sm" onClick={() => reinstate(m)} disabled={pending}>
                  {pending ? "…" : "Reinstate"}
                </button>
              </div>
            ))}
          </div>
        </SectionReveal>
      )}

      <SectionReveal order={3}>
        <p className="bt-foot">A team member on <strong>Own files</strong> sees only the sales assigned to them. The change takes effect the next time they open a page. The owner always sees everything.</p>
      </SectionReveal>

      {/* Invite confirmation — names the £39/month seat before it's added. */}
      {confirming && (glass ? (
        <GlassDrawer
          open
          mode="modal"
          zLayer="default"
          onClose={() => { if (!pending) setConfirming(false); }}
          dismissOnBackdrop={!pending}
          title={confirmTitle}
          footer={<div style={{ display: "flex", gap: 10, width: "100%" }}>{confirmButtons}</div>}
        >
          {confirmBody}
        </GlassDrawer>
      ) : createPortal(
        <div className="bt-cf-overlay" onClick={() => { if (!pending) setConfirming(false); }}>
          <div className="bt-cf" role="dialog" aria-modal="true" aria-label="Confirm teammate invite" onClick={(e) => e.stopPropagation()}>
            <div className="bt-cf-ico" aria-hidden><UserPlus size={30} weight="bold" /></div>
            <h3 className="bt-cf-title">{confirmTitle}</h3>
            {confirmBody}
            <div className="bt-cf-actions">
              {confirmButtons}
            </div>
          </div>
        </div>,
        document.body,
      ))}

      <style>{`
        .bt { width: 100%; display: flex; flex-direction: column; gap: 20px; max-width: 760px; }

        /* Invite control row (above the list) */
        .bt-actions { display: flex; flex-direction: column; align-items: flex-start; gap: 0; }
        /* Exactly the client-page "Invite a colleague" button (.cp-primary): coral
           gradient + top sheen, with the 👤 bust emoji (renders as a dark/navy
           avatar). agent-btn-sm dimensions. */
        .bt-invite-btn { display: inline-flex; align-items: center; justify-content: center; gap: 7px; height: 32px; padding: 0 12px; border-radius: var(--agent-radius-md, 8px); border: none; font-family: inherit; font-size: var(--agent-text-body-sm, 13px); font-weight: 600; line-height: 1; white-space: nowrap; color: var(--agent-text-on-coral, #fff); cursor: pointer; flex-shrink: 0; background: linear-gradient(180deg, var(--agent-coral) 0%, var(--agent-coral-deep) 100%); box-shadow: inset 0 1px 0 rgba(255,255,255,0.28), 0 4px 16px rgba(var(--agent-coral-rgb),0.28); transition: filter .14s ease, transform .14s ease, box-shadow .14s ease; }
        .bt-invite-btn:hover { filter: brightness(1.04); transform: translateY(-1px); box-shadow: inset 0 1px 0 rgba(255,255,255,0.28), 0 6px 20px rgba(var(--agent-coral-rgb),0.38); }
        .bt-invite-btn:active { transform: scale(0.98); }
        .bt-invite-ico { font-size: 14px; line-height: 1; }
        .bt-invite-form { display: flex; gap: 9px; flex-wrap: wrap; align-items: center; margin-top: 14px; padding: 14px 16px; border-radius: 14px; border: 1px solid var(--agent-border-subtle); background: var(--agent-glass-bg, rgba(255,255,255,0.5)); align-self: stretch; }
        .bt-inp { flex: 1; min-width: 160px; padding: 9px 12px; font-size: 13.5px; color: var(--agent-text-primary); background: var(--agent-surface, #fff); border: 1px solid var(--agent-border-strong, rgba(0,0,0,0.16)); border-radius: 9px; outline: none; }
        .bt-inp:focus { border-color: var(--agent-coral); }

        .bt-pending { display: inline-flex; align-items: center; gap: 4px; font-size: 10.5px; font-weight: 700; color: #B5831E; background: rgba(181,131,30,0.12); padding: 3px 8px; border-radius: 999px; flex-shrink: 0; }
        :root[data-theme="dark"] .bt-pending { color: #E0B050; }
        .bt-rm { font-family: inherit; font-size: 12px; font-weight: 650; padding: 7px 11px; border-radius: 9px; border: 1px solid var(--agent-border-subtle); background: transparent; color: var(--agent-text-muted); cursor: pointer; flex-shrink: 0; transition: color .15s, border-color .15s; }
        .bt-rm:hover { color: var(--agent-coral-ink, #BE3C1C); border-color: var(--agent-coral-ink, #BE3C1C); }
        .bt-resend { font-family: inherit; font-size: 12px; font-weight: 650; padding: 7px 11px; border-radius: 9px; border: 1px solid var(--agent-border-subtle); background: transparent; color: var(--agent-text-muted); cursor: pointer; flex-shrink: 0; transition: color .15s, border-color .15s; }
        .bt-resend:hover { color: var(--agent-coral-deep, #E2452A); border-color: var(--agent-coral-deep, #E2452A); }
        .bt-resend:disabled { opacity: .5; cursor: default; }
        .bt-rm-confirm { display: inline-flex; gap: 6px; flex-shrink: 0; }
        .bt-rm-yes { font-family: inherit; font-size: 12px; font-weight: 700; padding: 7px 11px; border-radius: 9px; border: none; background: var(--agent-coral-ink, #BE3C1C); color: #fff; cursor: pointer; }
        .bt-rm-yes:disabled { opacity: 0.6; cursor: default; }
        .bt-rm-no { font-family: inherit; font-size: 12px; font-weight: 650; padding: 7px 11px; border-radius: 9px; border: 1px solid var(--agent-border-subtle); background: transparent; color: var(--agent-text-muted); cursor: pointer; }

        .bt-rows { display: flex; flex-direction: column; gap: 10px; }
        .bt-row {
          display: flex; align-items: flex-start; gap: 14px; padding: 13px 16px; border-radius: 16px;
          border: 1px solid var(--agent-border-subtle); background: var(--agent-glass-bg, rgba(255,255,255,0.5));
          -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px);
          transition: transform .2s cubic-bezier(.22,1,.36,1), box-shadow .2s, border-color .2s;
        }
        .bt-row:hover { transform: translateY(-2px); border-color: var(--agent-border-default, rgba(0,0,0,0.12)); box-shadow: 0 16px 34px -20px rgba(40,26,20,0.38); }
        :root[data-theme="dark"] .bt-row:hover { box-shadow: 0 18px 36px -20px rgba(0,0,0,0.6); }

        .bt-av { width: 42px; height: 42px; border-radius: 999px; flex-shrink: 0; display: grid; place-items: center; font-size: 14px; font-weight: 800; letter-spacing: -0.01em; overflow: hidden; background: rgba(var(--agent-coral-rgb),0.12); color: var(--agent-coral-deep, #E2452A); }
        .bt-av-owner { background: linear-gradient(180deg, var(--agent-coral), var(--agent-coral-deep)); color: #fff; box-shadow: inset 0 1px 0 rgba(255,255,255,0.28); }
        .bt-av-shell { flex-shrink: 0; }

        /* Body: name + role line, the full-width email, then the controls line. */
        .bt-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
        .bt-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
        .bt-name { font-size: 15px; font-weight: 700; letter-spacing: -0.01em; color: var(--agent-text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; flex: 1; }
        .bt-role { flex-shrink: 0; font-size: 12px; font-weight: 700; color: var(--agent-text-muted); }
        .bt-role.owner { color: var(--agent-coral-deep, #E2452A); }
        .bt-email { font-size: 12.5px; color: var(--agent-text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

        .bt-controls { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 9px; }

        .bt-seg { display: inline-flex; border: 1px solid var(--agent-border-strong, rgba(0,0,0,0.16)); border-radius: 999px; overflow: hidden; background: var(--agent-surface-overlay, rgba(0,0,0,0.03)); flex-shrink: 0; transition: opacity .15s; }
        .bt-seg.saving { opacity: 0.6; }
        .bt-seg-btn {
          font-family: inherit; font-size: 12px; font-weight: 650; padding: 7px 14px; border: none;
          background: transparent; color: var(--agent-text-secondary); cursor: pointer; white-space: nowrap;
          transition: background .18s ease, color .18s ease;
        }
        .bt-seg-btn:not(:disabled):hover { background: var(--agent-hover-tint, rgba(255,107,74,0.08)); color: var(--agent-coral-deep); }
        .bt-seg-btn:disabled { cursor: default; }
        .bt-seg-btn.on-own { background: var(--agent-info, #2563eb); color: #fff; }
        .bt-seg-btn.on-all { background: var(--agent-success, #2F7D53); color: #fff; }
        .bt-seg.locked .bt-seg-btn.on-all { background: linear-gradient(180deg, var(--agent-coral), var(--agent-coral-deep)); }
        .bt-seg-btn.on-own:hover, .bt-seg-btn.on-all:hover { background: var(--agent-info); color: #fff; } /* active side ignores hover tint */
        .bt-seg-btn.on-all:hover { background: var(--agent-success); }

        .bt-foot { margin: 4px 2px 0; font-size: 12.5px; color: var(--agent-text-muted); line-height: 1.55; }
        .bt-foot strong { color: var(--agent-text-secondary); font-weight: 600; }

        /* Removed members — reinstate-only, muted so they read as off-roster. */
        .bt-removed { display: flex; flex-direction: column; gap: 8px; }
        .bt-removed-h { margin: 0 2px 2px; font-size: 11px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--agent-text-muted); }
        .bt-removed-row { display: flex; align-items: center; gap: 12px; padding: 11px 16px; border-radius: 14px; border: 1px dashed var(--agent-border-subtle); background: var(--agent-surface-overlay, rgba(0,0,0,0.02)); }
        .bt-removed-who { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
        .bt-removed-name { font-size: 13.5px; font-weight: 650; color: var(--agent-text-secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .bt-removed-email { font-size: 12px; color: var(--agent-text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

        /* £39/month invite note — solid coral-gradient pill (founder, 2026-10-07) */
        .bt-note { flex-basis: 100%; display: flex; align-items: center; gap: 9px; margin: 2px 0 0; font-size: 12px; line-height: 1.45; color: var(--agent-text-secondary); }
        .bt-note-pill { flex-shrink: 0; display: inline-flex; align-items: center; height: 21px; padding: 0 9px; border-radius: 999px; font-size: 11.5px; font-weight: 800; letter-spacing: 0.01em; color: #fff; background: linear-gradient(180deg, var(--agent-coral), var(--agent-coral-deep)); box-shadow: inset 0 1px 0 rgba(255,255,255,0.28), 0 2px 8px rgba(var(--agent-coral-rgb),0.28); }

        /* Invite confirmation */
        .bt-cf-overlay { position: fixed; inset: 0; z-index: 200; display: grid; place-items: center; padding: 24px; background: rgba(36,24,16,0.42); -webkit-backdrop-filter: blur(3px); backdrop-filter: blur(3px); animation: bt-cf-fade 160ms ease both; }
        .bt-cf { position: relative; width: 100%; max-width: 440px; background: var(--agent-surface-elevated, #fff); border: 1px solid var(--agent-border-default, rgba(0,0,0,0.1)); border-radius: 22px; box-shadow: 0 30px 70px -24px rgba(40,24,16,0.5); padding: 26px 26px 20px; overflow: hidden; animation: bt-cf-rise 220ms cubic-bezier(0.22,1,0.36,1) both; }
        .bt-cf::before { content: ""; position: absolute; top: 0; left: 0; right: 0; height: 3px; background: linear-gradient(90deg, transparent, var(--agent-coral), var(--agent-coral-deep), transparent); opacity: 0.9; }
        .bt-cf-ico { color: var(--agent-coral-deep); margin: 2px 0 14px; line-height: 0; }
        .bt-cf-title { margin: 0; font-size: 19px; font-weight: 800; letter-spacing: -0.015em; line-height: 1.2; color: var(--agent-text-primary); }
        .bt-cf-title .nm { color: var(--agent-coral-deep); }
        /* Glass variant (critique #271): the confirm title moves into the GlassDrawer
           header, so the name keeps its coral there too. */
        .gdw-title .nm { color: var(--agent-coral-deep); }
        .bt-cf-text { margin: 9px 0 0; font-size: 13.5px; line-height: 1.58; color: var(--agent-text-secondary); }
        .bt-cf-text strong { color: var(--agent-text-primary); font-weight: 650; }
        .bt-cf-cost { display: flex; align-items: center; justify-content: space-between; gap: 14px; margin: 18px 0 2px; padding: 14px 2px; border-top: 1px solid var(--agent-border-default, rgba(0,0,0,0.1)); border-bottom: 1px solid var(--agent-border-default, rgba(0,0,0,0.1)); }
        .bt-cf-cost .lab { min-width: 0; }
        .bt-cf-cost .k { display: block; font-size: 12.5px; font-weight: 700; color: var(--agent-text-primary); }
        .bt-cf-cost .s { display: block; margin-top: 3px; font-size: 11.5px; line-height: 1.45; color: var(--agent-text-secondary); }
        .bt-cf-cost .amt { flex-shrink: 0; font-size: 20px; font-weight: 840; letter-spacing: -0.015em; font-variant-numeric: tabular-nums; background: linear-gradient(180deg, var(--agent-coral), var(--agent-coral-deep)); -webkit-background-clip: text; background-clip: text; color: transparent; }
        .bt-cf-cost .amt small { -webkit-text-fill-color: var(--agent-text-secondary); color: var(--agent-text-secondary); font-size: 11.5px; font-weight: 700; }
        .bt-cf-actions { display: flex; gap: 10px; margin-top: 18px; }
        @keyframes bt-cf-fade { from { opacity: 0; } to { opacity: 1; } }
        @keyframes bt-cf-rise { from { opacity: 0; transform: translateY(14px) scale(0.98); } to { opacity: 1; transform: translateY(0) scale(1); } }
        @media (prefers-reduced-motion: reduce) { .bt-cf-overlay, .bt-cf { animation: none; } }
      `}</style>
    </div>
  );
}
