"use client";

import { Chapter } from "./_section";
import { Eyebrow, PButton } from "../ui";

const POINTS = [
  "Do we share the same long-term ambition?",
  "What capital commitment and equity structure would be fair?",
  "How would we divide responsibilities and agree our first priorities?",
  "What measurable milestones should we work towards?",
  "What does success look like for each of us individually — and how do we each see our involvement evolving as the business grows?",
];

export function Closing({ pdfAvailable, onDownload }: { pdfAvailable: boolean; onDownload: () => void }) {
  const toModel = () => document.getElementById("sec-commercial")?.scrollIntoView({ behavior: "smooth", block: "start" });
  return (
    <Chapter id="closing" feature>
      <Eyebrow num="17">Where we go</Eyebrow>
      <p className="prop-pull" style={{ color: "var(--prop-night-ink)", fontStyle: "normal", fontWeight: 460, margin: "1.6rem 0 0", maxWidth: "22ch", fontSize: "clamp(1.7rem, 4vw, 3rem)" }}>
        Do we want to build technology that helps Boardwalk become one of the most successful estate agencies in Bristol — or the technology company that supports successful agencies across the country?
      </p>
      <p className="prop-pull" style={{ color: "var(--prop-coral-soft)", margin: "1.6rem 0 0", fontSize: "clamp(1.8rem, 4.4vw, 3rem)" }}>Why couldn&rsquo;t we do both?</p>

      <p className="prop-body" style={{ color: "var(--prop-night-ink-2)", marginTop: "2rem", maxWidth: "46rem", fontSize: "1.1rem" }}>
        I believe we can. You bring a deep understanding of how a successful agency grows; I bring the ability to turn that into technology that works and scales. With real investment and a proper commercial partnership behind it, I think we can build something with value well beyond any single agency.
      </p>
      <p className="prop-body" style={{ color: "var(--prop-night-ink-2)", marginTop: "1.2rem", maxWidth: "46rem" }}>
        This is the start of a serious commercial conversation, not the end of one, and there&rsquo;s no decision I&rsquo;m looking for in this document. What I&rsquo;d like is for us to leave our meeting with a shared view on the ambition, a sense of what a fair partnership looks like, and agreement on where we&rsquo;d start.
      </p>

      <div style={{ marginTop: "clamp(2.5rem, 5vw, 3.5rem)", paddingTop: "2.25rem", borderTop: "1px solid var(--prop-night-line)" }}>
        <Eyebrow>A few things worth talking through in Bristol</Eyebrow>
        <ol className="prop-points">
          {POINTS.map((p, i) => (
            <li key={i} className="prop-point">
              <span className="prop-point-n prop-tabular">{String(i + 1).padStart(2, "0")}</span>
              <span className="prop-body" style={{ color: "var(--prop-night-ink)", fontSize: "1.08rem" }}>{p}</span>
            </li>
          ))}
        </ol>
      </div>

      <p className="prop-body" style={{ color: "var(--prop-night-ink-2)", marginTop: "2.5rem", maxWidth: "46rem" }}>
        I think there&rsquo;s something genuinely worth building here, and I&rsquo;d be glad to build it with you.
      </p>
      <p className="prop-statement" style={{ color: "var(--prop-night-ink)", marginTop: "1rem", fontSize: "1.6rem" }}>Ellis</p>

      <div className="prop-wrap" style={{ marginTop: "clamp(2.5rem, 5vw, 3.5rem)", gap: "0.75rem" }}>
        <PButton variant="primary" onClick={toModel}>Revisit the commercial model</PButton>
        {pdfAvailable && (
          <a className="prop-btn prop-btn--ghost" href="/api/proposal/pdf" onClick={onDownload} style={{ textDecoration: "none" }}>
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden><path d="M8 2v8m0 0L5 7m3 3 3-3M3 13h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
            Download the original PDF
          </a>
        )}
      </div>

      <footer style={{ marginTop: "clamp(3rem, 6vw, 4.5rem)", paddingTop: "2rem", borderTop: "1px solid var(--prop-night-line)" }}>
        <p className="prop-fnote" style={{ maxWidth: "62rem" }}>
          Confidential, non-binding proposal for discussion, prepared by Ellis Askey for Nick and Jack, based on our existing conversations and information provided. Product status, company records, financial assumptions and terms remain subject to review; no repository or financial records have been independently inspected. Government reform references reflect the published roadmap and are subject to the parliamentary process and timelines. Definitive terms would require appropriate legal and financial review. Illustrative figures are not forecasts, profit, cash flow, contracted revenue or a valuation.
        </p>
        <p className="prop-caption" style={{ marginTop: "1rem" }}>The Sales Progressor × Boardwalk Property Co</p>
      </footer>

      <style>{`
        .prop-points { list-style: none; margin: 1.5rem 0 0; padding: 0; display: grid; gap: 1rem; }
        .prop-point { display: grid; grid-template-columns: 2.4rem 1fr; gap: 0.75rem; align-items: baseline; }
        .prop-point-n { color: var(--prop-coral-soft); font-weight: 700; font-size: 0.85rem; }
      `}</style>
    </Chapter>
  );
}
