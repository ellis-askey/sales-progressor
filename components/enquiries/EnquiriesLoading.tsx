// Anatomy-matched loading skeleton for the Future Glass Enquiries workspace.
// It mirrors the REAL composition rendered by EnquiriesTriageList (futureGlass):
// the summary row (.fge-summary — filters + distribution), the toolbar
// (.fge-toolbar — search · side filter · sort), and the two-column .fge-workbench
// (left .fge-queue of ~54px rows / mobile .fge-picker; right dossier —
// .fge-dossier-head, .fge-ownership, .fge-next-steps, .fge-activity). Because it
// reuses the SAME .fge-* structure and the "fg-enquiries" container, it collapses
// to one column + the mobile picker under 700px exactly like the live workspace,
// and real content reveals into place with no layout shift. Shimmer is the
// canonical hub .hw-sk opacity-pulse (+ .avatar-shimmer for the solicitor faces);
// both already honour prefers-reduced-motion.
//
// This is the single implementation the app route renders (app/agent/enquiries/
// loading.tsx) AND the one registered in Canonical — no separate approximation.
// The `part` prop lets the Canonical specimens preview one region at a time.

import "@/app/dev/components/align/hub/hub.css";
import "@/app/dev/futureglass/futureglass.css";
import "./future-glass.css";

function SummarySkeleton() {
  return (
    <section className="fg-surface fge-summary" aria-hidden>
      <div className="fge-sk-filters">
        {Array.from({ length: 4 }).map((_, i) => <span key={i} className="hw-sk fge-sk-chip" />)}
      </div>
      <figure className="fge-distribution" aria-hidden>
        <span className="hw-sk fge-sk-track" />
        <figcaption><span className="hw-sk fge-sk-cap" /><span className="hw-sk fge-sk-cap" /></figcaption>
      </figure>
    </section>
  );
}

function QueueSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <section className="fg-surface fge-queue" aria-hidden>
      <div className="fge-queue-head"><span className="hw-sk fge-sk-qhead" /></div>
      <div className="fge-queue-list">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="fge-queue-item fge-sk-row">
            <span className="fge-queue-copy">
              <span className="hw-sk hw-sk-l1" />
              <span className="hw-sk hw-sk-town" />
              <span className="hw-sk fge-sk-qstatus" />
            </span>
            <span className="hw-sk fge-sk-caret" />
          </div>
        ))}
      </div>
    </section>
  );
}

function DossierSkeleton() {
  return (
    <div className="enq-list" aria-hidden>
      <div className="enq-card fg-surface">
        <div className="fge-dossier-head">
          <span className="enq-idlink">
            <span className="avatar-shimmer fge-sk-thumb" />
            <span className="enq-idcol">
              <span className="hw-sk fge-sk-addr" />
              <span className="hw-sk fge-sk-town2" />
            </span>
          </span>
          <span className="enq-statuscol"><span className="hw-sk fge-sk-pill" /></span>
          <section className="fge-ownership">
            <div className="fge-ownership-head"><span className="hw-sk fge-sk-ohead" /></div>
            <div className="fge-ownership-map">
              {Array.from({ length: 2 }).map((_, i) => (
                <div key={i} className="fge-party">
                  <span className="avatar-shimmer fge-sk-avatar" />
                  <span className="fge-party-copy">
                    <span className="hw-sk fge-sk-pl" />
                    <span className="hw-sk fge-sk-pl2" />
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
        <div className="fge-next-steps">
          <span className="hw-sk fge-sk-nslabel" />
          <span className="hw-sk fge-sk-nsval" />
        </div>
        <div className="fge-activity">
          <span className="hw-sk fge-sk-alabel" />
          <ul className="fge-sk-timeline">
            {Array.from({ length: 3 }).map((_, i) => (
              <li key={i}>
                <span className="avatar-shimmer fge-sk-tdot" />
                <span className="hw-sk fge-sk-tline" />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

export function EnquiriesLoading({ part }: { part?: "summary" | "queue" | "detail" } = {}) {
  if (part === "summary") return <div className="fge" aria-busy="true" aria-label="Loading enquiries summary"><SummarySkeleton /></div>;
  if (part === "queue") return <div className="fge" aria-busy="true" aria-label="Loading property queue"><QueueSkeleton /></div>;
  if (part === "detail") return <div className="fge" aria-busy="true" aria-label="Loading enquiry details"><DossierSkeleton /></div>;

  return (
    <div className="fge" aria-busy="true" aria-label="Loading enquiries">
      <SummarySkeleton />
      <div className="fge-toolbar" aria-hidden>
        <span className="hw-sk fge-search fge-sk-search" />
        <span className="hw-sk fge-side fge-sk-side" />
        <span className="hw-sk fge-sk-sort" />
      </div>
      <div className="fge-workbench">
        <QueueSkeleton />
        <div className="fge-picker" aria-hidden><span className="hw-sk fge-sk-picker" /></div>
        <DossierSkeleton />
      </div>
    </div>
  );
}
