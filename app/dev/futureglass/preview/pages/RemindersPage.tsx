"use client";

// Reminders — faithful to the real /agent/work-queue. The outstanding chase
// queue for the whole pipeline: an Active view grouped by sale and ranked by
// what needs a human first (the four operational buckets — Needs you, Coming up,
// Chased, On autopilot), plus a Snoozed view of everything parked for later.
// Every action is live against the preview store and reflected across the app:
// chase a reminder and it moves out of "Needs you" into "Chased"; snooze it and
// it leaves the active queue for the Snoozed tab; mark it done and it lands in
// the file's activity.

import { useMemo, useState, type ReactNode } from "react";
import {
  Warning, Clock, PaperPlaneTilt, Robot, CheckCircle, CaretRight,
  MagnifyingGlass, ArrowSquareOut,
} from "@phosphor-icons/react";
import { usePreview } from "../state/preview-context";
import { displayAddress, type PropertyFile, type Reminder, type ReminderState, type Side } from "../data/fixtures";
import { SxSegmented, SxMenu, SxIconButton, SxInput } from "../../studio/primitives";
import {
  PkPageHead, PkCard, PkThumb, PkPill, PkEmpty, PxBtn,
  fmtRelative,
} from "../kit/PageKit";

type MainTab = "active" | "snoozed";
type SideFilter = "all" | Side; // vendor = seller, purchaser = buyer
type BucketId = "needs" | "coming" | "chased" | "autopilot";

const BUCKETS: { id: BucketId; title: string; icon: ReactNode; tone: "risk" | "info" | "neutral" | "ok" }[] = [
  { id: "needs", title: "Needs you", icon: <Warning size={16} weight="fill" />, tone: "risk" },
  { id: "coming", title: "Coming up", icon: <Clock size={16} />, tone: "info" },
  { id: "chased", title: "Chased", icon: <PaperPlaneTilt size={16} />, tone: "neutral" },
  { id: "autopilot", title: "On autopilot", icon: <Robot size={16} />, tone: "ok" },
];

function bucketOf(r: Reminder): BucketId {
  if (r.state === "escalated" || r.state === "overdue" || r.state === "due_today") return "needs";
  if (r.chased > 0) return "chased";
  if (r.autopilot) return "autopilot";
  return "coming";
}

const stateRank = (st: ReminderState) => (st === "escalated" ? 0 : st === "overdue" ? 1 : st === "due_today" ? 2 : 3);

