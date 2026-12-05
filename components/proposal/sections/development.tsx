"use client";

import { Chapter } from "./_section";
import { Eyebrow, Reveal, TickList } from "../ui";

const CATEGORIES = [
  { tag: "Core", title: "Core TSP development", body: "Functionality that is part of the existing platform or the wider strategic roadmap. TSP funds and prioritises this — it is the product." },
  { tag: "Reusable", title: "Reusable Boardwalk-led commercial development", body: "Functionality that comes from Boardwalk's genuine operational needs but has real, wider commercial value — the Forms and Tasks pattern. Boardwalk gets technology shaped around its requirements, and TSP commercialises the reusable result across the industry. This is the engine of the build-once, sell-many model." },
  { tag: "Exclusive", title: "Boardwalk-exclusive development", body: "Where a requirement is specific to Boardwalk and sits outside our agreed development scope, we can establish a separate commercial arrangement based on the requirements, complexity and ongoing maintenance of that solution." },
];
const MEASURE = [
  "Staff time and administrative workload",
  "Existing software expenditure",
  "Transaction outcomes and fall-through rates",
  "Progression times",
  "Communication and customer experience",
  "Overall operational efficiency",
];

export function Development() {
  return (
    <Chapter id="development" alt>
      <header className="prop-head" style={{ maxWidth: "48rem" }}>
        <Eyebrow num="14">How we&rsquo;d build</Eyebrow>
        <p className="prop-statement" style={{ marginTop: "1rem" }}>Three kinds of development, handled clearly.</p>
        <p className="prop-lede prop-measure" style={{ marginTop: "1.3rem" }}>Boardwalk will naturally identify things it would like built, and setting out how we&rsquo;d handle that keeps the partnership fair and straightforward.</p>
      </header>

      <div className="prop-dev">
        {CATEGORIES.map((c, i) => (
          <Reveal key={c.tag} delay={i * 80} className="prop-dev-cat">
            <span className="prop-dev-tag">{c.tag}</span>
            <h3 className="prop-h3" style={{ margin: "0.8rem 0 0.6rem" }}>{c.title}</h3>
            <p className="prop-body" style={{ fontSize: "0.98rem" }}>{c.body}</p>
          </Reveal>
        ))}
      </div>

      <div className="prop-split" style={{ marginTop: "clamp(2.5rem, 5vw, 3.5rem)" }}>
        <div className="prop-split-aside"><Eyebrow>A fair basis</Eyebrow></div>
        <div className="prop-flow" style={{ maxWidth: "38rem" }}>
          <p className="prop-body">The sensible basis for that kind of work is scope, complexity and ongoing maintenance, rather than an hourly rate — scoping the outcome keeps us focused on value and gives both sides predictability. All of it runs through the monthly product and strategy review, where we agree priorities together based on operational value, wider demand, cost and complexity, with the autonomy for each of us to deliver within our areas.</p>
        </div>
      </div>

      <Reveal>
        <div className="prop-card prop-card--pad" style={{ marginTop: "clamp(2rem, 4vw, 3rem)" }}>
          <div className="prop-two" style={{ gap: "clamp(1.5rem, 4vw, 3rem)", alignItems: "start" }}>
            <div>
              <h3 className="prop-h3" style={{ marginBottom: "0.8rem" }}>Measuring what works</h3>
              <p className="prop-body" style={{ fontSize: "0.98rem" }}>It is worth agreeing, early, a baseline we can measure against within Boardwalk. Tracking how these change over time tells us which developments deliver genuine commercial value, and helps us judge which capabilities are worth releasing more widely. With appropriate agreement, demonstrable outcomes could also support case studies and the wider marketing strategy — none of Boardwalk&rsquo;s information would be used for external marketing without that agreement.</p>
            </div>
            <TickList items={MEASURE} />
          </div>
        </div>
      </Reveal>

      <style>{`
        .prop-dev { display: grid; grid-template-columns: repeat(3, 1fr); gap: clamp(1rem, 2.5vw, 1.75rem); }
        .prop-dev-cat { border-top: 2px solid var(--prop-coral); padding-top: 1.3rem; }
        .prop-dev-tag { display: inline-block; font-size: 0.7rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--prop-coral-deep); background: var(--prop-coral-tint); padding: 0.25rem 0.6rem; border-radius: 6px; }
        @media (max-width: 820px) { .prop-dev { grid-template-columns: 1fr; } }
      `}</style>
    </Chapter>
  );
}
