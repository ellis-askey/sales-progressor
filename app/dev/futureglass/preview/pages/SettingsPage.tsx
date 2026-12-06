"use client";

// Settings — a faithful, calm settings surface: Profile, Team, Notifications,
// Email and Security. Clean rows with purposeful typography rather than heavy
// nested boxes; a single hairline separates a group's rows. Every control is
// live against local state and gives real feedback — nothing is a dead toggle.

import { useState } from "react";
import {
  User, UsersThree, BellRinging, EnvelopeSimple, ShieldCheck, DeviceMobile, Monitor, PaperPlaneTilt,
} from "@phosphor-icons/react";
import { usePreview } from "../state/preview-context";
import { PREVIEW_USER, AGENCY } from "../data/fixtures";
import { SxButton, SxSegmented, SxSwitch, SxFloatField } from "../../studio/primitives";
import { PkPageHead, PkSection, PkCard, PkCardHead, PkPill, PkAvatar, PxBtn } from "../kit/PageKit";

type TabId = "profile" | "team" | "notifications" | "email" | "security";
const TABS: { value: TabId; label: string }[] = [
  { value: "profile", label: "Profile" },
  { value: "team", label: "Team" },
  { value: "notifications", label: "Notifications" },
  { value: "email", label: "Email" },
  { value: "security", label: "Security" },
];

const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

export function SettingsPage() {
  const [tab, setTab] = useState<TabId>("profile");
  return (
    <div className="px-enter">
      <PkPageHead eyebrow="Workspace" title="Settings" sub="Your profile, your team, and how we keep everyone informed." />
      <div style={{ marginBottom: 18 }}>
        <SxSegmented value={tab} onChange={setTab} options={TABS} />
      </div>
      {tab === "profile" && <ProfileTab />}
      {tab === "team" && <TeamTab />}
      {tab === "notifications" && <NotificationsTab />}
      {tab === "email" && <EmailTab />}
      {tab === "security" && <SecurityTab />}
    </div>
  );
}

/* ── Profile ─────────────────────────────────────────────────────────────── */
function ProfileTab() {
  const [name, setName] = useState(PREVIEW_USER.name);
  const [email, setEmail] = useState(PREVIEW_USER.email);
  const [phone, setPhone] = useState("07700 900100");
  const [title, setTitle] = useState(PREVIEW_USER.role);
  const [sig, setSig] = useState(`${PREVIEW_USER.name}\n${PREVIEW_USER.role}, ${AGENCY.name}`);

  return (
    <PkCard className="pad" style={{ maxWidth: 680 }}>
      <PkCardHead title={<><User size={17} /> Your details</>} />
      <div className="pk-grid pk-cols-2" style={{ gap: 4 }}>
        <SxFloatField label="Full name" value={name} onChange={setName} />
        <SxFloatField label="Email" type="email" value={email} onChange={setEmail} />
        <SxFloatField label="Phone" type="tel" value={phone} onChange={setPhone} optional />
        <SxFloatField label="Job title" value={title} onChange={setTitle} />
      </div>
      <div style={{ marginTop: 4 }}>
        <SxFloatField label="Email signature" value={sig} onChange={setSig} multiline rows={3} help="Added to the foot of updates you send from the app." />
      </div>
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 8 }}>
        <SxButton icon={<PaperPlaneTilt size={15} />} onRun={async () => { await wait(700); return true; }} successLabel="Saved">Save changes</SxButton>
      </div>
    </PkCard>
  );
}

/* ── Team ────────────────────────────────────────────────────────────────── */
function TeamTab() {
  const p = usePreview();
  const roleLabel: Record<string, string> = { director: "Director", negotiator: "Negotiator", progressor: "Progressor" };
  const emailFor = (name: string) => `${name.split(" ")[0].toLowerCase()}@horizonresidential.co.uk`;
  return (
    <PkCard style={{ maxWidth: 680 }}>
      <PkCardHead title={<><UsersThree size={17} /> Team</>} action={<PxBtn variant="primary" size="sm">Invite teammate</PxBtn>} />
      <div className="pk-card-body" style={{ paddingTop: 0 }}>
        <div className="pk-rows">
          {p.agents.map((a) => (
            <div key={a.id} className="pk-row">
              <PkAvatar id={a.id} size={38} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="pk-addr" style={{ fontSize: 13.5 }}>{a.name}</div>
                <div className="pk-metaline" style={{ fontSize: 12 }}>{emailFor(a.name)}</div>
              </div>
              <PkPill tone="neutral">{roleLabel[a.role]}</PkPill>
            </div>
          ))}
        </div>
      </div>
    </PkCard>
  );
}

/* ── Notifications ───────────────────────────────────────────────────────── */
function NotificationsTab() {
  const [prefs, setPrefs] = useState({ milestone: true, digest: true, chase: false, push: true });
  const set = (k: keyof typeof prefs) => (v: boolean) => setPrefs((s) => ({ ...s, [k]: v }));
  const rows: { key: keyof typeof prefs; label: string; desc: string }[] = [
    { key: "milestone", label: "Milestone completed", desc: "Email me when a sale reaches a new milestone." },
    { key: "digest", label: "Daily digest", desc: "A morning summary of what needs you across the pipeline." },
    { key: "chase", label: "Chase summaries", desc: "A note each time we chase the other side on your behalf." },
    { key: "push", label: "Mobile push", desc: "Push alerts for urgent escalations on your device." },
  ];
  return (
    <PkCard style={{ maxWidth: 680 }}>
      <PkCardHead title={<><BellRinging size={17} /> Notifications</>} />
      <div className="pk-card-body" style={{ paddingTop: 0 }}>
        <div className="pk-rows">
          {rows.map((r) => (
            <div key={r.key} className="pk-row">
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 13.5, fontWeight: 520, color: "var(--sx-text)" }}>{r.label}</div>
                <div className="pk-metaline" style={{ fontSize: 12 }}>{r.desc}</div>
              </div>
              <SxSwitch checked={prefs[r.key]} onChange={set(r.key)} label={undefined} />
            </div>
          ))}
        </div>
      </div>
    </PkCard>
  );
}

