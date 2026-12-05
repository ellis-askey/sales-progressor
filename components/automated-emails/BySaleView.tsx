"use client";

// The "By sale" cockpit (internal staff only, for now) — the file-centric view
// that replaces the time-ordered email log. One row per sale: what's stuck
// (Needs you), what's chasing on its own (Chasing now), what's quiet (All set /
// Paused). Real primitives only — GlassCard file rows, PropertyThumb photos,
// StatusPill (no bespoke faded blocks), bare Phosphor icons, agent buttons.
// Each group is a data-bloom block so it loads in with the page; rows carry the
// standard agent-hover-row lift. See docs/active/auto-emails-cockpit/PLAN.md.

import { useState } from "react";
import Link from "next/link";
import { Warning, EnvelopeSimple, PhoneCall, CheckCircle, PauseCircle, CaretRight } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/GlassCard";
import { PropertyThumb } from "@/components/ui/PropertyThumb";
import { ContactAvatar } from "@/components/ui/Avatar";
import { LinkArrow } from "@/components/ui/LinkArrow";
import { asRole, roleShortLabel } from "@/components/ui/RoleIcon";
import { StatusPill } from "@/components/reminders/StatusPill";
import { CountBadge } from "@/components/ui/CountBadge";
import { PanelHeader } from "@/components/ui/PanelHeader";
import { StepDots } from "@/components/ui/StepDots";
import { previewChaseEmailAction } from "@/app/actions/chase-timeline";
import { previewSrcDoc } from "@/lib/email/preview-srcdoc";
import { splitPropertyAddress } from "@/lib/utils";
import type { Cockpit, CockpitNeedKind, CockpitChaseRow } from "@/lib/services/automated-emails-cockpit";

// Canonical split (last two comma parts = town/postcode), so the area stays with
// the street line — matching the Reminders baseline.
const splitAddress = splitPropertyAddress;

function fileHref(txId: string) { return `/agent/transactions/${txId}`; }

function GroupHeader({ title, count, tone, hint }: { title: string; count: number; tone: "danger" | "success" | "muted"; hint?: React.ReactNode }) {
  return (
    <PanelHeader
      title={title}
      size="sm"
      badge={<CountBadge count={count} tone={count === 0 ? "muted" : (tone === "danger" ? "danger" : "accent")} hideZero={false} />}
      right={hint != null ? hint : undefined}
      style={{ margin: "0 2px 10px" }}
    />
  );
}

