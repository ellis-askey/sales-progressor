"use client";
import { extractFirstName } from "@/lib/contacts/displayName";
import { ExampleTabs } from "./ExampleTabs";
import { useState, useEffect, type ReactNode } from "react";
import { DateField } from "@/components/ui/DateField";
import { AgentTextarea } from "@/components/ui/AgentTextarea";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
type Target = { target?: { index: number } };
function Reveal({ show, children }: { show: boolean; children: ReactNode }) {
  const reduced = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{
            height: "auto",
            opacity: 1,
            transitionEnd: { overflow: "visible" },
          }}
          exit={{ height: 0, opacity: 0, overflow: "hidden" }}
          style={{ overflow: "hidden" }}
          transition={{
            duration: reduced ? 0 : 0.24,
            ease: [0.22, 1, 0.36, 1],
          }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
import {
  Bell,
  Buildings,
  CalendarBlank,
  CalendarCheck,
  CaretLeft,
  CaretRight,
  ChartBar,
  ChatCircleDots,
  Check,
  Clock,
  Envelope,
  FolderOpen,
  Handshake,
  House,
  LinkSimple,
  ListChecks,
  PaperPlaneTilt,
  ArrowRight,
  Target,
} from "@phosphor-icons/react";
import { today } from "@/components/focus/client-care/care";
import { useReceipt, useReceipts } from "./shared";
import { Home, homes, Main, useNotice } from "./shared";
import "./examples.css";

export const extra = [
  {
    name: "Hub",
    icon: House,
    ghost: "hub",
    panel: "Your day at a glance",
    links: [4, 6],
  },
  {
    name: "All files",
    icon: FolderOpen,
    ghost: "files",
    panel: "Your sales",
    links: [7, 6],
  },
  {
    name: "Enquiries",
    icon: ChatCircleDots,
    ghost: "enquiries",
    panel: "Outstanding enquiries",
    links: [6, 0],
  },
  {
    name: "Updates",
    icon: Clock,
    ghost: "updates",
    panel: "Activity on your files",
    links: [5, 0],
  },
  {
    name: "Chains",
    icon: LinkSimple,
    ghost: "chains",
    panel: "Chain readiness",
    links: [4, 12],
  },
  {
    name: "Analytics",
    icon: ChartBar,
    ghost: "analytics",
    panel: "Pipeline outlook",
    links: [4, 12],
  },
  {
    name: "Automated emails",
    icon: Envelope,
    ghost: "autoemails",
    panel: "Email preview",
    links: [0, 6],
  },
  {
    name: "Partners",
    icon: Handshake,
    ghost: "partners",
    panel: "Preferred partners",
    links: [9, 8],
  },
  {
    name: "Owner home",
    icon: Buildings,
    ghost: "owner",
    panel: "Set up a client",
    links: [10, 3],
  },
  {
    name: "Completions",
    icon: CalendarCheck,
    ghost: "completions",
    panel: "Completion diary",
    links: [7, 8],
  },
] as const;
type Go = (page: number, mode?: number) => void;
const dates = ["16 Dec", "18 Dec", "21 Dec"];
const steps = ["Mortgage offer", "Draft contract pack", "Search results"];
const activity = [
  "Mortgage offer received",
  "Contract pack sent",
  "Search results received",
];
const nextSteps = [
  "Check the lender’s conditions",
  "Review the draft contract",
  "Review the search results",
];
const firms = ["Maple Law", "Harbour Legal", "Orchard Solicitors"];
function FileRow({
  i,
  detail,
  run,
}: {
  i: number;
  detail: string;
  run: () => void;
}) {
  return (
    <button className="ex-file" onClick={run}>
      <Home index={i} />
      <small>{detail}</small>
      <CaretRight />
    </button>
  );
}
function Hub({ go }: { go: Go }) {
  const [tab, change] = useState(0),
    [receipt, record] = useReceipt(0);
  const complete = !!receipt;
  const mark = (yes: boolean) => record(yes ? today : "");
  const notice = useNotice();
  return (
    <>
      <ExampleTabs
        name="Hub section"
        labels={["Attention", "Diary", "Pipeline"]}
        value={tab}
        on={change}
      />
      <div key={tab} className="fl-stack fl-in">
        {tab === 0 ? (
          <>
            <Home index={0} />
            <div className="fl-tray">
              <div className="fl-between">
                <strong>Mortgage offer</strong>
                <span
                  className={
                    "fl-status " + (complete ? "fl-resolved" : "fl-late")
                  }
                >
                  {complete ? "Received" : "Overdue"}
                </span>
              </div>
              <small>
                {complete
                  ? "Next step: check the lender’s conditions."
                  : "The buyer’s lender was due to issue the offer on 11 Dec."}
              </small>
            </div>
            <div className="fl-actions">
              <button className="fl-soft" onClick={() => go(0)}>
                Reminders
                <CaretRight />
              </button>
              <Main
                run={() => {
                  mark(!complete);
                  notice(
                    complete ? "Reminder reopened" : "Offer confirmed",
                    () => record(receipt),
                  );
                }}
              >
                {complete ? "Reopen" : "Confirm receipt"}
              </Main>
            </div>
          </>
        ) : tab === 1 ? (
          <>
            <small>This week</small>
            <FileRow i={0} detail="Completion on 15 Dec" run={() => go(12)} />
            <FileRow i={1} detail="Exchange" run={() => go(7)} />
          </>
        ) : (
          <Outlook go={go} />
        )}
      </div>
    </>
  );
}
function Files({ go }: { go: Go }) {
  const received = useReceipts();
  const [file, open] = useState(-1),
    [filter, pick] = useState(0);
  if (file >= 0)
    return (
      <div key="file" className="fl-stack fl-in">
        <button className="ex-link" onClick={() => open(-1)}>
          <CaretLeft />
          All sales
        </button>
        <Home index={file} />
        <div className="fl-tray">
          <div className="fl-between">
            <strong>
              {received[file] ? activity[file] : steps[file] + " outstanding"}
            </strong>
            {received[file] ? <Check /> : <Clock />}
          </div>
          <small>Next step</small>
          {received[file]
            ? nextSteps[file]
            : "Chase " + steps[file].toLowerCase()}
        </div>
        <div className="fl-between">
          <small>Target exchange</small>
          <strong>{dates[file]}</strong>
        </div>
        <div className="fl-actions">
          <button className="fl-soft" onClick={() => go(6, file)}>
            View updates
          </button>
          <button onClick={() => go(7, file)}>
            See chain
            <CaretRight />
          </button>
        </div>
      </div>
    );
  return (
    <>
      <ExampleTabs
        name="Sales filter"
        labels={["All 3", "At risk 1", "This week 2"]}
        value={filter}
        on={pick}
      />
      <div className="fl-stack fl-in" key={filter}>
        {homes.map(
          ([line], i) =>
            (!filter ||
              (filter === 1 && i === 1) ||
              (filter === 2 && i < 2)) && (
              <FileRow
                key={line}
                i={i}
                detail={i === 1 ? "At risk" : dates[i]}
                run={() => open(i)}
              />
            ),
        )}
      </div>
    </>
  );
}
function Enquiries() {
  const [i, pick] = useState(0),
    [sent, set] = useState([false, false]),
    [compose, edit] = useState(false);
  const notice = useNotice();
  const [drafts, draft] = useState<Record<number, string>>({});
  const subjects = [
    "Building regulations certificate",
    "Shared driveway access",
  ];
  return (
    <>
      <Home index={0} />
      <ExampleTabs
        name="Enquiry"
        labels={["Certificate", "Access"]}
        value={i}
        on={(v) => {
          pick(v);
          edit(false);
        }}
      />
      <div className="fl-stack fl-in" key={i}>
        <div className="fl-tray">
          <strong>{subjects[i]}</strong>
          <small>
            {i
              ? "Does the title include a right of way over the drive?"
              : "Please provide the certificate for the rear extension."}
          </small>
        </div>
        <div className="fl-between">
          <span>With {firms[0]}</span>
          <span
            className={"fl-status " + (sent[i] ? "fl-resolved" : "fl-late")}
          >
            {sent[i] ? "Chased today" : i ? "4 days" : "9 days"}
          </span>
        </div>
        <Reveal show={compose}>
          <form
            className="fl-stack fl-in"
            onSubmit={(e) => {
              e.preventDefault();
              set(sent.map((s, n) => n === i || s));
              edit(false);
              notice("Chase simulated", () => set(sent));
            }}
          >
            <label>
              Message to {firms[0]}
              <AgentTextarea
                resizable
                rows={3}
                required
                onChange={(e) => draft({ ...drafts, [i]: e.target.value })}
                value={
                  drafts[i] ??
                  `Could you update us on the following enquiry for ${homes[0][0]}? ` +
                    subjects[i] +
                    "."
                }
              />
            </label>
            <div className="fl-actions">
              <button type="button" onClick={() => edit(false)}>
                Cancel
              </button>
              <Main disabled={drafts[i] !== undefined && !drafts[i].trim()}>
                Simulate send
              </Main>
            </div>
          </form>
        </Reveal>
        {!compose &&
          (sent[i] ? (
            <small>Waiting for a reply from the seller’s solicitor.</small>
          ) : (
            <div className="fl-actions">
              <Main run={() => edit(true)}>
                <PaperPlaneTilt />
                Chase solicitor
              </Main>
            </div>
          ))}
      </div>
    </>
  );
}
function Updates({ target }: Target) {
  const received = useReceipts();
  const [selected, pick] = useState(target?.index ?? 0);
  useEffect(() => {
    if (target) pick(target.index);
  }, [target]);
  return (
    <div className="ex-feed">
      {homes.map(([name], i) => (
        <div key={name}>
          <button
            className="ex-feed-head"
            onClick={() => pick(selected === i ? -1 : i)}
            aria-expanded={selected === i}
          >
            <span className="ex-property">
              <img className="fl-photo" alt="" src={"/dev/workspace-lab/house-" + ["a", "b", "c"][i] + ".jpg"} />
              <span className="ex-channel">
                {i === 1 ? <PaperPlaneTilt /> : <Envelope />}
              </span>
            </span>
            <span className="ex-summary">
              <strong>
                {received[i]
                  ? activity[i]
                  : [
                      "Mortgage application submitted",
                      "Seller instructed solicitor",
                      "Searches ordered",
                    ][i]}
              </strong>
              <small>{name} · {homes[i][1]}</small>
            </span>
            <small>{["10:42", "09:15", "Yesterday"][i]}</small>
            <CaretRight />
          </button>
          <Reveal show={selected === i}>
            <div className="fl-tray fl-in">
              <div className="ex-correspondent">
                <span>{i === 1 ? "Sent to" : "From"} {firms[i]}</span>
                <span className="fl-tag">Email</span>
              </div>
              <small>
                {!received[i]
                  ? [
                      "The lender is reviewing the application.",
                      "The seller has confirmed instructions.",
                      "The local search is outstanding.",
                    ][i]
                  : [
                      "We’ve received the formal offer and will check the lender’s conditions today.",
                      "We’ve issued the draft contract to the buyer’s solicitor and requested confirmation of receipt.",
                      "The local search is back. We’ll report the results to the buyer this afternoon.",
                    ][i]}
              </small>
              <div className="ex-next-step">
                <span>Next step</span>
                <strong>{received[i] ? nextSteps[i] : ["Await the lender’s decision", "Request the draft contract pack", "Follow up on the local search"][i]}</strong>
              </div>
            </div>
          </Reveal>
        </div>
      ))}
    </div>
  );
}
function Chain({ target }: Target) {
  const [selected, pick] = useState(target?.index ?? 2),
    [ready, set] = useState([true, true, false]);
  useEffect(() => {
    if (target) pick(target.index);
  }, [target]);
  const count = ready.filter(Boolean).length;
  const reduced = useReducedMotion();
  const notice = useNotice();
  return (
    <>
      <div className="fl-between">
        <strong>
          <AnimatedNumber value={count} duration={reduced ? 0 : 320} /> of 3
          ready
        </strong>
        <span className="fl-status">
          {ready.every(Boolean) ? "All ready" : "Awaiting confirmation"}
        </span>
      </div>
      <div className="ex-progress" aria-hidden>
        <span style={{ transform: "scaleX(" + count / 3 + ")" }} />
      </div>
      <div className="ex-chain">
        {homes.map(([line], i) => (
          <button
            aria-label={line}
            key={line}
            aria-pressed={selected === i}
            onClick={() => pick(i)}
          >
            <img
              src={"/dev/workspace-lab/house-" + ["a", "b", "c"][i] + ".jpg"}
              alt=""
            />
            <span className={ready[i] ? "ex-ready" : ""}>
              {ready[i] ? <Check /> : <Clock />}
            </span>
            <small>{["Below", "Your sale", "Above"][i]}</small>
          </button>
        ))}
      </div>
      <div key={selected} className="fl-tray fl-in">
        <strong>{homes[selected][0]}</strong>
        <small>
          {ready[selected]
            ? "Ready to exchange."
            : selected === 1
              ? "Waiting for the seller’s solicitor to confirm readiness."
              : "Readiness hasn’t been confirmed."}
        </small>
      </div>
      <div className="fl-actions">
        {selected === 1 ? (
          <small>Your sale’s readiness comes from the property file.</small>
        ) : (
          <Main
            run={() => {
              set(ready.map((r, n) => (n === selected ? !r : r)));
              notice(
                ready[selected] ? "Readiness removed" : "Ready to exchange",
                () => set(ready),
              );
            }}
          >
            {ready[selected] ? "Mark as waiting" : "Confirm ready"}
          </Main>
        )}
      </div>
    </>
  );
}
function Outlook({ go }: { go: Go }) {
  const [week, select] = useState(1);
  const counts = [3, 5, 2, 6, 4, 3];
  const fees = [12100, 18200, 8100, 24900, 16750, 9800];
  return (
    <>
      <div className="fl-between">
        <div key={week} className="fl-in">
          <small>
            Week of{" "}
            {["7 Jan", "14 Jan", "21 Jan", "28 Jan", "4 Feb", "11 Feb"][week]}
          </small>
          <strong className="ex-total">
            £{fees[week].toLocaleString("en-GB")}
          </strong>
          <small>Forecast fees</small>
        </div>
        <span className="fl-status">{counts[week]} exchanges</span>
      </div>
      <div className="ex-bars">
        {counts.map((n, i) => (
          <button
            key={i}
            aria-label={"Week " + (i + 1)}
            aria-pressed={week === i}
            onClick={() => select(i)}
          >
            <span>{n}</span>
            <i
              style={{ height: fees[i] / 300, animationDelay: i * 45 + "ms" }}
            />
            <small>{["7", "14", "21", "28", "4", "11"][i]}</small>
          </button>
        ))}
      </div>
      <button className="ex-link" onClick={() => go(4)}>
        Explore sample files
        <ArrowRight />
      </button>
    </>
  );
}
function Analytics({ go }: { go: Go }) {
  const [tab, change] = useState(0);
  return (
    <>
      <ExampleTabs
        name="Report"
        labels={["Forecast", "Solicitors", "Conversion"]}
        value={tab}
        on={change}
      />
      <div key={tab} className="fl-stack fl-in">
        {!tab ? (
          <Outlook go={go} />
        ) : tab === 1 ? (
          <>
            <small>Median time from agreement to exchange</small>
            {firms.map((firm, i) => (
              <div key={firm}>
                <div className="fl-between">
                  <strong>{firm}</strong>
                  <span>{[51, 66, 79][i]} days</span>
                </div>
                <div className="fl-progress">
                  <div>
                    <span style={{ width: [60, 78, 94][i] + "%" }} />
                  </div>
                </div>
              </div>
            ))}
          </>
        ) : (
          <>
            <div className="ex-ring">
              <strong>80%</strong>
            </div>
            <div className="fl-tray">
              <strong>24 of 30 sales exchanged</strong>
              <small>Six sales fell through before exchange.</small>
            </div>
          </>
        )}
      </div>
    </>
  );
}
function Emails() {
  const [kind, select] = useState(0),
    [side, choose] = useState(0);
  const names = homes.map((home) => extractFirstName(home[2]));
  const messages = [
    [
      "Your mortgage offer has arrived. Your solicitor will check the conditions and let you know if anything else is needed.",
      "Your buyer’s mortgage offer has arrived. We’ll keep you updated as the legal work progresses.",
    ],
    [
      "Have you received your mortgage offer? Please let us know so we can update your file.",
      "Have you returned the property information forms? Please let us know if you need any help.",
    ],
  ];
  return (
    <>
      <ExampleTabs
        name="Update type"
        labels={["Milestone", "Reminder"]}
        value={kind}
        on={select}
      />
      <div className="fl-between">
        <small>Preview for</small>
        <button className="ex-link" onClick={() => choose(1 - side)}>
          {side ? "Seller" : "Buyer"}
          <CaretRight />
        </button>
      </div>
      <div key={kind + "-" + side} className="fl-tray fl-in ex-email">
        <div className="fl-row">
          <Envelope />
          <strong>
            {kind ? "A quick reminder" : "Mortgage offer received"}
          </strong>
        </div>
        <small>{homes[0][0]}</small>
        <p>Hi {names[side]},</p>
        <p>{messages[kind][side]}</p>
        <p>Your sales progressor</p>
      </div>
      <small>
        {kind
          ? "Example triggered by an outstanding step."
          : "Example triggered when the mortgage offer is confirmed."}
      </small>
    </>
  );
}
function Diary() {
  const [dates, setDates] = useState([
    "2026-12-15",
    "2026-12-17",
    "2026-12-18",
  ]);
  const [i, pick] = useState(0),
    [done, save] = useState([false, false, false]),
    [review, ask] = useState(false);
  const notice = useNotice();
  return (
    <>
      <div className="ex-calendar">
        {["Mon", "Tue", "Wed", "Thu", "Fri"].map((day, n) => {
          const k = [-1, 0, -1, 1, 2][n];
          return (
            <button
              key={day}
              disabled={k < 0}
              aria-pressed={i === k}
              onClick={() => {
                pick(k);
                ask(false);
              }}
            >
              <small>{day}</small>
              <strong>{14 + n}</strong>
              <i />
            </button>
          );
        })}
      </div>
      <div key={i} className="fl-stack fl-in">
        <Home index={i} />
        <div className="fl-tray">
          <div className="fl-between">
            <strong>{done[i] ? "Completed" : "Ready to complete"}</strong>
            <span>
              {done[i] ? Number(dates[i].slice(-2)) : [15, 17, 18][i]} Dec
            </span>
          </div>
          <small>
            {done[i]
              ? "Completion recorded in this example."
              : review
                ? "In the app, this would mark the sale as completed and let the buyer and seller know."
                : "Exchanged on 8 Dec. Check that funds have arrived before confirming."}
          </small>
        </div>
        <Reveal show={review}>
          <label className="ex-date">
            Completion date
            <DateField
              min="2026-12-08"
              max="2026-12-18"
              value={dates[i]}
              onChange={(e) => {
                const date = e.target.value;
                setDates(dates.map((v, n) => (n === i ? date : v)));
              }}
            />
          </label>
        </Reveal>
        {!done[i] && (
          <div className="fl-actions">
            {review && <button onClick={() => ask(false)}>Cancel</button>}
            <Main
              disabled={
                review && (dates[i] < "2026-12-08" || dates[i] > "2026-12-18")
              }
              run={() => {
                if (!review) {
                  ask(true);
                  return;
                }
                save(done.map((v, n) => v || n === i));
                ask(false);
                notice("Example completion recorded");
              }}
            >
              {review ? "Simulate completion" : "Review completion"}
            </Main>
          </div>
        )}
      </div>
    </>
  );
}
export function Panel({ page, go, target }: { page: number; go: Go } & Target) {
  switch (page) {
    case 3:
      return <Hub go={go} />;
    case 4:
      return <Files go={go} />;
    case 5:
      return <Enquiries />;
    case 6:
      return <Updates target={target} />;
    case 7:
      return <Chain target={target} />;
    case 8:
      return <Analytics go={go} />;
    case 9:
      return <Emails />;
    case 12:
      return <Diary />;
  }
}
export const destinations = [
  [Bell, "Try a reminder", "See who needs chasing."],
  [ListChecks, "Create a personal task", "No sale needed."],
  [Target, "Set your contact schedule", "Plan buyer and seller updates."],
  [House, "Explore Hub", "See what needs attention."],
  [FolderOpen, "Browse sample files", "Open a sale and see the next step."],
  [ChatCircleDots, "Review enquiries", "See what’s outstanding."],
  [Clock, "Read the latest updates", "Catch up on solicitor replies."],
  [LinkSimple, "Explore a chain", "Check which link is holding things up."],
  [ChartBar, "See the forecast", "Explore fees and exchanges."],
  [Envelope, "Preview an email", "See a client update."],
  [Handshake, "Set up partners", "Save a preferred firm."],
  [Buildings, "Set up an agency", "Start a client portfolio."],
  [CalendarCheck, "Open the diary", "Review upcoming completions."],
] as const;