/* ── Email ───────────────────────────────────────────────────────────────── */
function EmailTab() {
  const [houseStyle, setHouseStyle] = useState("Warm and professional, first names, no jargon");
  const [sender, setSender] = useState("updates@horizonresidential.co.uk");
  return (
    <PkCard style={{ maxWidth: 680 }}>
      <PkCardHead title={<><EnvelopeSimple size={17} /> Email</>} />
      <div className="pk-card-body" style={{ paddingTop: 0 }}>
        <div className="pk-rows">
          <EditableRow label="House style" desc="The tone we use when we write to your buyers and sellers." value={houseStyle} onSave={setHouseStyle} />
          <EditableRow label="Sender address" desc="Client updates are sent from this address." value={sender} onSave={setSender} />
        </div>
      </div>
    </PkCard>
  );
}

function EditableRow({ label, desc, value, onSave }: { label: string; desc: string; value: string; onSave: (v: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  if (editing) {
    return (
      <div className="pk-row" style={{ alignItems: "flex-end" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <SxFloatField label={label} value={draft} onChange={setDraft} />
        </div>
        <div style={{ display: "flex", gap: 6, paddingBottom: 20 }}>
          <PxBtn variant="tertiary" size="sm" onClick={() => { setDraft(value); setEditing(false); }}>Cancel</PxBtn>
          <SxButton size="sm" onRun={async () => { onSave(draft.trim() || value); setEditing(false); return true; }} successLabel="Saved">Save</SxButton>
        </div>
      </div>
    );
  }
  return (
    <div className="pk-row">
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ fontSize: 13.5, fontWeight: 520, color: "var(--sx-text)" }}>{label}</div>
        <div className="pk-metaline" style={{ fontSize: 12 }}>{desc}</div>
        <div style={{ fontSize: 13, color: "var(--sx-text)", marginTop: 4 }}>{value}</div>
      </div>
      <PxBtn variant="secondary" size="sm" onClick={() => { setDraft(value); setEditing(true); }}>Edit</PxBtn>
    </div>
  );
}

/* ── Security ────────────────────────────────────────────────────────────── */
type Session = { id: string; device: string; where: string; when: string; icon: "desktop" | "mobile" };

function SecurityTab() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [twoFa, setTwoFa] = useState(false);
  const [sessions, setSessions] = useState<Session[]>([
    { id: "s1", device: "Chrome on macOS", where: "Harrow, United Kingdom", when: "Active now", icon: "desktop" },
    { id: "s2", device: "Safari on iPhone", where: "London, United Kingdom", when: "2 days ago", icon: "mobile" },
  ]);

  const canSave = current.trim().length > 0 && next.trim().length >= 8;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 680 }}>
      <PkCard className="pad">
        <PkCardHead title={<><ShieldCheck size={17} /> Password</>} />
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <SxFloatField label="Current password" type="password" value={current} onChange={setCurrent} />
          <SxFloatField label="New password" type="password" value={next} onChange={setNext} help="Use at least 8 characters." />
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 8 }}>
          <SxButton disabled={!canSave} onRun={async () => { if (!canSave) return false; await wait(700); setCurrent(""); setNext(""); return true; }} successLabel="Password updated">Update password</SxButton>
        </div>
      </PkCard>

      <PkCard>
        <PkCardHead title="Two-factor authentication" />
        <div className="pk-card-body" style={{ paddingTop: 0 }}>
          <div className="pk-row" style={{ paddingLeft: 0, paddingRight: 0 }}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 13.5, fontWeight: 520, color: "var(--sx-text)" }}>Require a code at sign-in</div>
              <div className="pk-metaline" style={{ fontSize: 12 }}>An extra step from an authenticator app each time you log in.</div>
            </div>
            <SxSwitch checked={twoFa} onChange={setTwoFa} />
          </div>
        </div>
      </PkCard>

      <PkCard>
        <PkCardHead title="Active sessions" />
        <div className="pk-card-body" style={{ paddingTop: 0 }}>
          {sessions.length === 0 ? (
            <span className="pk-stat-label">No other active sessions.</span>
          ) : (
            <div className="pk-rows">
              {sessions.map((s) => (
                <div key={s.id} className="pk-row">
                  <span style={{ width: 36, height: 36, borderRadius: 9, display: "grid", placeItems: "center", background: "var(--sx-sunken)", color: "var(--sx-text-2)" }}>
                    {s.icon === "desktop" ? <Monitor size={18} /> : <DeviceMobile size={18} />}
                  </span>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 520, color: "var(--sx-text)" }}>{s.device}</div>
                    <div className="pk-metaline" style={{ fontSize: 12 }}><span>{s.where}</span><span className="sep" /><span>{s.when}</span></div>
                  </div>
                  <PxBtn variant="secondary" size="sm" onClick={() => setSessions((list) => list.filter((x) => x.id !== s.id))}>Sign out</PxBtn>
                </div>
              ))}
            </div>
          )}
        </div>
      </PkCard>
    </div>
  );
}