export function RemindersPage() {
  const p = usePreview();
  const [tab, setTab] = useState<MainTab>("active");
  const [side, setSide] = useState<SideFilter>("all");
  const [search, setSearch] = useState("");

  const q = search.trim().toLowerCase();
  const matches = (r: Reminder) => {
    if (side !== "all" && r.side !== side) return false;
    if (!q) return true;
    const f = p.fileById(r.fileId);
    const addr = f ? displayAddress(f).toLowerCase() : "";
    return addr.includes(q) || r.name.toLowerCase().includes(q);
  };

  const snoozedCount = useMemo(() => p.reminders.filter((r) => r.snoozedUntil).length, [p.reminders]);
  const activeReminders = useMemo(() => p.reminders.filter((r) => !r.snoozedUntil && matches(r)), [p.reminders, side, q]);
  const snoozedReminders = useMemo(() => p.reminders.filter((r) => r.snoozedUntil && matches(r)), [p.reminders, side, q]);

  const sideOptions: { value: SideFilter; label: string }[] = [
    { value: "all", label: "All" },
    { value: "vendor", label: "Seller" },
    { value: "purchaser", label: "Buyer" },
  ];

  return (
    <div className="px-enter-stagger">
      <PkPageHead
        eyebrow="Work queue"
        title="Reminders"
        sub="Everything outstanding across your pipeline, grouped by sale and ranked by what needs you first."
      />

      {/* View switch + search */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
        <SxSegmented<MainTab>
          value={tab}
          onChange={setTab}
          options={[
            { value: "active", label: "Active" },
            { value: "snoozed", label: snoozedCount ? <span>Snoozed <b style={{ fontVariantNumeric: "tabular-nums" }}>{snoozedCount}</b></span> : "Snoozed" },
          ]}
        />
        <div style={{ width: 260, maxWidth: "100%" }}>
          <SxInput value={search} onChange={setSearch} placeholder="Search by address or reminder" leftIcon={<MagnifyingGlass size={15} />} />
        </div>
      </div>

      {/* Side filter (both views share it) */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
        <SxSegmented<SideFilter> size="sm" value={side} onChange={setSide} options={sideOptions} />
        <span className="pk-stat-label">
          {tab === "active"
            ? `${activeReminders.length} active ${activeReminders.length === 1 ? "reminder" : "reminders"}`
            : `${snoozedReminders.length} snoozed`}
        </span>
      </div>

      {tab === "active" ? <ActiveView reminders={activeReminders} /> : <SnoozedView reminders={snoozedReminders} />}
    </div>
  );
}

/* ── Active: four operational buckets, each grouped by sale ──────────────────── */
function ActiveView({ reminders }: { reminders: Reminder[] }) {
  const p = usePreview();

  const byBucket = useMemo(() => {
    const m: Record<BucketId, Reminder[]> = { needs: [], coming: [], chased: [], autopilot: [] };
    for (const r of reminders) m[bucketOf(r)].push(r);
    return m;
  }, [reminders]);

  const visible = BUCKETS.map((b) => ({ ...b, groups: groupByFile(byBucket[b.id], p) })).filter((b) => b.groups.length > 0);

  if (reminders.length === 0) {
    return (
      <PkCard soft>
        <PkEmpty
          icon={<CheckCircle size={22} weight="fill" />}
          title="You're all caught up"
          desc="No active reminders match this view. Chases that are parked for later live under Snoozed."
        />
      </PkCard>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {visible.map((b) => (
        <BucketSection key={b.id} id={b.id} title={b.title} icon={b.icon} tone={b.tone} groups={b.groups} defaultOpen={b.id === "needs"} />
      ))}
    </div>
  );
}

type FileGroup = { f: PropertyFile; reminders: Reminder[] };

function groupByFile(rems: Reminder[], p: ReturnType<typeof usePreview>): FileGroup[] {
  const map = new Map<string, Reminder[]>();
  for (const r of rems) {
    const list = map.get(r.fileId) ?? [];
    list.push(r);
    map.set(r.fileId, list);
  }
  const groups: FileGroup[] = [];
  for (const [fid, list] of map) {
    const f = p.fileById(fid);
    if (f) groups.push({ f, reminders: list });
  }
  // worst-first: the file whose most urgent reminder is the most urgent sorts first
  groups.sort((a, b) => Math.min(...a.reminders.map((r) => stateRank(r.state))) - Math.min(...b.reminders.map((r) => stateRank(r.state))));
  return groups;
}

function BucketSection({ id, title, icon, tone, groups, defaultOpen }: {
  id: BucketId; title: string; icon: ReactNode; tone: "risk" | "info" | "neutral" | "ok"; groups: FileGroup[]; defaultOpen: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const total = groups.reduce((s, g) => s + g.reminders.length, 0);
  return (
    <section>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        style={{ all: "unset", cursor: "pointer", display: "flex", alignItems: "center", gap: 10, width: "100%", marginBottom: open ? 12 : 0 }}
      >
        <span className="pk-disc-caret" data-open={open} style={{ display: "inline-flex", color: "var(--sx-text-3)" }}><CaretRight size={14} weight="bold" /></span>
        <span className="pk-section-title" style={{ display: "inline-flex", alignItems: "center", gap: 8, flex: 1 }}>{icon} {title}</span>
        <PkPill tone={tone}>{total}</PkPill>
      </button>
      {open && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {groups.map((g) => <FileReminderCard key={`${id}-${g.f.id}`} group={g} />)}
        </div>
      )}
    </section>
  );
}

function FileReminderCard({ group }: { group: FileGroup }) {
  const p = usePreview();
  const { f, reminders } = group;
  return (
    <PkCard>
      <div className="pk-card-head">
        <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
          <PkThumb hue={f.photoHue} size={40} />
          <div style={{ minWidth: 0 }}>
            <div className="pk-addr">{f.line1}</div>
            <div className="pk-metaline">
              <span>{f.town} {f.postcode}</span>
              <span>{reminders.length} {reminders.length === 1 ? "reminder" : "reminders"}</span>
            </div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
          <PxBtn variant="text" size="sm" iconRight={<ArrowSquareOut size={13} />} onClick={() => p.navigate("file", f.id)}>Open file</PxBtn>
          {reminders.length > 1 && (
            <>
              <PxBtn variant="secondary" size="sm" onClick={() => reminders.forEach((r) => p.markChased(r.id))}>Chase all</PxBtn>
              <PxBtn variant="secondary" size="sm" onClick={() => reminders.forEach((r) => p.completeReminder(r.id))}>Mark all done</PxBtn>
            </>
          )}
        </div>
      </div>
      <div className="pk-card-body" style={{ paddingTop: 0 }}>
        <div className="pk-rows">{reminders.map((r) => <ReminderRow key={r.id} r={r} />)}</div>
      </div>
    </PkCard>
  );
}

/* Consistent with FilePage's FileReminderRow: Chase, a Snooze menu, Mark done. */
function ReminderRow({ r }: { r: Reminder }) {
  const p = usePreview();
  const tone = r.state === "escalated" ? "risk" : r.state === "overdue" ? "attn" : r.state === "due_today" ? "info" : "neutral";
  const label = r.state === "escalated" ? "Escalated" : r.state === "overdue" ? "Overdue" : r.state === "due_today" ? "Due today" : `Due ${fmtRelative(r.due)}`;
  return (
    <div className="pk-row">
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ fontSize: 13.5, fontWeight: 520, color: "var(--sx-text)" }}>{r.name}</div>
        <div className="pk-metaline">
          <PkPill tone={tone as "risk" | "attn" | "info" | "neutral"}>{label}</PkPill>
          <span>{r.side === "vendor" ? "Seller side" : "Buyer side"}</span>
          <span>{r.responsible === "client" ? "With client" : "With solicitor"}</span>
          {r.chased > 0 && <span>Chased {r.chased}×</span>}
          {r.autopilot && <span>Auto-chasing</span>}
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <PxBtn variant="secondary" size="sm" onClick={() => p.markChased(r.id)}>Chase</PxBtn>
        <SxMenu
          trigger={({ open }) => <span className="sx-btn sx-btn-sec" data-size="sm" aria-expanded={open}>Snooze</span>}
          items={[
            { label: "Tomorrow", onSelect: () => p.snoozeReminder(r.id, 1) },
            { label: "In 3 days", onSelect: () => p.snoozeReminder(r.id, 3) },
            { label: "Next week", onSelect: () => p.snoozeReminder(r.id, 7) },
          ]}
        />
        <SxIconButton size="sm" variant="secondary" label="Mark done" onClick={() => p.completeReminder(r.id)}><CheckCircle size={16} /></SxIconButton>
      </div>
    </div>
  );
}

/* ── Snoozed: parked chases grouped by sale, each with a Wake now ────────────── */
function SnoozedView({ reminders }: { reminders: Reminder[] }) {
  const p = usePreview();
  const groups = groupByFile(reminders, p);

  if (reminders.length === 0) {
    return (
      <PkCard soft>
        <PkEmpty
          icon={<Clock size={22} />}
          title="Nothing snoozed"
          desc="When you park a reminder for later, it waits here until its wake date."
        />
      </PkCard>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {groups.map((g) => (
        <PkCard key={g.f.id}>
          <div className="pk-card-head">
            <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
              <PkThumb hue={g.f.photoHue} size={40} />
              <div style={{ minWidth: 0 }}>
                <div className="pk-addr">{g.f.line1}</div>
                <div className="pk-metaline"><span>{g.f.town} {g.f.postcode}</span></div>
              </div>
            </div>
            <PxBtn variant="text" size="sm" iconRight={<ArrowSquareOut size={13} />} onClick={() => p.navigate("file", g.f.id)}>Open file</PxBtn>
          </div>
          <div className="pk-card-body" style={{ paddingTop: 0 }}>
            <div className="pk-rows">
              {g.reminders.map((r) => (
                <div key={r.id} className="pk-row">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 520, color: "var(--sx-text)" }}>{r.name}</div>
                    <div className="pk-metaline">
                      <PkPill tone="neutral">Wakes {fmtRelative(r.snoozedUntil)}</PkPill>
                      <span>{r.side === "vendor" ? "Seller side" : "Buyer side"}</span>
                      {r.chased > 0 && <span>Chased {r.chased}×</span>}
                    </div>
                  </div>
                  <PxBtn variant="secondary" size="sm" onClick={() => p.wakeReminder(r.id)}>Wake now</PxBtn>
                </div>
              ))}
            </div>
          </div>
        </PkCard>
      ))}
    </div>
  );
}
