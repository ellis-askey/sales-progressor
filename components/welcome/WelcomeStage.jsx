"use client";
// First-party welcome stage. The same composition renders in the signed-in
// shell and Canonical. Bind DOM work to the disposable frame, never the shell.
import React, { useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/arc/button/button";
import { PropertyThumb } from "@/components/ui/PropertyThumb";
import { ContactAvatar } from "@/components/ui/Avatar";
import { AnimatedTick } from "@/components/ui/AnimatedTick";
import { BlurCount } from "@/components/ui/BlurCount";
import {
  Moon,
  Sun,
  PaperPlaneTilt,
  EnvelopeSimple,
  ArrowCounterClockwise,
  Clock,
  ClockCountdown,
  Bell,
  CalendarBlank,
} from "@phosphor-icons/react";
import { useLayoutEffect as layoutEffect, useRef as ref, useEffect as effect } from "react";
import { Switch } from "@/components/futureglass/liquid-glass/controls/Switch";
import { GlassTabs } from "@/components/futureglass/liquid-glass/glass-tabs";
import {
  SlidersHorizontal,
  Users,
  Scales,
  Chats,
  LinkSimple,
  Eye,
  Info,
  CaretDown,
  X,
  Check,
  WarningCircle,
  ArrowsClockwise,
  Buildings,
  CalendarCheck,
  ShieldCheck,
  Mailbox,
  PaperPlaneRight,
  Briefcase,
  ArrowClockwise,
} from "@phosphor-icons/react";
import { ArrowRight, ArrowLeft, CaretRight, MapPin, HouseLine, Plus, EnvelopeOpen } from "@phosphor-icons/react";
import {
  UploadSimple,
  UserPlus,
  FileText,
  ArrowLineDown,
  MapPinLine,
  PencilSimple,
  FileArrowUp,
} from "@phosphor-icons/react";
import { Tray, CalendarDots } from "@phosphor-icons/react";
import { LabelInput } from "@/components/ui/LabelInput";
export function createWelcomeStage(window, api) {
  const document = window.document,
    desk = window.cutReview,
    identity = api.identity;
  const matchMedia = window.matchMedia.bind(window),
    requestAnimationFrame = window.requestAnimationFrame.bind(window),
    cancelAnimationFrame = window.cancelAnimationFrame.bind(window),
    getComputedStyle = window.getComputedStyle.bind(window),
    setTimeout = window.setTimeout.bind(window),
    clearTimeout = window.clearTimeout.bind(window);
  const location = { hash: window.startView, search: "", replace: () => api.restart() };
  const live = !api.fixture;
  const startPath = window.startView;
  const firmFor = (org) => (identity.org === org ? identity.company : org ? "Orchard Progression" : "Rose & Vale");
  const restartJourney = () => api.restart();
  const handoffStart = ["#memo", "#postcode", "#start", "#start-postcode"].includes(startPath);
  const directPath =
    startPath === "#memo"
      ? "memo"
      : startPath === "#postcode" || startPath === "#start-postcode"
        ? "post"
        : "start";
  const titles = [
    ["Three sales.", "Three loose ends."],
    ["Alex hasn’t confirmed", "his solicitor yet."],
    ["We follow up", "on your schedule."],
    ["Alex confirms", "in his portal."],
    ["One less call", "for you."],
    ["Maple Law still", "haven’t replied."],
    ["Your Hub shows you", "when to step in."],
  ];
  const homes = ["14 Rose Lane", "6 The Crescent", "8 Maple Court"];
  const jobs = ["Solicitor instruction", "Draft contract pack", "Mortgage offer"];
  function samplePortrait(sale, side) {
    return side === "buyer" && sale.sample && sale.buyer === "Alex Taylor" ? "/welcome/alex.jpg" : null;
  }
  function Proof({ size = 22 }) {
    return (
      <svg
        className="proof"
        viewBox="0 0 24 24"
        width={size}
        height={size}
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path className="trace-check" strokeWidth="2.45" d="M4 12L9 17L20 6" />
      </svg>
    );
  }
  function Picture({ index = 0 }) {
    return (
      <span className="photo">
        <PropertyThumb size={53} photoUrl={"/welcome/house-" + "abc"[index] + ".jpg"} />
      </span>
    );
  }
  function Person({ legal = false }) {
    return (
      <div className="person">
        <ContactAvatar
          image={legal ? null : "/welcome/alex.jpg"}
          identityRole={legal ? "solicitor" : "buyer"}
          contact={{ name: legal ? "Maple Law" : "Alex Taylor" }}
          size={38}
        />
        <div>
          <strong>{legal ? "Maple Law" : "Alex Taylor"}</strong>
          <small>{legal ? "Seller’s solicitor" : "Buyer"}</small>
        </div>
      </div>
    );
  }
  function Tick({ size = 20 }) {
    return (
      <span className="tick" aria-hidden="true">
        <i className="tint" />
        <AnimatedTick size={size} strokeWidth={2.7} color="currentColor" />
      </span>
    );
  }
  function Count({ name, initial }) {
    const [n, set] = useState(initial);
    if (desk)
      return (
        <span className="count">
          <span data-figure={name}>
            <span>{initial}</span>
            <span>{name === "files" ? 2 : 1}</span>
          </span>
        </span>
      );
    window.setCount[name] = set;
    return (
      <span className="count">
        <BlurCount value={n} />
      </span>
    );
  }
  function File({ i }) {
    return (
      <div id={"file" + i} className="pane file">
        <div className="address">
          <Picture index={i} />
          <div>
            <strong>{homes[i]}</strong>
            <small>{jobs[i]}</small>
          </div>
          <div className="calendar">
            <i className="reflection" />
            {[
              ["Mon", "14"],
              ["Tue", "15"],
              ["Wed", "16"],
              ["Thu", "17"],
              ["Fri", "18"],
            ].map(([day, num], j) => (
              <div className="leaf" key={day}>
                <small>{day}</small>
                <b>{num}</b>
              </div>
            ))}
          </div>
          {i === 0 && (
            <span className="cleared">
              <Proof size={24} />
            </span>
          )}
        </div>
        {i === 0 ? (
          <div id="first-detail" className="more">
            <div className="line">
              <Person />
              <span className="badge wait">
                <Clock />
                Unconfirmed
              </span>
            </div>
            <div id="schedule" className="inset line">
              <span className="mail-icon">
                <EnvelopeSimple size={22} />
              </span>
              <strong>Automatic chase</strong>
              <span className="digits">
                {["0", "9", ":", "2", "9"].map((d, k) => (
                  <span key={k}>
                    <i>{d}</i>
                    <i>{"09:30"[k]}</i>
                  </span>
                ))}
              </span>
            </div>
          </div>
        ) : i === 1 ? (
          <div className="more" id="second-detail">
            <div className="line">
              <Person legal />
              <div className="states">
                <span className="badge" id="response">
                  <span>
                    <Proof size={16} />
                    Chased
                  </span>
                  <span>
                    <Clock />
                    Awaiting reply
                  </span>
                  <span>
                    <ClockCountdown />
                    Overdue
                  </span>
                </span>
              </div>
            </div>
            <div className="inset line" id="deadline">
              <CalendarBlank size={21} />
              <strong>Reply due</strong>
              <span>Thu 17 Dec</span>
            </div>
          </div>
        ) : null}
      </div>
    );
  }
  function Agency({ business = false }) {
    if (firmFor(business) !== (business ? "Orchard Progression" : "Rose & Vale"))
      return (
        <div className="agency j-own">
          <div className="or-logo" aria-hidden="true">
            {firmFor(business)[0]?.toUpperCase()}
          </div>
          <span>{firmFor(business)}</span>
        </div>
      );
    if (business)
      return (
        <div className="agency orchard">
          <div className="or-logo" aria-hidden="true">
            O
          </div>
          <span>{firmFor(true)}</span>
        </div>
      );
    return (
      <div className="agency">
        <svg viewBox="0 0 50 50" fill="none" aria-hidden="true">
          <rect x="0" y="0" width="50" height="50" rx="13" fill="#1c453a" />
          <path
            fill="#f6f2dd"
            fillRule="evenodd"
            d="M10 12H23C36 12 36 25 26 26C32 26 32 38 41 37C35 40 31 39 28 35L24 29Q23 27 18 27V35Q18 37 22 37V38H10V37Q14 37 14 35V15Q14 13 10 13ZM18 13.5V25.8C31 27 30 13 22 13.5Z"
          />
          <path d="M32 22C30 16 35 11 41 10C41 16 38 21 32 22Z" fill="#b4ca94" />
          <path d="M31 24L38 14" stroke="#1c453a" strokeWidth=".7" />
        </svg>
        <span>
          {firmFor(false) === "Rose & Vale" ? (
            <>
              Rose <i>&amp;</i> Vale
            </>
          ) : (
            firmFor(false)
          )}
        </span>
      </div>
    );
  }
  // The film always has a fictional buyer. Only the reader uses account templates.
  const buyer = {subject:"Alex, an update on 14 Rose Lane", greeting:"Hi Alex,",
    intro:"Just a quick reminder that there's an outstanding item on your purchase at 14 Rose Lane that needs your attention:",
    item:"Instruct your solicitor", action:"Confirm or update"};
  const alex = [buyer,buyer];
  function Letter() {
    const [business, setBusiness] = useState(identity.org);
    window.filmBrand = setBusiness;
    const excerpt = alex[+business];
    return (
      <div id="letter" className="sheet" data-owner={business ? "orchard" : "rose"}>
        <div className="line sender">
          <Agency business={business} />
          <span className="from">{identity.first}</span>
        </div>
        <div className="recipient">
          To <strong>Alex Taylor</strong>
        </div>
        <div id="subject" className="ink" data-line={excerpt.subject}></div>
        <div id="message" className="ink" data-line={excerpt.greeting + "\n" + excerpt.intro}></div>
        <div id="signoff" className="line">
          <div className="task-ink">
            <i />
            {excerpt.item}
            <svg aria-hidden="true" width="134" height="9" viewBox="0 0 134 9">
              <path
                d="M2 6.8Q54 0.4 131.3 3.2"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                pathLength="1"
              />
            </svg>
          </div>
          <span>{excerpt.action}</span>
        </div>
        <div id="fold"></div>
        <div id="flap"></div>
        <div id="lower"></div>
      </div>
    );
  }
  function Portal() {
    return (
      <div id="portal" className="pane">
        <div className="portal-image">
          <img src="/welcome/house-a.jpg" alt="" />
        </div>
        <strong id="home-name">14 Rose Lane</strong>
        <small id="portal-job">{jobs[0]}</small>
        <div id="profile">
          <i className="echo" />
          <ContactAvatar identityRole="buyer" image="/welcome/alex.jpg" contact={{ name: "Alex Taylor" }} size={48} />
        </div>
        <div className="confirm-copy">
          <strong>Instruct your solicitor</strong>
          <p>Have you asked a solicitor to act for you on this purchase?</p>
        </div>
        <div className="confirm-wrap">
          <div id="confirm">
            <span>Confirm</span>
            <i />
          </div>
          <span id="touch" />
          <div id="success">
            <Proof size={22} />
            <span>Solicitor instructed</span>
          </div>
        </div>
      </div>
    );
  }
  function Hub() {
    const [sent, save] = useState(false);
    window.clearDemoTask = () => save(false);
    window.sentDemo = () => save(true);
    return (
      <div id="hub" className="pane">
        <div className="hubTitle">
          <span className="ringer">
            <Bell size={19} weight="regular" />
          </span>
          Needs your attention
          <Count initial={0} name="hub" />
        </div>
        <div className="address">
          <Picture index={1} />
          <div>
            <strong>{homes[1]}</strong>
            <small>{jobs[1]}</small>
          </div>
          <span className="badge late">Overdue</span>
        </div>
        <div className="actionRow" aria-live="polite">
          <div className="call">
            <ContactAvatar identityRole="solicitor" contact={{ name: "Maple Law" }} size={36} />
            <span>
              Maple Law<small>{sent ? "Awaiting reply" : "No reply yet"}</small>
            </span>
          </div>
          {sent ? (
            <span className="receipt" tabIndex={-1}>
              <Proof size={20} />
              Chased just now
            </span>
          ) : (
            <Button
              aria-label="Chase Maple Law"
              className="task"
              size="md"
              variant="secondary"
              onClick={() => window.reviewChase()}
            >
              <PaperPlaneTilt size={17} />
              Chase
            </Button>
          )}
        </div>
      </div>
    );
  }
  function Review() {
    const [business, rename] = useState(identity.org);
    window.filmReview = rename;
    return (
      <dialog id="review" aria-labelledby="review-label" className="pane">
        <div className="review-inner">
          <h2 id="review-label">Chase Maple Law</h2>
          <p className="ref">6 The Crescent</p>
          <div className="note">
            <div className="sender line">
              <Agency business={business} />
              <span className="from">{identity.name}</span>
            </div>
            <p>Hi,</p>
            <p>Could you let me know whether the draft contract pack for 6 The Crescent has been sent yet?</p>
            <p>
              Many thanks,
              <br />
              {identity.first}
            </p>
          </div>
          <div className="buttons">
            <Button size="md" variant="ghost" id="cancel">
              Cancel
            </Button>
            <Button size="md" variant="primary" id="send">
              <PaperPlaneTilt size={17} />
              Simulate send
            </Button>
          </div>
        </div>
      </dialog>
    );
  }
  function Headlines() {
    return (
      <div id="heads">
        {titles.map((lines, i) => (
          <div className="headline" key={i}>
            {lines.map((l, k) => (
              <div key={k}>
                {l.split(" ").map((w, j) => (
                  <span key={j}>
                    {j ? " " : ""}
                    {w}
                  </span>
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
    );
  }
  const sets = (company) => [
    [
      Users,
      company ? "Buyer & seller chases" : "Client chases",
      "Ask buyers and sellers to confirm steps.",
      ["buyer", "seller"],
    ],
    [
      Scales,
      "Solicitor chases",
      company
        ? "Chase legal steps and ask if enquiries have been raised."
        : "Chase outstanding legal steps.",
      company ? ["solicitor", "raiseBuyer", "raise"] : ["solicitor"],
    ],
    [
      Chats,
      "Enquiry chases",
      company ? "Follow up on outstanding replies." : "Check enquiries are raised and chase replies.",
      company ? ["reply"] : ["raiseBuyer", "raise", "reply"],
    ],
    [
      EnvelopeSimple,
      "Weekly client updates",
      "Email clients in quieter weeks.",
      ["weeklyBuyer", "weeklySeller"],
    ],
    [LinkSimple, "Chain updates", "Update connected agents.", ["chain"]],
  ];
  const names = {
    buyer: ["Buyer", "Alex Taylor", "Buyer"],
    seller: ["Seller", "Sam Morgan", "Seller"],
    solicitor: ["Milestones", "Example Legal", "Seller’s solicitor"],
    raiseBuyer: ["Buyer", "Alex Taylor", "Buyer"],
    raise: ["Solicitor", "Jo", "Buyer’s solicitor"],
    reply: ["Replies", "Jo", "Seller’s solicitor"],
    weeklyBuyer: ["Buyer", "Alex Taylor", "Buyer"],
    weeklySeller: ["Seller", "Sam Morgan", "Seller"],
    chain: ["Chain", "Jamie", "Connected agent"],
  };
  const timing = (key) => {
    const who = names[key][2].toLowerCase();
    switch (key) {
      case "buyer":
      case "seller":
        return [
          ["When a step is due", "We ask the " + who + " to confirm it in their portal."],
          [
            "If there’s no answer",
            "We follow up on the schedule for that step. A reply pauses reminders. Confirmation stops them.",
          ],
          [
            "Back to you",
            "We flag it after 14 days without progress, or at the end of the final response period if that comes sooner.",
          ],
        ];
      case "solicitor":
        return [
          ["One email for the solicitor", "We group the steps that are due for confirmation."],
          [
            "While we wait",
            "Each step has its own follow-up interval, measured in working days. Confirmed steps drop out.",
          ],
          ["Back to you", "We flag a step if a full interval passes after the last reminder without a reply."],
        ];
      case "raise":
      case "raiseBuyer":
        return [
          [
            "7 working days after searches are ordered",
            "We ask the buyer if their solicitor has raised enquiries.",
          ],
          ["Day 10", "Still waiting for confirmation? We ask the buyer’s solicitor."],
          [
            "Day 13",
            "If there’s still no answer, we stop and flag the sale for you. A promised date pauses both chases and alerts until then.",
          ],
        ];
      case "reply":
        return [
          [
            "After 6 working days",
            "We contact the solicitor who owes a reply. We count from when enquiries opened or last moved forward.",
          ],
          [
            "Every 5 working days",
            "We follow up. If there’s contact but no reply to the enquiries, we check again 3 working days later.",
          ],
          [
            "Day 13",
            "Without progress, we stop chasing and flag the sale for you. Contact alone doesn’t change that date.",
          ],
        ];
      case "weeklyBuyer":
      case "weeklySeller":
        return [
          ["In quieter weeks", "We send the " + who + " a progress update on their active sale."],
          [
            "Already in touch?",
            "We skip it if an update went out in the past 7 days. Paused and unsubscribed clients are excluded.",
          ],
        ];
      case "chain":
        return [
          ["When a relevant step is confirmed", "We gather changes on the linked sale for 10 minutes."],
          ["One update", "Connected agents get a single email. We don’t chase them for a reply."],
        ];
    }
  };
  const reduced = () => matchMedia("(prefers-reduced-motion:reduce)").matches;
  const target = (sel) => document.querySelector(sel);
  const note = (name, n = 0, el = null) => window.glassNote?.(name, n, el);
  const easeCurve = "cubic-bezier(.18,.78,.19,1)";
  function motion(el, frames, duration, delay = 0, easing = easeCurve) {
    if (!el || !el.animate || reduced()) return;
    return el.animate(frames, { duration, delay, easing, fill: "backwards" });
  }
  function arrive(el, delay = 0, y = 10) {
    return motion(
      el,
      [
        { opacity: 0, transform: "translateY(" + y + "px)", filter: "blur(3px)" },
        { opacity: 1, transform: "none", filter: "none" },
      ],
      445,
      delay,
    );
  }
  // A single open of the eyelid and one narrow reflection across the preview area.
  function PreviewEye() {
    return (
      <svg
        className="viewIcon"
        aria-hidden="true"
        width="19"
        height="19"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M1.8 12Q5.6 4.6 12 4.6T22.2 12Q18.4 19.4 12 19.4T1.8 12Z" />
        <circle cx="12" cy="12" r="3.35" />
      </svg>
    );
  }
  function introduceEye(choice) {
    if (!choice || reduced()) return;
    const run = (el, frames, duration, delay) =>
      motion(el, frames, duration, delay, "cubic-bezier(.27,.07,.14,1)");
    run(
      choice.querySelector(".glint i"),
      [
        { transform: "translateX(-105%)", opacity: 0 },
        { opacity: 1, offset: 0.23 },
        { opacity: 0.89, offset: 0.54 },
        { transform: "translateX(105%)", opacity: 0 },
      ],
      990,
      570,
    );
    run(
      choice.querySelector(".viewIcon"),
      [
        { transform: "scale(1,1)" },
        { transform: "scale(1.04,.11)", offset: 0.22 },
        { transform: "scale(1.16,1.12)", offset: 0.54 },
        { transform: "scale(1,1)" },
      ],
      720,
      798,
    );
    run(
      choice.querySelector(".viewIcon circle"),
      [
        { transform: "translateX(0)" },
        { transform: "translateX(-1.9px)", offset: 0.42 },
        { transform: "translateX(0)" },
      ],
      600,
      1030,
    );
  }
  function imply(value, business) {
    // The buyer check follows different switches for external progression.
    const enquiry = value & (business ? 2 : 4),
      weekly = value & 8;
    if (value & 1 || (!weekly && !enquiry)) return "";
    if (weekly && enquiry) return "Buyers can still receive enquiry checks and weekly updates.";
    return weekly
      ? "Buyers and sellers can still receive weekly updates."
      : "Buyers can still be asked if enquiries have been raised.";
  }
  function Badge({ size = 20 }) {
    return (
      <span className="draw-check">
        <Tick size={size} />
      </span>
    );
  }
  function Round({ label, click, children, extra = "", ...props }) {
    return (
      <button
        type="button"
        aria-label={label}
        title={label}
        onClick={click}
        className={"hw-action-circle tool " + extra}
        {...props}
      >
        {children}
      </button>
    );
  }
  function LetterText({ id, org, letter }) {
    const host = ref(null);
    layoutEffect(() => {
      const root = host.current.shadowRoot || host.current.attachShadow({ mode: "open" });
      const template = new DOMParser().parseFromString(letter.html, "text/html");
      const texts = document.createTreeWalker(template.body, NodeFilter.SHOW_TEXT);
      for (let node = texts.nextNode(); node; node = texts.nextNode()) {
        if (!live)
          node.nodeValue = node.nodeValue.replace(/Rose & Vale|Orchard Progression|Ellis Askey/g, (label) =>
            label === "Ellis Askey" ? identity.name : firmFor(label === "Orchard Progression"),
          );
      }
      const mail = document.createElement("div");
      mail.id = "mail";
      mail.style.cssText = template.body.style.cssText;
      mail.append(...Array.from(template.body.childNodes));
      const size = document.createElement("style");
      size.textContent = `
  :host{display:block;color-scheme:light;color:#20222c;background:white;overflow:hidden;line-height:1.45;letter-spacing:normal}
  #mail{color:#20222c;overflow-wrap:anywhere;max-width:100%;background:white!important}
  #mail table{max-width:100%!important;box-sizing:border-box}
  #mail>table{width:100%!important;padding:0!important;background:#fff!important}
  #mail>table>tbody>tr>td{padding:0!important}
  #mail table[width="560"],#mail table[width="600"],#mail table[width="620"],#mail table[width="640"]{width:100%!important;max-width:100%!important;table-layout:fixed!important;padding:0!important;box-shadow:none!important}
  #mail .shell{padding:0!important}
  #mail a{pointer-events:none;cursor:default}
  #mail > p:first-child{margin-top:0!important}
  #mail p:last-child{margin-bottom:0!important}
  #mail td{overflow-wrap:anywhere;max-width:100%}
  #mail *[style*="color:#c0c4d0"]{color:#676b72!important}
  `;
      root.replaceChildren(...template.head.querySelectorAll("style"), mail, size);
    }, [id, org, letter]);
    return <div className="real-letter" ref={host} />;
  }
  function Reader({
    org,
    people,
    row,
    active,
    change,
    close,
    mini,
    mode,
    transmit,
    sending,
    busy,
    loadError,
    refresh,
    lastTest,
  }) {
    const [Icon, title, summary, keys] = row;
    const [, contact, role] = names[active];
    const [loaded, receiveMail] = useState(null),
      [attempt, retry] = useState(0);
    const letter = live ? (loaded?.id === active ? loaded.result : null) : window.letters[+org][active];
    effect(() => {
      if (!live) return;
      let stale = false;
      receiveMail(null);
      api.preview(active).then(
        (result) => {
          if (!stale) receiveMail({ id: active, result });
        },
        () => {
          if (!stale) receiveMail({ id: active, result: null });
        },
      );
      return () => {
        stale = true;
      };
    }, [active, attempt]);
    if (live) {
      loadError = loaded?.id === active && !letter;
      refresh = () => retry((x) => x + 1);
    }
    const [detail, show] = useState("");
    const [pending, setPending] = useState(true);
    const area = ref(null),
      prev = ref(active),
      frame = ref(null);
    const expand = (k) => {
      const opening = k !== detail;
      if (opening || detail === "timing")
        area.current.scrollTo({ top: 0, behavior: reduced() ? "instant" : "smooth" });
      show(opening ? k : "");
    };
    let description =
      sending === "failed"
        ? "Test failed. You can retry safely."
        : sending === "sent"
          ? "Simulated test to ellis@example.test"
          : sending === "posting"
            ? "Preparing your test…"
            : "Preview only. No emails are sent.";
    if (live)
      description = !api.verified
        ? "Verify your email in Settings before sending a test."
        : sending === "sent"
          ? "Test sent to " + api.accountEmail
          : sending === "posting"
            ? "Sending your test…"
            : sending === "failed"
              ? lastTest?.reason || "We couldn’t send that test. Please try again."
              : "Only you will receive this test.";
    if (lastTest && lastTest.key !== active) {
      const { caption, state } = lastTest;
      description =
        caption +
        " · " +
        (state === "posting"
          ? "Preparing test…"
          : state === "sent"
            ? live
              ? "Test sent"
              : "Test complete (simulated)"
            : "Test failed. Open to retry.");
    }
    layoutEffect(() => {
      const direction = keys.indexOf(active) >= keys.indexOf(prev.current) ? 1 : -1;
      prev.current = active;
      show("");
      area.current.scrollTop = 0;
      if (mode === "slow") {
        setPending(true);
        let t = setTimeout(() => {
          setPending(false);
          motion(
            frame.current,
            [
              { opacity: 0.49, transform: "translateY(4px)" },
              { opacity: 1, transform: "none" },
            ],
            265,
          );
        }, 1200);
        return () => clearTimeout(t);
      }
      setPending(false);
      motion(
        frame.current,
        [
          { opacity: 0.15, transform: "translateX(" + direction * 12 + "px)" },
          { opacity: 1, transform: "none" },
        ],
        355,
      );
    }, [active, org, mode]);
    const unready = pending || !letter || loadError;
    const short = keys.length > 1;
    return (
      <div className="reader" aria-labelledby="letterTitle">
        <div className="readtop">
          <div className="c-between">
            <h2 id="letterTitle" tabIndex={-1}>
              {title}
            </h2>
            {mini ? (
              <>
                <div className="smallBeing" data-here="reading" />
                <Round click={close} label="Close email preview" extra="dismiss">
                  <X size={19} />
                </Round>
              </>
            ) : (
              <Eye className="eyeMark" size={21} />
            )}
          </div>
          {short && (
            <GlassTabs
              value={active}
              key={keys.join()}
              aria-label="Email example"
              futureGlass
              className="segments"
              size="lg"
              options={keys.map((k) => ({ label: names[k][0], value: k }))}
              onValueChange={change}
            />
          )}
          <button
            className="timing"
            onClick={() => expand("timing")}
            aria-expanded={detail === "timing"}
            aria-controls="send-time"
          >
            <Clock size={18} />
            When do we send this?
            <CaretDown size={15} />
          </button>
        </div>
        <div className="paper-scroll" ref={area} tabIndex={0} role="region" aria-label="Email and timing">
          <div className="unfold" id="send-time" data-open={detail === "timing"} inert={detail !== "timing"}>
            <div>
              <div className="time-explain">
                {timing(active).map(([topic, copy], i) => (
                  <div key={topic} style={{ "--stagger": i * 50 + "ms" }}>
                    {i === 0 ? (
                      <CalendarCheck />
                    ) : i === 1 ? (
                      <ArrowsClockwise />
                    ) : active === "chain" ? (
                      <LinkSimple />
                    ) : (
                      <Bell />
                    )}
                    <div>
                      <strong>{topic}</strong>
                      <p>{copy}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="paper-body" ref={frame} data-lowered={detail === "timing"}>
            {loadError ? (
              <div className="waiting">
                <WarningCircle size={28} />
                <strong>We couldn’t load this email.</strong>
                <Button variant="secondary" size="md" onClick={refresh}>
                  Try again
                </Button>
              </div>
            ) : pending || !letter ? (
              <div className="waiting sk" role="status" aria-label="Loading email">
                {[72, 47, 57, 33, 80, 95, 63, 45].map((n, i) => (
                  <i key={i} style={{ width: n + "%" }} />
                ))}
              </div>
            ) : (
              <>
                <div className="envelope-head">
                  <h3>{letter.subject}</h3>
                  <div className="identity">
                    <Agency business={org} />
                    <div className="postcard">
                      <div>
                        <i>From</i>
                        <span>
                          {live ? (
                            letter.from.replace(/\s*<[^>]*>$/, "")
                          ) : (
                            <>
                              {identity.first} at {people}
                              {org && <em className="via"> via Sales Progressor</em>}
                            </>
                          )}
                        </span>
                      </div>
                      <div>
                        <i>To</i>
                        <span>
                          {contact}
                          <em> · {role}</em>
                        </span>
                      </div>
                    </div>
                    <Round
                      extra="more-info"
                      aria-expanded={detail === "from"}
                      aria-controls="from-info"
                      label="Which email address do we use?"
                      click={() => expand("from")}
                    >
                      <Info size={19} />
                    </Round>
                  </div>
                  <div className="unfold" id="from-info" data-open={detail === "from"} inert={detail !== "from"}>
                    <div>
                      <div className="sender-info">
                        <strong>Which address will people see?</strong>
              {live&&letter?.from&&<p>{letter.from}</p>}
                        <p>
                          {org
                            ? "This example uses the Sales Progressor address with your business name. For a client agency, we use its branding and email address where available."
                            : "We use your agency’s email address and branding when available. Otherwise, people see your agency name with a Sales Progressor address."}
                        </p>
                        <p>
                          Test emails use the Sales Progressor address and go only to your verified email. Links in
                          a test are disabled.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
                <LetterText id={active} org={org} letter={letter} />
              </>
            )}
          </div>
        </div>
        <div className="testfoot" data-test={sending}>
          <span
            role="status"
            aria-live="polite"
            aria-atomic="true"
            className={"testhint " + (lastTest?.state || sending)}
          >
            <span key={description}>{description}</span>
          </span>
          <Button
            size="md"
            variant="secondary"
            className={"tryMail " + sending}
            disabled={busy || unready || (live && !api.verified) || sending === "sent"}
            onClick={transmit}
          >
            <span key={sending}>
              {sending === "sent" ? (
                <Badge size={16} />
              ) : sending === "posting" ? (
                <EnvelopeSimple className="posting" size={18} />
              ) : sending === "failed" ? (
                <ArrowClockwise size={17} />
              ) : (
                <PaperPlaneTilt size={18} />
              )}
              {sending === "posting"
                ? "Sending…"
                : sending === "sent"
                  ? "Test complete"
                  : sending === "failed"
                    ? "Retry test"
                    : "Send me a test"}
            </span>
          </Button>
        </div>
      </div>
    );
  }
  const demoPlaces = [
    ["14 Rose Lane", "Pinner", "HA5 3QP", 0],
    ["6 The Crescent", "Maldon", "CM9 5HA", 1],
    ["8 Maple Court", "Dedham", "CO7 6AD", 2],
  ];
  const plain = (text) => text.toUpperCase().replace(/\s/g, "");
  const offer = "Your first exchange is on us";
  const cost = "£50 per exchange thereafter. No exchange, no fee.";
  function afterSave(n, value) {
    if (!n) return ["You’re in control", "We’ll flag what needs chasing. You decide when to get in touch."];
    const follow = value & 7,
      updates = value & 24;
    if (!follow) return ["Updates are covered", "You handle the chasing. Your Hub will show you what’s due."];
    if (!updates)
      return ["We’ll follow up for you", "We’ll send your chosen chases and flag anything that falls behind."];
    return [
      n === 5 ? "Leave the follow-ups to us" : "We’ll send the emails you chose",
      "Your Hub will flag anything that needs you.",
    ];
  }
  function Terms({ close }) {
    const modal = ref(null);
    layoutEffect(() => {
      const dialog = modal.current;
      dialog.showModal();
      target("#terms-title").focus({ preventScroll: true });
      arrive(dialog, 0, 14);
      return () => dialog.close();
    }, []);
    return (
      <dialog
        ref={modal}
        className="exchange-terms"
        onClick={(e) => {
          if (e.target === modal.current) close();
        }}
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        aria-labelledby="terms-title"
      >
        <div className="terms-inner">
          <div className="c-between">
            <h2 id="terms-title" tabIndex={-1}>
              How the fee works
            </h2>
            <Round label="Close fee details" click={close}>
              <X size={18} />
            </Round>
          </div>
          <h3>Which sale is free?</h3>
          <p>
            The first sale your agency exchanges is free, even if it was the last one you added. A sale that falls
            through before exchange won’t use up the offer.
          </p>
          <h3>When do I need a card?</h3>
          <p>
            You can start your first sale without one. We’ll ask for a card when you add a second live sale, or
            start another after your free exchange.
          </p>
          <h3>When will I pay?</h3>
          <p>
            There’s no charge for adding a sale. After your free exchange, it’s £50 each time a sale exchanges. No
            exchange, no fee.
          </p>
          <Button variant="primary" size="lg" onClick={close}>
            Got it
          </Button>
        </div>
      </dialog>
    );
  }
  function Fee({ details }) {
    return (
      <button type="button" className="conditions" aria-haspopup="dialog" onClick={details}>
        <strong>
          {offer}. <Info size={16} />
        </strong>
        <small>{cost}</small>
      </button>
    );
  }
  function SearchAddress({ choose, change, postcode, looked, search }) {
    const [results, list] = useState([]),
      lookupSeq = ref(0),
      [working, wait] = useState(false);
    const manual = (street) => api.leave({ kind: "manual", postcode: postcode.trim().toUpperCase(), street });
    const field = ref(null);
    const found = demoPlaces.filter((h) => plain(h[2]) === plain(postcode));
    const lookup = (q) => {
      change(q.toUpperCase());
      search(true);
      note("add");
      if (live) {
        const key = ++lookupSeq.current;
        wait(true);
        list([]);
        api
          .lookup(q)
          .catch(() => [])
          .then((data) => {
            if (key === lookupSeq.current) {
              list(data);
              wait(false);
            }
          });
      }
      field.current?.blur();
      requestAnimationFrame(() => {
        target(".present-results")?.focus({ preventScroll: true });
      });
    };
    return (
      <div className="lookup">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            lookup(postcode);
          }}
        >
          <label className="postcode-field">
            <input
              maxLength={10}
              autoComplete="off"
              spellCheck={false}
              autoCapitalize="characters"
              enterKeyHint="search"
              ref={field}
              id="post"
              aria-label="Property postcode"
              placeholder=" "
              type="text"
              value={postcode}
              onChange={(e) => {
                change(e.target.value.toUpperCase().replace(/[^0-9A-Z ]/g, ""));
                search(false);
              }}
              onFocus={() => {
                setTimeout(() => {
                  if (field.current === document.activeElement)
                    field.current?.scrollIntoView({ block: "center", behavior: reduced() ? "instant" : "smooth" });
                }, 260);
              }}
            />
            <span>Property postcode</span>
          </label>
          <Button type="submit" variant="primary" aria-label="Find address" disabled={!postcode.trim()} size="lg">
            <ArrowRight weight="bold" size={21} />
          </Button>
        </form>
        {looked ? (
          <div className="present-results" tabIndex={-1} aria-live="polite">
            {live ? (
              working ? (
                <div className="miss">Looking up addresses…</div>
              ) : !plain(postcode).match(/^[A-Z]{1,2}\d[A-Z0-9]?\d[A-Z]{2}$/) ? (
                <div className="miss">Check the postcode and try again.</div>
              ) : (
                <>
                  {results.map((street) => (
                    <button key={street} className="address-result" onClick={() => manual(street)}>
                      <HouseLine size={20} />
                      <strong>{street}</strong>
                      <CaretRight size={18} />
                    </button>
                  ))}
                  <div className="miss">
                    {!results.length && "No matching address available."}
                    <button onClick={() => manual("")}>Enter address manually</button>
                  </div>
                </>
              )
            ) : found.length ? (
              found.map(([street, town, pc, i]) => (
                <button key={i} className="address-result" onClick={() => choose(i)}>
                  <Picture index={i} />
                  <span>
                    <strong>{street}</strong>
                    <small>
                      {town}, {pc}
                    </small>
                  </span>
                  <CaretRight size={18} />
                </button>
              ))
            ) : (
              <div className="miss">
                {plain(postcode).match(/^[A-Z]{1,2}\d[A-Z0-9]?\d[A-Z]{2}$/) ? (
                  <>
                    Only sample addresses are available in this preview.
                    <button onClick={() => choose(undefined)}>Enter address manually</button>
                  </>
                ) : (
                  <>Check the postcode and try again.</>
                )}
                <button onClick={() => lookup(demoPlaces[0][2])}>
                  Try HA5 3QP <ArrowRight />
                </button>
              </div>
            )}
          </div>
        ) : live ? (
          <div className="try-post">
            <button onClick={() => manual("")}>Enter address manually</button>
          </div>
        ) : (
          <div className="try-post">
            <button type="button" onClick={() => lookup(demoPlaces[0][2])}>
              <MapPin size={16} />
              Try {demoPlaces[0][2]}
            </button>
          </div>
        )}
      </div>
    );
  }
  // Keep the native picker on the initiating tap, including in iOS Safari.
  // Canonical stays sample-only, without opening or reading a local file.
  function MemoUpload({ post, start, issue, to }) {
    const picker = ref(null);
    const [over, drag] = useState(false);
    const choose = () => live ? picker.current?.click() : to("memo");
    const next = (file) => {
      if (file) start({ file });
    };
    return (
      <div
        className="memo-upload"
        data-hover={over}
        onDragOver={live ? (e) => {
          e.preventDefault();
          drag(true);
        } : undefined}
        onDragLeave={() => drag(false)}
        onDrop={live ? (e) => {
          e.preventDefault();
          drag(false);
          next(e.dataTransfer.files?.[0]);
        } : undefined}
      >
        {live && (
          <input
            ref={picker}
            type="file"
            hidden
            accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = "";
              next(file);
            }}
          />
        )}
        {post ? (
          <button className="second-route" type="button" onClick={choose}>
            <FileArrowUp size={19} />
            Use a memorandum
            <CaretRight size={15} />
          </button>
        ) : (
          <Button
            type="button"
            size="lg"
            variant="primary"
            className="big-action send-doc"
            aria-describedby={live && !issue ? "memo-formats" : undefined}
            onClick={choose}
          >
            <UploadSimple weight="bold" size={20} />
            Upload memorandum of sale
          </Button>
        )}
        {live && !post && !issue && (
          <small id="memo-formats">
            <span>Or drop a file here · </span>PDF, JPG, PNG or WebP · up to 10 MB
          </small>
        )}
        {live && issue && <FileIssue message={issue} />}
      </div>
    );
  }

  function FileIssue({ message }) {
    return (
      <div className="file-issue" role="alert">
        <WarningCircle size={20} />
        <span>{message}</span>
      </div>
    );
  }

  function SampleMemo({ start, issue, to }) {
    const sample = ref(null);
    return (
      <div className="choose-file">
        <h1 tabIndex={-1}>
          Memorandum of sale<span>.</span>
        </h1>
        <p>Try the sample below. No sale will be created.</p>
        {issue && <FileIssue message={issue} />}
        <div className="sample-well">
          <button
            type="button"
            className="sample-file"
            onClick={() => start({ sample: true, rect: sample.current.getBoundingClientRect() })}
          >
            <div className="little-doc" ref={sample}>
              <FileFace src="/welcome/rose-lane.jpg" />
            </div>
            <span className="sample-title">
              <strong>14 Rose Lane</strong>
              <small>Pinner, HA5 3QP</small>
              <span className="take-sample">
                Use sample <CaretRight size={15} weight="bold" />
              </span>
            </span>
          </button>
          <a
            className="file-download hw-action-circle tool"
            download="14 Rose Lane.pdf"
            href="/welcome/rose-lane.pdf"
            aria-label="Download sample PDF"
          >
            <ArrowLineDown size={19} />
          </a>
        </div>
        <div className="split-nav">
          <button className="back-entry" onClick={() => to("start")}>
            <ArrowLeft size={17} />
            Back
          </button>
          <button className="back-entry" onClick={() => to("post")}>
            Use postcode
            <CaretRight size={15} />
          </button>
        </div>
      </div>
    );
  }
  function FirstStep({
    org,
    count,
    value,
    session,
    ready,
    review,
    scene,
    at,
    ask,
    statement,
    scenario,
    failNext,
  }) {
    const record = session.current;
    const [postcode, change] = useState(record.pc || ""),
      [looked, search] = useState(!!record.looked);
    const [issue, fail] = useState(""),
      [job, load] = useState(null);
    const [draft, hold] = useState(record.draft || emptySale);
    const destination = ref(null);
    const welcome = scene === "start",
      post = scene === "post";
    const takeoff = ref(null),
      lastSpot = ref(null);
    function to(view) {
      if (live && ["hub", "client"].includes(view)) {
        api.leave({ kind: view });
        return;
      }
      if (view !== "read") {
        record.view = view;
        load(null);
      }
      fail("");
      at(view);
    }
    function write(sale) {
      hold(sale);
      record.draft = sale;
      if (sale.source === "post") record.byPost = sale;
    }
    function populate(sale) {
      write(sale);
      to("draft");
    }
    const choose = (i) => {
      const [street, town, pc] = demoPlaces[i] || ["", "", plain(postcode).replace(/(...$)/, " $1")];
      const prev = record.byPost;
      populate(
        prev && prev.source === "post" && (prev.street === street || !street) && prev.pc === pc
          ? prev
          : { ...emptySale, street, town, pc, source: "post", photo: i },
      );
    };
    const needsAgency = api.needsClientFee || (live ? api.firstClient : org && (!record.client?.ready || !+record.client?.fee));
    const action = api.needsClientFee ? "Set a client fee" : needsAgency
      ? record.client?.pending || record.client?.ready
        ? "Continue client setup"
        : "Add your first client"
      : "Add your first sale";
    const prompt = api.needsClientFee ? "Set your fee before adding a sale" : needsAgency
      ? record.client?.ready
        ? "Set your fee for " + record.client.name
        : record.client?.pending
          ? "Connect with " + record.client.name
          : "Let’s bring your first agency on board"
      : org && !live
        ? "Add a sale for " + record.client.name
        : "Let’s get your first sale moving";
    const desc = api.needsClientFee ? "Open Clients and set a fee for the agency you’ll be working with." : needsAgency
      ? record.client?.ready
        ? "Set your fee before you add a sale for this agency."
        : record.client?.pending
          ? "Your connection is waiting for the director’s approval."
          : "Invite a new agency or connect with one that already uses TSP."
      : "We’ll fill in the details for you to check before anyone is contacted.";
    const input = (
      <SearchAddress
        {...{ choose, postcode, looked }}
        change={(v) => {
          record.pc = v;
          change(v);
        }}
        search={(v) => {
          record.looked = v;
          search(v);
        }}
      />
    );
    const price = (
      <div className="balance start-in">
        {!org && api.offer && <Fee details={ask} />}
        {identity.role !== "negotiator" ? (
          <button type="button" className="review-choices" onClick={review}>
            Review choices
          </button>
        ) : (
          <small>Your director manages automatic emails.</small>
        )}
      </div>
    );
    function start(job) {
      if (live) {
        if (!job.file) return;
        if (
          job.file.size > 10 * 1024 * 1024 ||
          !job.file.size ||
          !/\.(pdf|jpe?g|webp|png)$/i.test(job.file.name)
        ) {
          fail("Choose a PDF, JPG, PNG or WebP up to 10 MB.");
          return;
        }
        fail("");
        api.leave({ kind: "memo", file: job.file });
        return;
      }
      if (job.file?.size > 10485760) {
        fail("This file is over 10 MB. Try a smaller file.");
        return;
      }
      load(job);
      to("read");
    }
    function showPost() {
      flushSync(() => to("post"));
      target("#post")?.focus({ preventScroll: true });
    }
    layoutEffect(() => {
      if (!ready) return;
      const panel = destination.current;
      const scroll = panel.closest(".last-act");
      scroll.scrollTop = 0;
      window.inExchange?.measure();
      window.glassAlign();
      panel.querySelector("h1")?.focus({ preventScroll: true });
      const step = panel.querySelector(".arrival-copy");
      const last = lastSpot.current;
      const isInline = last?.element === step && (post || welcome);
      if (!step) return;
      const top = step.offsetTop;
      lastSpot.current = { element: step, top };
      if (isInline) {
        const y = last.top - top;
        if (Math.abs(y) > 1) motion(step, [{ translate: "0 " + y + "px" }, { translate: "0 0" }], 386);
      } else if (!welcome || panel.dataset.loaded) {
        if (scene === "draft") {
          const rows = panel.querySelectorAll(
            ".new-title,.new-property,.sale-facts,.manual-start,.new-contact,.read-from,.how-buy,.what-now,.demo-stop",
          );
          const rect = takeoff.current;
          takeoff.current = null;
          const pic = panel.querySelector(".new-property .photo");
          rows.forEach((n, i) => {
            if (rect && pic && i === 1) {
              const b = pic.getBoundingClientRect();
              const tx = rect.left + rect.width / 2 - b.left - b.width / 2,
                ty = rect.top + rect.height / 2 - b.top - b.height / 2;
              motion(
                pic,
                [
                  {
                    transform:
                      "translate3d(" +
                      tx +
                      "px," +
                      ty +
                      "px,0) scale(" +
                      rect.width / b.width +
                      "," +
                      rect.height / b.height +
                      ")",
                  },
                  { transform: "none" },
                ],
                510,
                0,
                "cubic-bezier(.19,.82,.25,1)",
              );
              arrive(n.children[1], 186, 8);
              arrive(n.children[2], 254, 6);
            } else arrive(n, [24, 60, 220, 308, 393, 474, 532, 578, 617][i] || 0, 11);
          });
        } else if (!["read", "hub", "creating"].includes(scene))
          arrive(panel.querySelector(".arrival-copy"), 0, 9);
      }
      panel.dataset.loaded = "true";
    }, [scene, ready]);
    layoutEffect(() => {
      if (!ready || !post || !lastSpot.current) return;
      const current = lastSpot.current;
      const delta = current.top - current.element.offsetTop;
      if (Math.abs(delta) > 1) {
        motion(current.element, [{ translate: "0 " + delta + "px" }, { translate: "0 0" }], 342);
        current.top = current.element.offsetTop;
      }
    }, [looked, post, ready]);
    return (
      <div className="first-steps" data-view={scene} ref={destination} inert={!ready}>
        <div className="return-seat" aria-hidden="true" />
        {scene === "hub" ? (
          <SalesHome {...{ draft, record, to, write, review, org, value, ask }} />
        ) : welcome || post ? (
          <div className="arrival-copy" key="entry">
            <div className="static-ack">{statement[0]}.</div>
            <h1 className="start-in" tabIndex={-1}>
              {prompt}
              <span>.</span>
            </h1>
            <p className="start-in" key={scene}>
              {post ? "Find the property using its postcode. You can add the other details yourself." : desc}
            </p>
            <div className="start-in do-next">
              <div key={scene} className="swap-entry">
                {needsAgency ? (
                  <Button size="lg" className="big-action" variant="primary" onClick={() => to("client")}>
                    <Plus size={19} weight="bold" />
                    {action}
                  </Button>
                ) : (
                  <>
                    {post && input}
                    <MemoUpload {...{ post, start, issue, to }} />
                    {!post && (
                      <button className="second-route" type="button" onClick={showPost}>
                        <MapPinLine size={19} />
                        Start with a postcode
                        <CaretRight size={15} />
                      </button>
                    )}
                  </>
                )}
              </div>
              {record.draft && (
                <button className="back-entry resume-file" onClick={() => to("draft")}>
                  Resume {record.draft.street || "draft sale"} <CaretRight size={15} />
                </button>
              )}
              <button className="go-hub" onClick={() => to("hub")}>
                Explore my Hub <ArrowRight size={17} />
              </button>
            </div>
            {price}
          </div>
        ) : (
          <div className="arrival-copy" key={scene}>
            {scene === "memo" ? (
              <SampleMemo {...{ to, start, issue }} />
            ) : scene === "read" ? (
              <ReaderView
                job={desk ? { sample: true } : job}
                cancel={() => {
                  note("settle");
                  to("memo");
                }}
                finish={(rect, sale) => {
                  takeoff.current = rect;
                  populate(sale);
                }}
                issue={(why) => {
                  note("issue");
                  to("memo");
                  fail(why);
                }}
              />
            ) : scene === "draft" ? (
              <DraftSale
                {...{ draft, write, to, record }}
                back={() => to(draft.source === "memo" ? "memo" : "post")}
                another={() => to(draft.source === "memo" ? "post" : "memo")}
              />
            ) : scene === "client" ? (
              <ClientSetup {...{ record, to }} />
            ) : scene === "review" ? (
              <CheckFile {...{ record, to, review, draft, org, value, ask, scenario, failNext }} />
            ) : scene === "creating" ? (
              <Filing {...{ record, to, draft, org }} />
            ) : null}
          </div>
        )}
      </div>
    );
  }
  function Exchange({ org, owner, count, value, session, review, fast, recap, scenario, failNext }) {
    const root = ref(null),
      [ready, arrived] = useState(!!desk && desk.shot.scene !== "exchange"),
      [terms, seePrice] = useState(false);
    const [scene, at] = useState(
      desk
        ? desk.shot.scene === "exchange"
          ? "start"
          : desk.shot.scene
        : (fast && session.current.view) || "start",
    );
    const statement =
      identity.role === "negotiator"
        ? ["Your workspace is ready", "Your director manages automatic emails."]
        : afterSave(count, value);
    layoutEffect(() => {
      const panel = root.current,
        skip = target("#skip");
      const action = window.directExchange(panel, org, fast || (!org && !api.offer), () => {
        if (desk) return;
        arrived(true);
        skip.hidden = true;
      });
      window.inExchange = action;
      const sync = () => {
        action.measure();
        window.glassAlign();
      };
      const observer = new ResizeObserver(sync);
      panel
        .querySelectorAll(".ack-seat,.first-steps,.engraving,.return-seat,.arrival-copy")
        .forEach((n) => observer.observe(n));
      panel.addEventListener("scroll", sync, { passive: true });
      target("#confirmTitle")?.focus({ preventScroll: true });
      window.glassDock("saved");
      skip.textContent = "Skip";
      skip.hidden = fast || reduced() || (!org && !api.offer);
      return () => {
        observer.disconnect();
        panel.removeEventListener("scroll", sync);
        action.close();
        skip.hidden = true;
        if (window.inExchange === action) {
          window.inExchange = null;
          target("#narration").textContent = "";
        }
      };
    }, []);
    layoutEffect(() => {
      if (!ready) return;
      window.glassAlign();
      if (reduced())
        target("#narration").textContent =
          statement.join(". ") + (org || !api.offer ? "" : " " + offer + ". " + cost);
    }, [ready]);
    return (
      <section
        ref={root}
        className="last-act"
        data-ready={ready}
        data-org={org}
        data-current={scene}
        aria-label="Getting started"
      >
        <div className="prelude" aria-hidden={ready}>
          <div className="ack-seat" data-here="centre" />
          <div className="ack-copy">
            <h1 tabIndex={-1} id="confirmTitle">
              {statement[0]}
              <span>.</span>
            </h1>
            <p>{statement[1]}</p>
          </div>
        </div>
        <div className="exchange-event" aria-hidden="true">
          <div className="engraving" />
          <div className="exchange-copy">
            <h1>
              <span className="lead">{org ? "An extra pair of hands" : "Your first exchange"}</span>{" "}
              <span className="landing">
                {org ? "on every sale" : "is on us"}
                <em>.</em>
              </span>
            </h1>
            <small>
              {org ? "Your Hub brings every agency’s sales together. Each agency sees only its own." : cost}
            </small>
          </div>
        </div>
        <FirstStep
          {...{ org, owner, count, value, session, review, ready, scene, at, statement, scenario, failNext }}
          ask={() => seePrice(true)}
        />
        {terms && <Terms close={() => seePrice(false)} />}
      </section>
    );
  }
  function adjustScroll() {
    const el = target(".pick-scroll");
    if (!el) return;
    el.classList.toggle("more-above", el.scrollTop > 3);
    el.classList.toggle("more-below", el.scrollHeight - el.clientHeight - el.scrollTop > 3);
    window.glassAlign();
  }
  const fullClip = "inset(0px 0px 0px 0px round 26px)";
  function rowClip(rect, box) {
    const top = Math.max(0, Math.min(rect.top - box.top, box.height - 32));
    const bottom = Math.min(box.height - top - 25, Math.max(0, box.bottom - rect.bottom));
    return (
      "inset(" +
      top +
      "px " +
      Math.max(0, box.right - rect.right) +
      "px " +
      bottom +
      "px " +
      Math.max(0, rect.left - box.left) +
      "px round 17px)"
    );
  }
  const query = "(min-width: 925px) and (min-height: 570px)";
  // A tiny refraction travels from each enabled switch back to the same
  // presence. Confine the capture to switches which are actually on screen.
  function receive(rows) {
    const view = target(".pick-scroll").getBoundingClientRect();
    const point = target(".being").getBoundingClientRect();
    const cup = target(".choices");
    const origin = cup.getBoundingClientRect();
    const x = point.x + point.width * 0.5 - origin.x,
      y = point.y + point.height * 0.5 - origin.y;
    const wave = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    wave.classList.add("gather-light");
    wave.setAttribute("aria-hidden", "true");
    cup.append(wave);
    let i = 0;
    for (const row of rows) {
      const el = row.querySelector("button").getBoundingClientRect();
      const top = el.y + el.height * 0.5;
      if (top > view.bottom - 5 || top < view.y + 8 || y < 0) continue;
      const ax = el.right - 13 - origin.x,
        ay = top - origin.y,
        dx = ax - x,
        dy = ay - y;
      if (dy < 10) continue;
      const len = Math.hypot(dx, dy),
        bend = Math.min(61, len * 0.137);
      const path =
        "M" +
        ax +
        " " +
        ay +
        " C" +
        (ax - bend) +
        " " +
        (ay - dy * 0.31) +
        " " +
        (x + bend * 0.51) +
        " " +
        (y + dy * 0.19) +
        " " +
        x +
        " " +
        y;
      const pulse = document.createElementNS(wave.namespaceURI, "path");
      pulse.setAttribute("d", path);
      wave.append(pulse);
      const dist = pulse.getTotalLength(),
        tip = Math.min(62, dist * 0.26),
        run = dist + tip;
      for (let j = 0; j < 2; j++) {
        const beam = j !== 0 ? pulse.cloneNode() : pulse;
        if (j) wave.append(beam);
        beam.setAttribute("fill", "none");
        beam.setAttribute("stroke-linecap", "round");
        beam.setAttribute("stroke-width", j ? "1.4" : "5");
        beam.setAttribute("stroke", j ? "#fff" : "var(--coral)");
        beam.setAttribute("stroke-dasharray", tip + " " + run);
        const anim = beam.animate(
          [
            { strokeDashoffset: String(tip), opacity: 0 },
            { opacity: j ? 1 : 0.33, offset: 0.34 },
            { opacity: j ? 0.95 : 0.22, offset: 0.76 },
            { strokeDashoffset: String(-dist), opacity: 0 },
          ],
          { duration: 363 - i * 24, delay: 25 + i * 43, easing: "cubic-bezier(.33,.06,.29,.98)", fill: "both" },
        );
        anim.finished.catch(() => {});
      }
      i++;
    }
    window.takeLight(i);
  }
  function Trust({ shot }) {
    const inMovie = shot?.zone === "choice" || shot?.zone === "after";
    const [liveOpen, setOpen] = useState(false),
      [liveDone, finish] = useState(false);
    const open = shot ? inMovie : liveOpen,
      done = shot ? shot.zone === "after" : liveDone;
    const session = ref({ view: directPath }),
      [recap, jump] = useState(0);
    const [fast, direct] = useState(handoffStart),
      landed = ref(false);
    function repeatExchange() {
      if (task || identity.role === "negotiator" || session.current.view === "creating") return;
      if (session.current.sold) session.current = { client: session.current.client };
      session.current.view = "start";
      direct(false);
      jump((p) => p + 1);
      setPrefs(false);
    }
    const [wide, full] = useState(matchMedia(query).matches),
      [day, switchDay] = useState(document.documentElement.dataset.theme);
    const [realOrg, asBusiness] = useState(identity.org || startPath === "#progressor");
    const [scenario, pickMode] = useState("normal"),
      [error, unavailable] = useState(false),
      [prefs, setPrefs] = useState(false);
    const org = shot ? shot.org : realOrg;
    const [isReading, read] = useState(false),
      [active, choose] = useState("buyer");
    const [selections, select] = useState([api.mask, api.mask]),
      [saved, save] = useState(""),
      [sent, update] = useState({});
    const [jobName, doing] = useState(""),
      [version, mount] = useState(0);
    const task = shot ? (shot.scene === "saving" ? "save" : shot.scene === "saved" ? "finish" : "") : jobName;
    const reading = shot ? shot.scene === "reader" : isReading;
    const [confirmed, remember] = useState(live && handoffStart ? [api.mask, api.mask] : [null, null]);
    const [lastTest, report] = useState(null);
    const closing = ref(false),
      firstCue = ref(false),
      fromReceipt = ref(false);
    const trigger = ref(null),
      panel = ref(null),
      startRect = ref(null),
      reuse = ref(false),
      timer = ref(0),
      previous = ref(false),
      failNext = ref(false);
    const anim = ref(null);
    const rows = sets(org),
      orgName = firmFor(org),
      mini = reading && !wide;
    const value = shot ? shot.mask : selections[+org],
      count = rows.filter((_, i) => value & (1 << i)).length;
    const previousValue = confirmed[+org],
      editing = previousValue !== null,
      dirty = editing && previousValue !== value;
    const warning = imply(value, org);
    const current = rows.findIndex((v) => v[3].includes(active));
    effect(() => {
      if (!live || !open || done || editing || task) return;
      const t = setTimeout(() => api.draft(value), 400);
      return () => clearTimeout(t);
    }, [open, done, editing, task, value]);
    function setMask(n) {
      select((before) => before.map((m, i) => (i === +org ? n : m)));
      save("");
    }
    function replay() {
      if (task) return;
      clearTimeout(timer.current);
      session.current = {};
      direct(false);
      previous.current = false;
      fromReceipt.current = false;
      window.filmBrand(org);
      window.filmReview(org);
      read(false);
      setPrefs(false);
      setOpen(false);
      finish(false);
      choose("buyer");
      window.replayWelcome();
    }
    function retryTest() {
      if (task || sent[active] === "sent" || error) return;
      note("post", 0, target(".tryMail"));
      doing("test");
      const key = active,
        caption = rows[current][1] + (rows[current][3].length > 1 ? " · " + names[active][0] : "");
      report({ key, caption, state: "posting" });
      update((old) => ({ ...old, [key]: "posting" }));
      const testFinished = (reason) => {
        const fail = !!reason || (failNext.current && scenario === "send");
        if (fail) failNext.current = false;
        update((old) => ({ ...old, [key]: fail ? "failed" : "sent" }));
        doing("");
        report({ key, caption, reason, state: fail ? "failed" : "sent" });
        note(fail ? "issue" : "sent");
      };
      if (live)
        api
          .test(key)
          .then(testFinished, () => testFinished("The connection dropped. Check your inbox before retrying."));
      else timer.current = setTimeout(() => testFinished(null), scenario === "slow" ? 3100 : 880);
    }
    function confirm() {
      if (task) return;
      if (editing && !dirty) {
        direct(true);
        note("settle");
        finish(true);
        return;
      }
      direct(editing);
      doing("save");
      save("");
      note("save", 0, target(".commit-button"));
      const resolved = (ok) => {
        doing("");
        if (!ok || (failNext.current && scenario === "save")) {
          failNext.current = false;
          save("We couldn’t save your choices. They’re still here.");
          note("issue");
        } else {
          remember((old) => old.map((v, i) => (i === +org ? value : v)));
          read(false);
          note("ok");
          const selection = Array.from(document.querySelectorAll('.choice[data-on="true"] .switchframe'));
          const group = target(".set-grid");
          function enter() {
            doing("");
            finish(true);
          }
          if (reduced()) {
            enter();
            return;
          }
          if (editing) {
            doing("finish");
            timer.current = setTimeout(enter, 275);
            return;
          }
          doing("finish");
          selection.reverse().forEach((row, i) =>
            motion(
              row,
              [
                { transform: "scale(1)", filter: "none" },
                { transform: "scale(1.07)", filter: "brightness(1.33) saturate(.7)", offset: 0.41 },
                { transform: "scale(1)", filter: "none" },
              ],
              280,
              i * 47,
            ),
          );
          if (selection.length) receive(selection);
          const delay = 134 + selection.length * 43;
          motion(
            group,
            [
              { opacity: 1, transform: "scale(1)" },
              { opacity: 0, transform: "translateY(-9px) scale(.987)" },
            ],
            260,
            delay,
            "cubic-bezier(.48,.04,.6,1)",
          );
          timer.current = setTimeout(enter, delay + 257);
        }
      };
      if (live) api.confirm(value).then(resolved, () => resolved(false));
      else timer.current = setTimeout(() => resolved(true), scenario === "slow" ? 3200 : 745);
    }
    function apply(b, m) {
      if (identity.role === "negotiator" && org !== b) return;
      if (b !== org) {
        session.current = {};
        direct(false);
        firstCue.current = false;
        previous.current = false;
        fromReceipt.current = false;
        asBusiness(b);
        choose("buyer");
        finish(false);
        read(false);
        save("");
        mount((i) => i + 1);
      }
      if (m !== scenario || b !== org) {
        pickMode(m);
        update({});
        report(null);
        unavailable(m === "letter");
        failNext.current = true;
        save("");
        if (done && identity.role !== "negotiator" && ["save", "send", "letter"].includes(m)) finish(false);
      }
    }
    function show(k, element) {
      if (task === "finish") return;
      trigger.current = element;
      const rect = element.closest(".choice").getBoundingClientRect();
      startRect.current = rect;
      if (!wide) read(true);
      if (!rows[k][3].includes(active)) choose(rows[k][3][0]);
      else target(".paper-scroll")?.scrollTo({ top: 0, behavior: reduced() ? "instant" : "smooth" });
      if (!wide) element.blur();
      if (wide && k !== current) {
        const before = target(".choice[data-picked=true]"),
          after = element.closest(".choice");
        const wash = after.querySelector(".selection");
        if (wash && before) {
          const dy = before.getBoundingClientRect().top - after.getBoundingClientRect().top;
          const dist = Math.abs(dy);
          motion(
            wash,
            [
              {
                opacity: dist > 180 ? 0 : 0.75,
                transform: "translateY(" + Math.sign(dy) * Math.min(dist, 92) + "px) scale(.98,.8)",
              },
              {
                opacity: 0.84,
                transform: "translateY(" + Math.sign(dy) * 10 + "px) scale(.97,1.07)",
                offset: 0.55,
              },
              { opacity: 1, transform: "translateY(0)" },
            ],
            360,
          );
        }
      }
    }
    function closeReader() {
      if (anim.current || closing.current) return;
      closing.current = true;
      const to = trigger.current?.closest(".choice")?.getBoundingClientRect();
      const box = panel.current.getBoundingClientRect();
      const handBack = () => {
        anim.current = null;
        closing.current = false;
        target("#trust")?.removeAttribute("data-return");
        read(false);
      };
      if (!to || reduced()) return handBack();
      const finish = rowClip(to, box);
      target("#trust").setAttribute("data-return", "");
      window.glassReturn?.(target(".being"));
      motion(
        panel.current.querySelector(".reader"),
        [{ opacity: 1 }, { opacity: 0, transform: "translateY(5px)" }],
        158,
        0,
        "ease-in",
      );
      const item = motion(
        panel.current,
        [
          { clipPath: fullClip, opacity: 1 },
          { opacity: 0.96, offset: 0.64 },
          { clipPath: finish, opacity: 0 },
        ],
        385,
        0,
        "cubic-bezier(.55,.02,.21,1)",
      );
      if (!item) return handBack();
      anim.current = item;
      item.finished.then(handBack, handBack);
    }
    layoutEffect(() => {
      const hover = matchMedia(query),
        adapt = () => {
          full(hover.matches);
          if (hover.matches) read(false);
        };
      const update = () => switchDay(document.documentElement.dataset.theme);
      const m = new MutationObserver(update);
      m.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      hover.addEventListener("change", adapt);
      return () => {
        hover.removeEventListener("change", adapt);
        m.disconnect();
        clearTimeout(timer.current);
      };
    }, []);
    layoutEffect(() => {
      window.enrolPreview = (b) => {
        asBusiness(b);
        window.filmBrand(b);
        window.filmReview(b);
      };
      window.startTrust = (handoff, instant) => {
        startRect.current = handoff;
        reuse.current = instant;
        flushSync(() => {
          if (live && !api.manage) {
            api.leave({ kind: "hub" });
            return;
          }
          if (identity.role === "negotiator") {
            select([0, 0]);
            direct(true);
            finish(true);
            landed.current = true;
          }
          if (instant && !landed.current && (/^#(exchange|start)/.test(startPath) || handoffStart)) {
            landed.current = true;
            if (!live) remember([31, null]);
            finish(true);
          }
          setOpen(true);
          mount((i) => i + 1);
        });
      };
      window.trustControls = () => {
        if (!task) setPrefs(true);
      };
      const tools = target("#tools"),
        replayButton = target("#again");
      tools.disabled = !!task || mini;
      tools.hidden = !open || mini;
      if (open) {
        replayButton.hidden = mini || identity.role === "negotiator";
        replayButton.disabled = !!task;
        replayButton.title = done ? "Replay exchange" : "Replay introduction";
        replayButton.setAttribute("aria-label", replayButton.title);
        replayButton.onclick = done ? repeatExchange : replay;
      } else if (window.startOver) {
        replayButton.onclick = window.startOver;
        replayButton.title = "Replay introduction";
        replayButton.setAttribute("aria-label", replayButton.title);
      }
    });
    layoutEffect(() => {
      if (!open) return;
      const wrap = target("#trust"),
        restart = target(".brief"),
        deck = panel.current;
      const back = shot ? shot.scene !== "choices" && shot.scene !== "reader" : previous.current;
      if (shot) {
        startRect.current =
          shot.scene === "choices" ? true : mini ? target(".choice")?.getBoundingClientRect() : null;
        firstCue.current = shot.scene !== "choices";
        fromReceipt.current = false;
        if (shot.scene === "saved") {
          const selection = Array.from(document.querySelectorAll('.choice[data-on="true"] .switchframe'));
          selection.reverse().forEach((row, i) =>
            motion(
              row,
              [
                { transform: "scale(1)", filter: "none" },
                { transform: "scale(1.07)", filter: "brightness(1.33) saturate(.7)", offset: 0.41 },
                { transform: "scale(1)", filter: "none" },
              ],
              280,
              i * 47,
            ),
          );
          if (selection.length) receive(selection);
          motion(
            target(".set-grid"),
            [
              { opacity: 1, transform: "scale(1)" },
              { opacity: 0, transform: "translateY(-9px) scale(.987)" },
            ],
            260,
            134 + selection.length * 43,
            "cubic-bezier(.48,.04,.6,1)",
          );
        }
      }
      if (done) {
        fromReceipt.current = true;
        window.glassAlign();
      } else if (mini) {
        const src = startRect.current,
          b = deck.getBoundingClientRect();
        const clip = src ? rowClip(src, b) : "inset(30% 10px 25% 10px round 24px)";
        window.glassDock("review");
        motion(
          deck,
          [
            { clipPath: clip, opacity: 0.12 },
            { opacity: 1, offset: 0.31 },
            { clipPath: fullClip, opacity: 1 },
          ],
          475,
          0,
          "cubic-bezier(.28,.8,.19,1)",
        );
        motion(
          deck.querySelector(".reader"),
          [
            { opacity: 0, transform: "translateY(9px)" },
            { opacity: 1, transform: "none" },
          ],
          295,
          122,
        );
        target("#letterTitle").focus({ preventScroll: true });
      } else if (back) {
        window.glassDock("return");
        // Wait until React has removed inert, then return to the exact row.
        const origin = trigger.current;
        if (origin?.isConnected) {
          origin.focus({ preventScroll: true });
          motion(
            origin,
            [
              { backgroundColor: "var(--faint)", scale: 0.992 },
              { scale: 1.008, offset: 0.42 },
              { backgroundColor: "transparent", scale: 1 },
            ],
            395,
          );
        }
      } else {
        const skip = reuse.current,
          again = fromReceipt.current;
        const shared = !!startRect.current && !again;
        window.glassDock(again ? "edit" : "arrival");
        fromReceipt.current = false;
        if (!skip) {
          // The first rows arrive together through the surface carried over from the Hub.
          const pause = again ? 65 : shared ? 292 : 230;
          const first = target(".cluster");
          motion(
            restart.querySelector("h1"),
            [
              { opacity: 0, transform: "translateY(9px)" },
              { opacity: 1, transform: "translateY(0px)" },
            ],
            348,
            pause,
          );
          motion(restart.querySelector("p"), [{ opacity: 0 }, { opacity: 1 }], 298, shared ? 481 : pause + 79);
          motion(
            first,
            [
              { opacity: 0, visibility: "hidden" },
              { opacity: 1, visibility: "visible" },
            ],
            shared ? 221 : 275,
            shared ? 337 : pause + 30,
            "ease-out",
          );
          motion(
            first.querySelector(".groupTitle"),
            [{ opacity: 0 }, { opacity: 1 }],
            234,
            shared ? 304 : pause + 25,
          );
          motion(
            target(".cluster.second"),
            [
              { opacity: 0, visibility: "hidden", transform: "translateY(10px)" },
              { opacity: 1, visibility: "visible", transform: "none" },
            ],
            319,
            shared ? 502 : pause + 142,
          );
          motion(
            target(".commit"),
            [
              { opacity: 0, visibility: "hidden", transform: "translateY(7px)" },
              { opacity: 1, visibility: "visible", transform: "none" },
            ],
            313,
            shared ? 575 : pause + 210,
          );
          if (wide)
            motion(
              deck,
              [
                { opacity: 0, transform: "translateY(14px)" },
                { opacity: 1, transform: "none" },
              ],
              383,
              pause + 85,
            );
        }
        if (!firstCue.current && !wide) {
          firstCue.current = true;
          introduceEye(target(".choice"));
        }
        target("#trust-head").focus({ preventScroll: true });
        startRect.current = null;
        reuse.current = false;
      }
      previous.current = mini;
      const tracker = new ResizeObserver(() => adjustScroll());
      for (const node of wrap.querySelectorAll(".choices,.brief,.commit,.readtop,.done-panel,[data-here]"))
        tracker.observe(node);
      return () => {
        tracker.disconnect();
      };
    }, [open, done, mini, wide, version, shot]);
    effect(() => {
      if (!mini) return;
      function key(e) {
        if (e.key === "Escape" && !prefs) {
          e.preventDefault();
          closeReader();
        }
      }
      document.addEventListener("keydown", key);
      return () => document.removeEventListener("keydown", key);
    }, [mini, prefs]);
    const busy = !!task;
    const summary =
      count === 5
        ? "All five automations selected"
        : count === 0
          ? "You’ll handle these emails"
          : count === 1
            ? "One automation selected"
            : count + " automations selected";
    const manual = "You can follow up from your Hub.";
    const label =
      task === "finish"
        ? "Choices saved"
        : task === "save"
          ? "Saving choices…"
          : saved
            ? "Try again"
            : editing
              ? dirty
                ? "Save changes"
                : "Done"
              : "Confirm my choices";
    const helper = editing
      ? dirty
        ? "Changes apply when you save."
        : "These are your saved choices."
      : count
        ? "Off until confirmed."
        : manual;
    return (
      <div role="main" id="trust" data-state={mini ? "letter" : done ? "saved" : "choose"} hidden={!open}>
        {open &&
          (done ? (
            <Exchange
              key={shot?.id || recap}
              {...{ org, count, value, session, fast, recap, scenario, failNext }}
              session={shot ? shot.session : session}
              owner={orgName}
              review={() => finish(false)}
            />
          ) : (
            <div className="set-grid" key={shot?.id || version}>
              <section className="choices" aria-labelledby="trust-head" inert={mini}>
                <div className="pick-scroll" onScroll={adjustScroll}>
                  <div className="brief">
                    <div className="being" {...(!mini ? { "data-here": "setup" } : {})} />
                    <h1 id="trust-head" tabIndex={-1}>
                      What can we take
                      <br />
                      off your hands?
                    </h1>
                    <p>
                      For everyone at <span>{orgName}.</span> Edit in Settings.
                    </p>
                  </div>
                  {[
                    [0, 3],
                    [3, 5],
                  ].map(([a, b]) => (
                    <div className={"cluster " + (a ? "second" : "")} key={a}>
                      <div className="groupTitle c-between">
                        <h2>{a ? "Keep people informed" : "Keep sales moving"}</h2>
                        {!a && (
                          <button
                            className="clear-all"
                            disabled={busy}
                            onClick={() => {
                              setMask(value ? 0 : 31);
                              note(value ? "none" : "all", 0, target(".clear-all"));
                            }}
                          >
                            {value ? "Switch all off" : "Select all"}
                          </button>
                        )}
                      </div>
                      <div className="pool">
                        {rows.map(
                          ([Icon, name, description, keys], i) =>
                            i >= a &&
                            i < b && (
                              <div
                                className="choice"
                                key={name}
                                data-picked={wide && current === i}
                                data-on={!!(value & (1 << i))}
                              >
                                <span aria-hidden="true" className="selection fgsh-active-pill" />
                                <button
                                  className="read"
                                  aria-label={"Preview " + name.toLowerCase()}
                                  aria-describedby={"purpose" + i}
                                  aria-controls="reading"
                                  aria-expanded={current === i && (wide || mini)}
                                  onClick={(e) => show(i, e.currentTarget)}
                                  disabled={task === "save" || task === "finish"}
                                >
                                  <Icon size={21} className="typeIcon" />
                                  <span>
                                    <strong>{name}</strong>
                                    <small
                                      id={"purpose" + i}
                                      aria-live={i === 0 ? "polite" : undefined}
                                      aria-atomic="true"
                                    >
                                      <span
                                        className={i === 0 && warning ? "knock-on" : ""}
                                        key={i === 0 ? warning : 0}
                                      >
                                        {i === 0 && warning ? warning : description}
                                      </span>
                                    </small>
                                  </span>
                                  <PreviewEye />
                                  {i === 0 && (
                                    <span className="glint" aria-hidden="true">
                                      <i />
                                    </span>
                                  )}
                                </button>
                                <div className="switchframe">
                                  <Switch
                                    checked={!!(value & (1 << i))}
                                    ariaLabel={name}
                                    label=""
                                    disabled={busy}
                                    onChange={(next) => {
                                      setMask(next ? value | (1 << i) : value & ~(1 << i));
                                      note(
                                        next ? "add" : "remove",
                                        i,
                                        document.querySelectorAll(".switchframe")[i],
                                      );
                                    }}
                                    theme={day}
                                    size="sm"
                                    color={day === "light" ? "#f76846" : "#ff815d"}
                                  />
                                </div>
                              </div>
                            ),
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="commit">
                  {!editing && (
                    <button
                      className="later"
                      disabled={busy}
                      onClick={() => (api.leave({ kind: "later" }, value))}
                    >
                      Finish later
                    </button>
                  )}
                  {saved ? (
                    <div role="alert" className="problem">
                      <WarningCircle size={17} />
                      {saved}
                    </div>
                  ) : (
                    <div className="promise" key={helper}>
                      <ShieldCheck size={17} />
                      {!editing && (
                        <strong>
                          <BlurCount value={count} /> of 5 selected ·{" "}
                        </strong>
                      )}
                      {helper}
                      {dirty && (
                        <button
                          className="undo"
                          disabled={busy}
                          onClick={() => {
                            setMask(previousValue);
                            requestAnimationFrame(() => target(".commit-button")?.focus({ preventScroll: true }));
                          }}
                        >
                          Undo
                        </button>
                      )}
                    </div>
                  )}
                  <Button
                    size="lg"
                    variant="primary"
                    className="commit-button"
                    disabled={busy}
                    aria-busy={task === "save"}
                    aria-label={label}
                    onClick={confirm}
                  >
                    <span
                      key={
                        task === "save" ? "saving" : saved ? "retry" : editing ? label : count ? "enabled" : "off"
                      }
                    >
                      {task === "save" ? (
                        <>
                          <ArrowsClockwise className="spin" size={18} />
                          {label}
                        </>
                      ) : (
                        label
                      )}
                    </span>
                  </Button>
                  <span className="sr" role="status">
                    {task === "save" ? "Saving your choices" : summary}
                  </span>
                </div>
              </section>
              {(wide || mini) && (
                <section className="glass-reader" id="reading" ref={panel} aria-label="Email preview">
                  <Reader
                    org={org}
                    people={orgName}
                    row={rows[current]}
                    active={active}
                    mini={mini}
                    mode={scenario}
                    close={closeReader}
                    change={choose}
                    lastTest={lastTest}
                    sending={sent[active] || "idle"}
                    transmit={retryTest}
                    busy={busy}
                    refresh={() => unavailable(false)}
                    loadError={error}
                  />
                </section>
              )}
            </div>
          ))}
        {!live && prefs && (
          <Controls
            {...{ repeatExchange }}
            current={done}
            org={org}
            scenario={scenario}
            apply={apply}
            close={() => setPrefs(false)}
            restart={() => {
              select([31, 31]);
              firstCue.current = false;
              remember([null, null]);
              report(null);
              update({});
              pickMode("normal");
              unavailable(false);
              save("");
              replay();
            }}
          />
        )}
      </div>
    );
  }
  function Cast() {
    const [shot, selectShot] = useState(null);
    if (desk)
      desk.mount = (plan) => {
        const { org, scene, step, id } = plan;
        identity.org = org;
        identity.company = org ? "Orchard Progression" : "Rose & Vale";
        identity.role = org ? "owner" : "director";
        const sold = scene === "hub" && plan.path !== "empty";
        const late = sold || ["review", "creating", "draft"].includes(scene);
        const draft = late
          ? {
              ...previewDoc,
              source: plan.path === "post" ? "post" : "memo",
              sample: true,
              method: "mortgage",
              photo: 0,
              documentName: "14 Rose Lane.pdf",
            }
          : undefined;
        const client =
          org && id !== "exchange" && id !== "invite" && id !== "client"
            ? {
                ready: true,
                name: "Rose & Vale",
                contact: "Jamie Clarke",
                email: "jamie@example.com",
                fee: "325",
                kind: "new",
              }
            : undefined;
        plan.session = {
          current: {
            view: scene,
            pc: scene === "post" ? "HA5 3QP" : "",
            looked: id === "results",
            sold,
            draft,
            client,
            justAdded: sold,
            checked: {},
            snooze: {},
            events: [],
            tasks: [],
            invited: {},
            created: Date.now(),
            ...plan.project,
          },
        };
        flushSync(() => {
          selectShot(plan);
          window.filmBrand(org);
          window.filmReview(org);
        });
      };
    const [show, sign] = useState(!live && (startPath === "#" || startPath === "#register"));
    return (
      <>
        {shot?.step && <Registration key={shot.step} shot={shot} exit={() => {}} />}
        {!desk && show && (
          <Registration
            exit={() => {
              sign(false);
              requestAnimationFrame(() => {
                target("#go").focus({ preventScroll: true });
              });
            }}
          />
        )}
        <header data-production={live}>
          <div id="ack" aria-hidden="true">
            <Proof size={18} />
            Chase sent
          </div>
          <div id="wordmark">
            <img src="/welcome/tsp-mark.svg" alt="" />
            TSP
          </div>
          <button id="skip" hidden>
            Skip
          </button>
          <button
            className="hw-action-circle tool"
            id="again"
            hidden
            aria-label="Replay introduction"
            title="Replay introduction"
          >
            <ArrowCounterClockwise size={20} />
          </button>
          <button
            className="hw-action-circle tool"
            id="tools"
            hidden
            aria-label="Preview options"
            title="Preview options"
          >
            <SlidersHorizontal size={21} />
          </button>
          <button className="hw-action-circle" id="theme" aria-label="Switch theme">
            <Moon />
            <Sun />
          </button>
        </header>
        <main id="stage">
          <div id="world">
            <div id="floor" aria-hidden="true" />
            <div id="ambient" aria-hidden="true" />
            <div id="spill" aria-hidden="true" />
            <div id="orb" aria-hidden="true">
              <canvas></canvas>
              <img id="backup" alt="" hidden />
            </div>
            <div id="glow" aria-hidden="true" />
            <div id="relay" aria-hidden="true">
              <Proof size={24} />
            </div>
            <svg id="comet" viewBox="-176 0 352 810" aria-hidden="true">
              <defs>
                <linearGradient id="threadGlass" gradientUnits="userSpaceOnUse">
                  <stop stopColor="var(--trailing)" stopOpacity="0" />
                  <stop offset=".37" stopColor="var(--trailing)" stopOpacity=".4" />
                  <stop offset=".72" stopColor="var(--leading)" stopOpacity=".8" />
                  <stop offset=".91" stopColor="var(--leading)" />
                  <stop offset="1" stopColor="var(--tip)" />
                </linearGradient>
              </defs>
              <g strokeLinejoin="round" strokeLinecap="round">
                <path className="wash" />
                <path className="folded" />
                <path className="line-light" />
                <path className="line-edge" />
              </g>
            </svg>
            <div id="frames" aria-hidden="true">
              <div id="list-label">
                <Tray weight="regular" />
                Reminders <Count initial={3} name="files" />
              </div>
              <File i={0} />
              <File i={1} />
              <File i={2} />
              <Letter />
              <Portal />
              <div id="sent">
                <Proof size={22} />
                Sent to Alex
              </div>
            </div>
            <Headlines />
            <Hub />
            <section id="welcome">
              <h1>
                {api.replay
                  ? "How we work together"
                  : identity.first && identity.first !== "there"
                    ? "Welcome, " + identity.first
                    : "Let’s get to work"}
                <span>.</span>
              </h1>
              <p>{api.greeting || "While you’re progressing one sale, we’ll keep the others moving."}</p>
              <Button size="lg" variant="primary" id="go">
                See how we work together
              </Button>
              <button className="skip-intro" hidden={!!desk} id="skip-intro">
                {api.replay ? "Close" : "Skip introduction"}
              </button>
            </section>
            <section id="close">
              <h2>
                We’ll keep things moving<span>.</span>
              </h2>
              <p>{api.outro || "You stay in control."}</p>
            </section>
            <div id="handover-action">
              <Button id="choose" size="lg">
                {api.replay
                  ? "Return to Help"
                  : !api.manage || identity.role === "negotiator"
                    ? "Go to my workspace"
                    : "Choose what we handle"}
              </Button>
            </div>
            <div id="next-wrap">
              <Button id="next" size="lg">
                Next
              </Button>
            </div>
          </div>
        </main>
        <Trust shot={shot} />
        <Review />
        <p id="narration" className="sr" role="status" aria-live="polite"></p>
      </>
    );
  }
  window.setCount = {};
  const {
    Registration,
    ClientSetup,
    CheckFile,
    SalesHome,
    ReaderView,
    DraftSale,
    Filing,
    Controls,
    previewDoc,
    emptySale = {},
    FileFace,
  } = api.fixtures?.({
    window,
    api,
    document,
    desk,
    identity,
    matchMedia,
    requestAnimationFrame,
    cancelAnimationFrame,
    getComputedStyle,
    setTimeout,
    clearTimeout,
    location,
    firmFor,
    restartJourney,
    target,
    arrive,
    motion,
    homes,
    jobs,
    Tick,
    Picture,
    Proof,
    Agency,
    samplePortrait,
    plain,
    demoPlaces,
    Round,
    Fee,
    note,
    reduced,
    afterSave,
    easeCurve,
    offer,
    cost,
    adjustScroll,
    sets,
    PreviewEye,
  }) || {};
  return Cast;
}
