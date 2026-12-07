"use client";

// What's new — the product changelog. A calm, readable column of dated entries,
// newest first, with a quiet unread marker on the most recent two. Entries are a
// local, invented list (this is an isolated preview); no feed, no fetch.

import { Sparkle } from "@phosphor-icons/react";
import { PkPageHead, PkSection, PkCard, PkPill } from "../kit/PageKit";

type EntryKind = "New" | "Improved" | "Fixed";
type Entry = { id: string; title: string; date: string; kind: EntryKind; body: string };

const ENTRIES: Entry[] = [
  {
    id: "e6", title: "Chain view now shows the whole chain at a glance", date: "3 December 2026", kind: "New",
    body: "Open any sale that sits in a chain and you will see every link above and below it, with each party's stage and whether they are ready to exchange. Links held by other agencies appear as read-only stubs.",
  },
  {
    id: "e5", title: "Daily digest arrives earlier", date: "28 November 2026", kind: "Improved",
    body: "Your morning summary now lands by seven, so you can plan the day before the first calls come in. You can turn it off under Settings, Notifications.",
  },
  {
    id: "e4", title: "Faster milestone completion", date: "21 November 2026", kind: "Improved",
    body: "Marking a milestone complete no longer waits for the page to reload. The reminder clears, the client portal updates, and the next step appears straight away.",
  },
  {
    id: "e3", title: "Reminders could double-send after a snooze", date: "14 November 2026", kind: "Fixed",
    body: "A reminder that was snoozed and then woken could occasionally send twice. It now sends once, and the chase count stays accurate.",
  },
  {
    id: "e2", title: "Export your pipeline from Analytics", date: "6 November 2026", kind: "New",
    body: "Directors can now export the pipeline and fee figures from the Analytics page. The export runs in the background and keeps the numbers you are seeing on screen.",
  },
  {
    id: "e1", title: "Clearer solicitor contact details", date: "30 October 2026", kind: "Fixed",
    body: "The solicitor firm and the named contact are now shown separately on each sale, so it is obvious who to call rather than which firm to ring.",
  },
];

const KIND_TONE: Record<EntryKind, "info" | "ok" | "neutral"> = { New: "info", Improved: "ok", Fixed: "neutral" };

export function WhatsNewPage() {
  return (
    <div className="px-enter">
      <PkPageHead eyebrow="Product updates" title="What's new" sub="The latest changes to Sales Progressor, newest first." />
      <PkSection>
        <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 760 }}>
          {ENTRIES.map((e, i) => (
            <PkCard key={e.id} soft className="pad">
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                {i < 2 && <span className="pk-dot" style={{ background: "var(--coral)" }} title="Unread" />}
                <h2 style={{ fontSize: 16, fontWeight: 560, letterSpacing: "-0.01em", color: "var(--sx-text)", minWidth: 0, flex: 1 }}>{e.title}</h2>
                <PkPill tone={KIND_TONE[e.kind]}>{e.kind}</PkPill>
              </div>
              <div className="pk-stat-label" style={{ marginTop: 4 }}>{e.date}</div>
              <p className="pk-sub" style={{ marginTop: 10, maxWidth: "62ch" }}>{e.body}</p>
            </PkCard>
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 18, color: "var(--sx-text-3)" }}>
          <Sparkle size={15} weight="fill" />
          <span className="pk-stat-label">You are all caught up.</span>
        </div>
      </PkSection>
    </div>
  );
}
