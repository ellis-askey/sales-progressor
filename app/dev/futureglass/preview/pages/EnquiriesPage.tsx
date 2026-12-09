"use client";

// Enquiries — the triage inbox. Faithful to the real /agent/enquiries: see
// what's outstanding, whose court it's in and what needs chasing, grouped by
// where each loop sits (needs raising → awaiting reply → replied). Raising and
// chasing are live against the preview store — marking raised flips the loop and
// a chase lands a "chased the other side" entry in the feed — all in memory.

import { useMemo, useState } from "react";
import { ChatCircleDots, Check, PaperPlaneTilt, CheckCircle } from "@phosphor-icons/react";
import { usePreview } from "../state/preview-context";
import { type Enquiry, type Tone } from "../data/fixtures";
import { PkPageHead, PkSection, PkCard, PkStat, PkPill, PkThumb, PkEmpty, PxBtn } from "../kit/PageKit";

type Group = "raise" | "awaiting" | "replied";
const GROUPS: { key: Group; title: string; note: string; tone: Tone; pill: string }[] = [
  { key: "raise", title: "Needs raising", note: "Not yet with the other side", tone: "warn", pill: "Needs raising" },
  { key: "awaiting", title: "Awaiting reply", note: "Raised, waiting on the solicitor", tone: "info", pill: "Awaiting reply" },
  { key: "replied", title: "Replied", note: "Replies are in", tone: "ok", pill: "Replied" },
];

export function EnquiriesPage() {
  const p = usePreview();
  // Local raised/replied overrides so "Mark raised" flips a loop without a store
  // mutation (there is no enquiry mutation in the preview store).
  const [overrides, setOverrides] = useState<Record<string, Partial<Enquiry>>>({});
  const enquiries = useMemo(() => p.enquiries.map((e) => ({ ...e, ...overrides[e.id] })), [p.enquiries, overrides]);

  const groupOf = (e: Enquiry): Group => (e.replied ? "replied" : e.raised ? "awaiting" : "raise");
  const grouped = useMemo(() => {
    const m: Record<Group, Enquiry[]> = { raise: [], awaiting: [], replied: [] };
    for (const e of enquiries) m[groupOf(e)].push(e);
    return m;
  }, [enquiries]);

  const relatedReminder = (fileId: string) => p.reminders.find((r) => r.fileId === fileId);
  const markRaised = (id: string) => setOverrides((o) => ({ ...o, [id]: { ...o[id], raised: true } }));
  const chase = (fileId: string) => { const r = relatedReminder(fileId); if (r) p.markChased(r.id); };

  if (p.enquiries.length === 0) {
    return (
      <div className="px-enter">
        <PkPageHead title="Enquiries" sub="See what's outstanding, who has it and what needs chasing." />
        <PkCard soft>
          <PkEmpty
            icon={<ChatCircleDots size={22} />}
            title={p.files.length === 0 ? "No sales yet" : "No sales at enquiry stage"}
            desc={p.files.length === 0
              ? "When you add a sale and it reaches legal enquiries, the open loops appear here to triage."
              : "Sales appear here once they reach the enquiries stage, so you can raise and chase without opening each file."}
          />
        </PkCard>
      </div>
    );
  }

  return (
    <div className="px-enter-stagger">
      <PkPageHead eyebrow="Legal enquiries" title="Enquiries" sub="See what's outstanding, who has it and what needs chasing." />
      <a className="hw-quiet" href="/dev/enquiries-fg">Open the Enquiries workspace specimen</a>

      <PkSection>
        <div className="pk-grid pk-cols-3">
          <PkCard><PkStat value={grouped.raise.length} label="To raise" /></PkCard>
          <PkCard><PkStat value={grouped.awaiting.length} label="Awaiting reply" /></PkCard>
          <PkCard><PkStat value={grouped.replied.length} label="Replied" /></PkCard>
        </div>
      </PkSection>

      {GROUPS.map((g) => {
        const rows = grouped[g.key];
        if (rows.length === 0) return null;
        return (
          <PkSection key={g.key} title={g.title} note={`${rows.length} · ${g.note}`}>
            <PkCard soft>
              <div className="pk-rows">
                {rows.map((e) => <EnquiryRow key={e.id} e={e} group={g} onRaise={() => markRaised(e.id)} onChase={() => chase(e.fileId)} />)}
              </div>
            </PkCard>
          </PkSection>
        );
      })}
    </div>
  );
}

function EnquiryRow({ e, group, onRaise, onChase }: {
  e: Enquiry;
  group: { tone: Tone; pill: string };
  onRaise: () => void;
  onChase: () => void;
}) {
  const p = usePreview();
  const f = p.fileById(e.fileId);
  if (!f) return null;
  return (
    <div className="pk-row" data-interactive="true" onClick={() => p.navigate("file", e.fileId)}>
      <PkThumb hue={f.photoHue} size={42} />
      <div style={{ minWidth: 0, flex: 1 }}>
        <div className="pk-addr">{e.summary}</div>
        <div className="pk-metaline">
          <span>{e.ageDays} {e.ageDays === 1 ? "day" : "days"} open</span>
          <span>{f.solicitors.purchaserFirm}</span>
        </div>
      </div>
      <PkPill tone={group.tone}>{group.pill}</PkPill>
      {/* The action cluster stops row navigation; each button acts in place. */}
      <div style={{ display: "flex", gap: 6 }} onClick={(ev) => ev.stopPropagation()}>
        {!e.raised && !e.replied && (
          <PxBtn variant="secondary" size="sm" icon={<Check size={14} />} onClick={onRaise}>Mark raised</PxBtn>
        )}
        {e.replied ? (
          <PxBtn variant="text" size="sm" icon={<CheckCircle size={14} weight="fill" />} onClick={() => p.navigate("file", e.fileId)}>View</PxBtn>
        ) : (
          <PxBtn variant="tertiary" size="sm" icon={<PaperPlaneTilt size={14} />} onClick={onChase}>Chase</PxBtn>
        )}
      </div>
    </div>
  );
}