// The shared photo + address identity, linking to the file.
function PhotoIdentity({ txId, address, photoUrl }: { txId: string; address: string; photoUrl: string | null }) {
  const { line, location } = splitAddress(address);
  return (
    <Link href={fileHref(txId)} className="agent-link" style={{ display: "flex", alignItems: "center", gap: 11, minWidth: 0, flex: "1 1 auto", textDecoration: "none" }}>
      <PropertyThumb photoUrl={photoUrl} size={40} />
      <div style={{ minWidth: 0 }}>
        <span style={{ display: "inline-flex", alignItems: "center", maxWidth: "100%" }}>
          <span className="rem-addr" style={{ fontSize: 14, fontWeight: 500, lineHeight: 1.35, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>{line}</span>
          <LinkArrow />
        </span>
        {location && <p style={{ margin: "1px 0 0", fontSize: 11, color: "var(--agent-text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{location}</p>}
      </div>
    </Link>
  );
}

// The person the problem is about: their photo, or the side-tinted contact art
// (seller blue / buyer green / solicitor navy) — the same avatar as the file's
// contact card, so the circle matches the name in the headline. Still links to
// the file; the address sits alongside so the row stays identifiable.
function PersonIdentity({ txId, address, avatarName, avatarRole, avatarImage }: { txId: string; address: string; avatarName: string; avatarRole: string; avatarImage: string | null }) {
  const { line, location } = splitAddress(address);
  return (
    <Link href={fileHref(txId)} className="agent-link" style={{ display: "flex", alignItems: "center", gap: 11, minWidth: 0, flex: "1 1 auto", textDecoration: "none" }}>
      <ContactAvatar contact={{ name: avatarName || "?", roleType: avatarRole || undefined }} image={avatarImage} size={40} />
      <div style={{ minWidth: 0 }}>
        <span style={{ display: "inline-flex", alignItems: "center", maxWidth: "100%" }}>
          <span className="rem-addr" style={{ fontSize: 14, fontWeight: 500, lineHeight: 1.35, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>{line}</span>
          <LinkArrow />
        </span>
        {location && <p style={{ margin: "1px 0 0", fontSize: 11, color: "var(--agent-text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{location}</p>}
      </div>
    </Link>
  );
}

const needIcon: Record<CockpitNeedKind, React.ReactNode> = {
  bounced: <Warning size={11} weight="fill" />,
  missing: <EnvelopeSimple size={11} weight="bold" />,
  errored: <Warning size={11} weight="bold" />,
  chased_out: <PhoneCall size={11} weight="bold" />,
};
const needTone: Record<CockpitNeedKind, "danger" | "warning" | "muted"> = {
  bounced: "danger", missing: "warning", errored: "danger", chased_out: "muted",
};

const CARD_STYLE = { borderRadius: 14 } as const;
const ROW_INNER = { padding: "11px 14px", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" as const };

function Dots({ n, max }: { n: number; max: number }) {
  return <StepDots done={n} total={max} style={{ verticalAlign: "middle" }} />;
}

// One "Chasing now" row. The file identity + its send day sit up top (View file
// navigates; the row click expands the email). Below, the recipient's role
// avatar + name + role, then milestone + chase N of M. Clicking the row animates
// open the EXACT email this chase will send — composed by the same engine the
// send uses (previewChaseEmailAction), so it's true-to-send and reflects any
// staged edit. Lazy-loaded on first open.
function ChaseRow({ r }: { r: CockpitChaseRow }) {
  const { line, location } = splitAddress(r.address);
  const role = asRole(r.recipientRole);
  const roleWord = role ? roleShortLabel(role) : "";
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState<{ loading: boolean; html: string | null; subject: string; error: string | null }>(
    { loading: false, html: null, subject: "", error: null },
  );

  async function load() {
    setEmail((s) => ({ ...s, loading: true, error: null }));
    try {
      const res = await previewChaseEmailAction({
        transactionId: r.txId,
        target: r.preview.kind === "client"
          ? { kind: "client", contactId: r.preview.contactId }
          : { kind: "solicitor", side: r.preview.side },
        milestoneCode: r.preview.milestoneCode,
      });
      if (res.ok) setEmail({ loading: false, html: res.html, subject: res.subject, error: null });
      else setEmail((s) => ({ ...s, loading: false, error: res.error || "Couldn't load this email." }));
    } catch {
      setEmail((s) => ({ ...s, loading: false, error: "Couldn't load this email." }));
    }
  }

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next && email.html === null && !email.loading) void load();
  }
  function onKey(e: React.KeyboardEvent) {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); }
  }

  return (
    <GlassCard glassId="auto-cockpit-row" label="Cockpit · row" className="agent-hover-row" style={CARD_STYLE}>
      <div role="button" tabIndex={0} aria-expanded={open} onClick={toggle} onKeyDown={onKey} style={{ ...ROW_INNER, cursor: "pointer" }}>
        {/* File identity (the row click expands the email). */}
        <div style={{ display: "flex", alignItems: "center", gap: 11, minWidth: 0, flex: "1 1 auto" }}>
          <PropertyThumb photoUrl={r.photoUrl} size={40} />
          <div style={{ minWidth: 0 }}>
            <span className="rem-addr" style={{ display: "block", fontSize: 14, fontWeight: 500, lineHeight: 1.35, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{line}</span>
            {location && <p style={{ margin: "1px 0 0", fontSize: 11, color: "var(--agent-text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{location}</p>}
          </div>
        </div>

        {/* View file — desktop: top-right (its original home); on mobile it
            moves down onto the contact line below. Expand caret follows. */}
        <span className="hidden sm:inline-flex" style={{ flexShrink: 0 }}>
          <Link href={fileHref(r.txId)} onClick={(e) => e.stopPropagation()} className="agent-btn agent-btn-sm agent-btn-ghost-bordered" style={{ textDecoration: "none" }}>View file</Link>
        </span>
        <CaretRight size={16} weight="bold" aria-hidden style={{ color: "var(--agent-text-muted)", flexShrink: 0, transition: "transform 150ms ease", transform: open ? "rotate(90deg)" : "none" }} />

        {/* Second line: contact (+ View file on mobile); then the chased
            milestone (left) with its dots + chase N of M, and the "Sends {date}"
            send-day note tucked beneath them on the bottom-right. */}
        <div style={{ flexBasis: "100%", display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 9, minWidth: 0, flex: "1 1 auto" }}>
              <ContactAvatar contact={{ name: r.recipientName || "?", roleType: r.recipientRole || undefined }} size={30} />
              <span style={{ display: "flex", flexDirection: "column", minWidth: 0, lineHeight: 1.25 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: "var(--agent-text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.recipientName}</span>
                {roleWord && <span style={{ fontSize: 11.5, color: "var(--agent-text-muted)" }}>{roleWord}</span>}
              </span>
            </span>
            <span className="sm:hidden" style={{ flexShrink: 0 }}>
              <Link href={fileHref(r.txId)} onClick={(e) => e.stopPropagation()} className="agent-btn agent-btn-sm agent-btn-ghost-bordered" style={{ textDecoration: "none" }}>View file</Link>
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 10, fontSize: 12, color: "var(--agent-text-muted)" }}>
            <span style={{ minWidth: 0, flex: "1 1 auto" }}>{r.milestone}</span>
            <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 2, flexShrink: 0 }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, whiteSpace: "nowrap" }}><Dots n={r.chaseNumber} max={r.chaseMax} /> chase {r.chaseNumber} of {r.chaseMax}</span>
              {!r.onDefaultRun && <span style={{ whiteSpace: "nowrap" }}>Sends {r.nextLabel}</span>}
            </span>
          </div>
        </div>
      </div>

      {open && (
        <div data-bloom style={{ padding: "0 14px 14px" }}>
          {email.loading && <p style={{ margin: "2px 0 0", fontSize: 12.5, color: "var(--agent-text-muted)", fontStyle: "italic" }}>Loading the email&hellip;</p>}
          {email.error && <p style={{ margin: "2px 0 0", fontSize: 12.5, color: "var(--agent-danger)" }}>{email.error}</p>}
          {email.html && (
            <div style={{ border: "1px solid var(--agent-border-strong)", borderRadius: 12, overflow: "hidden", background: "#fff" }}>
              <div style={{ padding: "10px 14px", borderBottom: "1px solid #e5e7eb", fontSize: 12.5, fontWeight: 600, color: "#111827" }}>{email.subject}</div>
              <iframe title="Email preview" srcDoc={previewSrcDoc(email.html)} sandbox="" style={{ width: "100%", minHeight: 360, border: "none", background: "#fff", display: "block" }} />
            </div>
          )}
        </div>
      )}
    </GlassCard>
  );
}

// A quiet group's tap-to-expand strip: a glass summary button (icon + title +
// subtitle + rotating caret) over a data-bloom body of file rows. Shared by the
// "All set" and "Paused" groups, which were byte-identical but for the icon,
// copy and which show-state they toggle.
function QuietDisclosure({ icon, title, subtitle, open, onToggle, children }: { icon: React.ReactNode; title: React.ReactNode; subtitle: React.ReactNode; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <>
      <GlassCard glassId="auto-cockpit-quiet" label="Cockpit · quiet" className="agent-hover-row" style={CARD_STYLE}>
        <button type="button" onClick={onToggle} aria-expanded={open}
          style={{ width: "100%", background: "none", border: 0, cursor: "pointer", padding: "12px 15px", display: "flex", alignItems: "center", gap: 12, textAlign: "left", color: "inherit", font: "inherit" }}>
          {icon}
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--agent-text-primary)" }}>{title}</div>
            <div style={{ fontSize: 12, color: "var(--agent-text-muted)" }}>{subtitle}</div>
          </div>
          <CaretRight size={16} weight="bold" style={{ marginLeft: "auto", color: "var(--agent-text-muted)", flexShrink: 0, transition: "transform 150ms ease", transform: open ? "rotate(90deg)" : "none" }} />
        </button>
      </GlassCard>
      {open && (
        <div data-bloom style={{ marginTop: 8 }} className="space-y-2">
          {children}
        </div>
      )}
    </>
  );
}

export function BySaleView({ cockpit }: { cockpit: Cockpit }) {
  const [showQuiet, setShowQuiet] = useState(false);
  const [showPaused, setShowPaused] = useState(false);
  const { needsYou, chasing, chasingRunLabel, allSet, paused } = cockpit;

  return (
    <div className="space-y-5">
      {/* NEEDS YOU */}
      <div data-bloom>
        <GroupHeader title="Needs you" count={needsYou.length} tone="danger"
          hint={needsYou.length ? <span style={{ color: "var(--agent-text-muted)" }}>automation can&rsquo;t proceed until you act</span> : undefined} />
        {needsYou.length === 0 ? (
          <GlassCard glassId="auto-cockpit-row" label="Cockpit · row" style={CARD_STYLE}>
            <p style={{ ...ROW_INNER, margin: 0, fontSize: 13, color: "var(--agent-text-muted)" }}>Nothing needs you. Every file&rsquo;s automation is running or quiet.</p>
          </GlassCard>
        ) : (
          <div className="space-y-2">
            {needsYou.map((r) => (
              <GlassCard key={r.txId} glassId="auto-cockpit-row" label="Cockpit · row" className="agent-hover-row" style={CARD_STYLE}>
                <div style={ROW_INNER}>
                  <PersonIdentity txId={r.txId} address={r.address} avatarName={r.avatarName} avatarRole={r.avatarRole} avatarImage={r.avatarImage} />
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6, flexShrink: 0, marginLeft: "auto" }}>
                    <StatusPill tone={needTone[r.kind]} icon={needIcon[r.kind]} label={r.pillLabel} />
                    <Link href={fileHref(r.txId)} className="agent-btn agent-btn-sm agent-btn-color-primary" style={{ textDecoration: "none" }}>{r.actionLabel}</Link>
                  </div>
                  <p style={{ flexBasis: "100%", margin: 0, fontSize: 12, color: "var(--agent-text-secondary)", lineHeight: 1.45 }}>{r.headline}</p>
                </div>
              </GlassCard>
            ))}
          </div>
        )}
      </div>

      {/* CHASING NOW */}
      <div data-bloom>
        <GroupHeader title="Chasing now" count={chasing.length} tone="success"
          hint={chasing.length
            ? (chasingRunLabel ? <span style={{ color: "var(--agent-text-muted)" }}>Next run <b style={{ color: "var(--agent-text-secondary)", fontWeight: 600 }}>{chasingRunLabel}</b></span> : undefined)
            : <span style={{ color: "var(--agent-text-muted)" }}>no active chases</span>} />
        <div className="space-y-2">
          {chasing.map((r) => (
            <ChaseRow key={r.txId} r={r} />
          ))}
          {chasing.length === 0 && (
            <GlassCard glassId="auto-cockpit-row" label="Cockpit · row" style={CARD_STYLE}>
              <p style={{ ...ROW_INNER, margin: 0, fontSize: 13, color: "var(--agent-text-muted)" }}>No files are being chased right now.</p>
            </GlassCard>
          )}
        </div>
      </div>

      {/* ALL SET */}
      {allSet.length > 0 && (
        <div data-bloom>
          <GroupHeader title="All set" count={allSet.length} tone="success" />
          <QuietDisclosure
            icon={<CheckCircle size={20} weight="fill" style={{ color: "var(--agent-success, #16a34a)", flexShrink: 0 }} />}
            title={`${allSet.length} ${allSet.length === 1 ? "sale" : "sales"} fully covered`}
            subtitle={`Every contact present, chasing on, nothing overdue. Tap to ${showQuiet ? "collapse" : "expand"}.`}
            open={showQuiet}
            onToggle={() => setShowQuiet((s) => !s)}
          >
            {allSet.map((r) => (
              <GlassCard key={r.txId} glassId="auto-cockpit-row" label="Cockpit · row" className="agent-hover-row" style={CARD_STYLE}>
                <div style={{ padding: "9px 14px", display: "flex", alignItems: "center", gap: 12 }}>
                  <PhotoIdentity txId={r.txId} address={r.address} photoUrl={r.photoUrl} />
                  {r.nextLabel && <span style={{ fontSize: 11.5, color: "var(--agent-text-muted)", flexShrink: 0 }}>next {r.nextLabel}</span>}
                </div>
              </GlassCard>
            ))}
          </QuietDisclosure>
        </div>
      )}

      {/* PAUSED */}
      {paused.length > 0 && (
        <div data-bloom>
          <GroupHeader title="Paused" count={paused.length} tone="muted" hint="automation off on these" />
          <QuietDisclosure
            icon={<PauseCircle size={20} weight="fill" style={{ color: "var(--agent-text-muted)", flexShrink: 0 }} />}
            title={`${paused.length} paused`}
            subtitle={`Automation is off on these. Tap to ${showPaused ? "collapse" : "expand"}.`}
            open={showPaused}
            onToggle={() => setShowPaused((s) => !s)}
          >
            {paused.map((r) => (
              <GlassCard key={r.txId} glassId="auto-cockpit-row" label="Cockpit · row" className="agent-hover-row" style={CARD_STYLE}>
                <div style={{ padding: "9px 14px", display: "flex", alignItems: "center", gap: 12 }}>
                  <PhotoIdentity txId={r.txId} address={r.address} photoUrl={r.photoUrl} />
                </div>
              </GlassCard>
            ))}
          </QuietDisclosure>
        </div>
      )}
    </div>
  );
}
