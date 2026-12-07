"use client";

// CoverageSection — the Application coverage tracker at the top of the alignment page.
// A compact grid of the 15 principal destinations (+ nested + shared elements), each
// with its review status and component-coverage progress. Click a page to expand its
// component register; open the real page in a new tab. Coverage is computed from the
// ACTUAL register entries + saved statuses — nothing invented. Itself compliant with
// the five agreed disciplines (agreed tokens, hairline surfaces, semantic icons).

import { useMemo, useState, useTransition, type ComponentType } from "react";
import {
  Gauge, Target, Tray, ChatCircleDots, CalendarCheck, CheckSquare, BellSimple, Envelope, FolderOpen,
  LinkSimple, ChartBar, Plus, GearSix, Buildings, ShareNetwork, SidebarSimple, Minus, MagnifyingGlass,
  Bell, ChatCircle, Image as ImageIcon, CaretRight, CaretDown, ArrowSquareOut, Circle,
} from "@phosphor-icons/react";
import { PAGES, SHARED_ELEMENTS, DONE_STATUSES, COVERAGE_VERSION, type CoveragePage, type EntryStatus } from "./coverage-data";
import { setCoverageEntryAction } from "@/app/actions/coverage-alignment";

const ICONS: Record<string, ComponentType<{ size?: number; weight?: "regular" | "fill" }>> = {
  Gauge, Target, Tray, ChatCircleDots, CalendarCheck, CheckSquare, BellSimple, Envelope, FolderOpen,
  LinkSimple, ChartBar, Plus, GearSix, Buildings, ShareNetwork, SidebarSimple, Minus, MagnifyingGlass, Bell, ChatCircle, Image: ImageIcon,
};
const STATUS_LABEL: Record<EntryStatus, string> = { not_reviewed: "Not reviewed", refine: "Refinement", approved: "Approved", reuse: "Uses approved", excepted: "Excepted" };
const PAGE_STATUS = { not_started: "Not started", in_progress: "In progress", reviewed: "Reviewed" } as const;

type Saved = Record<string, Record<string, { status: EntryStatus; note?: string }>>;

export function CoverageSection({ saved: savedProp }: { saved: Saved }) {
  const [saved, setSaved] = useState<Saved>(savedProp || {});
  const [open, setOpen] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const pageStat = (p: CoveragePage) => {
    const s = saved[p.id] || {};
    const total = p.register.length;
    const done = p.register.filter((e) => DONE_STATUSES.includes(s[e.id]?.status)).length;
    const decided = p.register.filter((e) => s[e.id]).length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    const status: keyof typeof PAGE_STATUS = total === 0 || decided === 0 ? "not_started" : done === total ? "reviewed" : "in_progress";
    return { total, done, pct, status };
  };

  const overall = useMemo(() => {
    let reviewed = 0, totalEntries = 0, doneEntries = 0;
    for (const p of PAGES) { const st = pageStat(p); if (st.status === "reviewed") reviewed++; totalEntries += st.total; doneEntries += st.done; }
    return { reviewed, pages: PAGES.length, pct: totalEntries ? Math.round((doneEntries / totalEntries) * 100) : 0, totalEntries, doneEntries };
  }, [saved]);

  function setEntry(pageId: string, entryId: string, status: EntryStatus) {
    setSaved((s) => {
      const page = { ...(s[pageId] || {}) };
      if (status === "not_reviewed") delete page[entryId]; else page[entryId] = { status };
      return { ...s, [pageId]: page };
    });
    startTransition(async () => { await setCoverageEntryAction({ pageId, entryId, status }).catch(() => {}); });
  }

  return (
    <section className="cov">
      <div className="cov-head">
        <div className="da-eyebrow">Application coverage</div>
        <div className="cov-head-row">
          <h2 className="cov-title">Working the app, page by page</h2>
          <div className="cov-overall">
            <span className="cov-overall-n">{overall.reviewed}/{overall.pages}</span> pages reviewed
            <span className="cov-bar"><i style={{ width: `${(overall.reviewed / overall.pages) * 100}%` }} /></span>
            <span className="cov-overall-sub">{overall.doneEntries}/{overall.totalEntries} components · {overall.pct}% inventory coverage</span>
          </div>
        </div>
        <p className="cov-accept-note">This tracks <b>inventory coverage</b> (components found + triaged), not final sign-off. Visual approval, technical verification and sign-off are tracked against the <a href="/dev/components/align/acceptance">Component acceptance standard</a>.</p>
      </div>

      <div className="cov-grid">
        {PAGES.map((p) => {
          const st = pageStat(p);
          const I = ICONS[p.icon] ?? Circle;
          const isOpen = open === p.id;
          return (
            <div className={`cov-card${isOpen ? " cov-card-open" : ""}`} key={p.id}>
              <button className="cov-card-main" onClick={() => setOpen(isOpen ? null : p.id)} aria-expanded={isOpen}>
                <span className="cov-ico"><I size={16} /></span>
                <span className="cov-name">{p.name}</span>
                <span className="cov-stat" data-s={st.status}>{PAGE_STATUS[st.status]}</span>
                <span className="cov-pct">{st.total ? `${st.pct}%` : "—"}</span>
                {isOpen ? <CaretDown size={13} /> : <CaretRight size={13} />}
              </button>
              {isOpen && (
                <div className="cov-reg">
                  <div className="cov-reg-top">
                    <span className="cov-reg-meta">{st.total ? `${st.done}/${st.total} accounted for` : "Register to be established as we review this page"}</span>
                    <a className="cov-open" href={p.route} target="_blank" rel="noreferrer"><ArrowSquareOut size={12} /> Open page</a>
                  </div>
                  {p.workspace ? <a className="cov-workspace" href={p.workspace.href} target="_blank" rel="noreferrer"><CaretRight size={12} /> {p.workspace.label}</a> : null}
                  {p.nested?.length ? <div className="cov-nested">Nested: {p.nested.map((n) => n.name).join(" · ")}</div> : null}
                  {p.register.length === 0 ? (
                    <div className="cov-empty">No component entries yet — discovered and added as we work through this page.</div>
                  ) : (
                    <ul className="cov-entries">
                      {p.register.map((e) => {
                        const cur = saved[p.id]?.[e.id]?.status ?? "not_reviewed";
                        return (
                          <li key={e.id} className="cov-entry">
                            <span className="cov-entry-kind" data-k={e.kind}>{e.kind}</span>
                            <span className="cov-entry-label">{e.label}{e.shared ? <span className="cov-shared-tag">shared</span> : null}{e.libRef ? <span className="cov-lib-tag">in library</span> : null}</span>
                            <select className="cov-sel" data-s={cur} value={cur} onChange={(ev) => setEntry(p.id, e.id, ev.target.value as EntryStatus)}>
                              {(["not_reviewed", "refine", "approved", "reuse", "excepted"] as EntryStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                            </select>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="cov-shared">
        <span className="cov-shared-h">Shared elements</span>
        {SHARED_ELEMENTS.map((s) => { const I = ICONS[s.icon] ?? Circle; return <span className="cov-shared-item" key={s.id}><I size={13} />{s.label}</span>; })}
        <span className="cov-ver">v{COVERAGE_VERSION}</span>
      </div>
    </section>
  );
}
