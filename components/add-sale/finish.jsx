import { mailFor } from "./business";
import React, { useRef, useEffect, useState, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/arc/button/button";
import {
  WarningCircle,
  LinkSimple,
  FileText,
  HandCoins,
  Clock,
  Paperclip,
  Buildings,
  Plus,
  CaretDown,
  CaretLeft,
  CaretRight,
  Trash,
  PencilSimple,
  FloppyDisk,
  Briefcase,
  Users,
  FolderSimple,
} from "@phosphor-icons/react";
import { useFile, ico, Row, Toggle, Tick, Modal, Portrait, Fold, SceneImage } from "./preview";
import { HomeImage } from "./chain";
import { peopleOf, proOf, sideName } from "./file-model";
import { statement, gbp, responsibility, ordered } from "./business";
import { Outbox, groupNames } from "./letters";
import { held, autoOn } from "./post";
import { Launch } from "./launch";
const title = (d) => d.street || d.pc || "New sale";
const locationOf = (d) => [d.town, d.pc].filter(Boolean).join(", ");
const sub = (r) =>
  [r.entry === "client" ? r.agency?.agency : "", r.check || "Ready for review"].filter(Boolean).join(" · ");
const ago = (t) => {
  const m = Math.max(0, Math.floor((Date.now() - t) / 6e4));
  return m < 1
    ? "Just now"
    : m < 60
      ? m + " min ago"
      : m < 1440
        ? Math.floor(m / 60) + " hr ago"
        : new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};
const focus = (s) => document.querySelector(s)?.focus({ preventScroll: true });
export function Library({ book: b }) {
  const demo = b.config.canonical && b.config.specimen?.library;
  const [s, S] = useState(demo ? "drafts" : ""),
    [ask, A] = useState(null),
    [err, E] = useState("");
  const drafts = b.drafts,
    live = b.rows.filter((r) => r.live);
  const prompted=useRef(false);
  useEffect(()=>{if(demo==="remove"&&!prompted.current&&drafts.length){prompted.current=true;A(drafts[0]);}},[demo,drafts]);
  const see = (v) => {
    S(v);
    E("");
    A(null);
  };
  if (!b.rows.length && !b.fault) return null;
  const card = (r, single = false) => (
    <div className="p4-resume" key={r.id}>
      <button
        className="p4-row"
        onClick={() => {
          see("");
          b.resume(r);
        }}
      >
        <HomeImage n={r.d} />
        <span>
          <b>{title(r.d)}</b>
          <small>
            {single ? ago(r.at) + " · " : ""}
            {r.live ? (r.chainFailed ? "Check chain" : "Sale added") : sub(r)}
          </small>
          {!single && (
            <small>
              {locationOf(r.d)} · {ago(r.at)}
            </small>
          )}
        </span>
        {ico(CaretRight, 18)}
      </button>
      {!single && !r.live && (
        <button className="agent-icon-btn agent-icon-btn-md fgsh-tbx-refresh sale-icon" aria-label={"Remove draft for " + title(r.d)} onClick={() => A(r)}>
          {ico(Trash, 17)}
        </button>
      )}
    </div>
  );
  return (
    <div className="p4-library">
      {b.fault && (
        <button className="plain" onClick={b.refresh}>
          Can’t open saved sales · Retry
        </button>
      )}
      {!!drafts.length && (
        <>
          <div className="p4-label">
            <b>Continue where you left off</b>
            <button onClick={() => see("drafts")}>Drafts · {drafts.length}</button>
          </div>
          {card(drafts[0], true)}
        </>
      )}
      {s && (
        <Modal
          title={ask ? "Remove this draft?" : s === "drafts" ? "Your drafts" : "Saved sales"}
          sub={
            ask
              ? title(ask.d) + " and its documents will be removed."
              : "Private drafts · " + (b.rows[0]?.entry === "client" ? "Progression business" : "Estate agency")
          }
          close={() => (ask ? A(null) : see(""))}
        >
          {ask ? (
            <div className="p4-pair">
              <Button variant="ghost" onClick={() => A(null)}>
                Keep draft
              </Button>
              <Button
                variant="danger"
                onClick={async () => {
                  if (await b.drop(ask)) see(drafts.length > 1 ? "drafts" : "");
                  else E("Couldn’t remove this draft. Try again.");
                }}
              >
                Remove draft
              </Button>
            </div>
          ) : (
            (s === "drafts" ? drafts : live).map((r) => card(r))
          )}
          {err && <p role="alert">{err}</p>}
        </Modal>
      )}
    </div>
  );
}
export function Leave({ book: b, close, exit }) {
  const [ask, A] = useState(false),
    [work, W] = useState(false),
    [error, E] = useState("");
  const save = async () => {
    W(true);
    await b.saveExit(exit, b.status === "failed");
    W(false);
  };
  return (
    <Modal
      title={ask ? "Remove this draft?" : "Finish later?"}
      close={work ? () => {} : close}
      sub={
        ask
          ? "The details, chain and documents for this draft will be removed."
          : "Your draft will be saved to your account. Nobody will be contacted."
      }
    >
      {ask ? (
        <div className="p4-pair">
          <Button variant="ghost" onClick={() => A(false)}>
            Keep draft
          </Button>
          <Button
            variant="danger"
            onClick={async () => {
              if (await b.drop({ id: b.id })) exit();
              else E("Unable to remove this draft.");
            }}
          >
            Remove draft
          </Button>
        </div>
      ) : (
        <>
          {b.status === "failed" && (
            <p className="p4-danger" role="alert">
              Your latest changes haven’t saved. Try again before leaving.
            </p>
          )}
          <div className="rows">
            <Row label="Keep editing" Icon={PencilSimple} onClick={close} />
            <Row label="Remove draft" Icon={Trash} onClick={() => A(true)} />
          </div>
          <Button size="lg" disabled={work} onClick={save}>
            {b.status === "failed" ? "Retry and close" : "Save and close"}
          </Button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </Modal>
  );
}
function CostSummary({ c, edit }) {
  const fees = statement(c);
  const label = fees.issue ? "Check fee" : fees.client ? "Client fee" : c.out ? "Progression fee" : "On exchange";
  return (
    <button className="p41-costline" onClick={() => edit("fees")}>
      <span>
        {ico(HandCoins, 17)}
        {c.allowance && !c.out && !fees.client ? "First exchange free" : label}
      </span>
      <b>
        {fees.issue ||
          (c.allowance && !c.out && !fees.client
            ? "Then " + gbp(statement({ ...c, allowance: false }).charge)
            : gbp(fees.charge))}
        {ico(CaretRight, 14)}
      </b>
    </button>
  );
}
function Overview({ c, edit }) {
  const { d, entry, agency, fund, out, allowance } = c,
    who = responsibility(c),
    fees = statement(c),
    a = groupNames(d, "buyer"),
    b = groupNames(d, "seller");
  const prop = !!d.links?.length,
    billed = who.client ? "Client fee" : out ? "Progression fee" : "Exchange fee";
  const sections = c.book.m.sections ?? (c.book.m.sections = {});
  const [extra, E] = useState(!!sections.people);
  const row = (k, Icon, label, content, art = null) => (
    <button type="button" className="p4-row" data-edit={k} onClick={() => edit(k)}>
      {art || ico(Icon, 19)}
      <span>
        <b>{label}</b>
        <small>{content}</small>
      </span>
      {ico(CaretRight, 16)}
    </button>
  );
  const sides = ["buyer", "seller"];
  return (
    <div className="p4-summary">
      <div className="p4-panel">
        <button type="button" className="p4-main-property" data-edit="property" onClick={() => edit("property")}>
          <div className="p4-cover" data-from>
            <SceneImage d={d} live={d} />
          </div>
          <span>
            <strong>{title(d)}</strong>
            <small>{locationOf(d)}</small>
            <b>{fees.price ? gbp(fees.price) : "Price to follow"}</b>
          </span>
          {ico(PencilSimple, 18)}
        </button>
        <div className="p4-attributes">
          <button data-edit="tenure" onClick={() => edit("tenure")}>
            {d.share ? "Share of freehold" : d.tenure || "Add tenure"}
          </button>
          <button data-edit="fund" onClick={() => edit("fund")}>
            {fund || "Choose funding"}
          </button>
        </div>
        {row(
          "team",
          Briefcase,
          who.client ? agency.agency : out ? (held(c) ? "Hold for " : "Hand over to ") + who.name : "Progression",
          who.client
            ? "Progressed by " + who.display
            : out
              ? held(c)
                ? "On hold until the progressor is ready"
                : autoOn(c)
                  ? "Progressor manages introductions"
                  : "Introductions off"
              : who.internal
                ? "Agreed by " + (d.owner || who.me) + " · " + who.display
                : who.display,
        )}
        {row(
          "chain",
          LinkSimple,
          prop
            ? d.links.length + 1 + " properties in the chain"
            : d.ends?.up && d.ends?.down
              ? "Chain free"
              : "Property chain",
          prop
            ? [
                ["up", "above"],
                ["down", "below"],
              ]
                .map(([s, w]) => d.links.filter((n) => n.side === s).length + " " + w)
                .join(" · ")
            : d.ends?.up && d.ends?.down
              ? "Both ends confirmed"
              : "No links added",
          prop ? (
            <span className="mini-stack">
              {ordered(d)
                .slice(0, 3)
                .map((n, i) => (
                  <HomeImage n={n} key={i} />
                ))}
            </span>
          ) : null,
        )}
        <button
          type="button"
          className="p4-row"
          data-edit="people"
          aria-expanded={extra}
          onClick={() => {
            sections.people = !extra;
            E(!extra);
          }}
        >
          {ico(Users, 19)}
          <span>
            <b>People and documents</b>
            <small>{[a, b].filter(Boolean).join(" · ") || "Add details later"}</small>
          </span>
          {ico(CaretDown, 17)}
        </button>
        <Fold open={extra}>
          <div className="p4-details">
            {sides.map((side) => (
              <React.Fragment key={side}>
                {(peopleOf(d, side).length ? peopleOf(d, side) : [side]).map((k) =>
                  row(
                    k,
                    Users,
                    d[k] || "Add " + side,
                    [sideName(side), d[k + "Email"] || d[k + "Phone"]].filter(Boolean).join(" · "),
                    <Portrait d={d} k={k} size={32} />,
                  ),
                )}
                {row(
                  side + "Law",
                  Buildings,
                  proOf(d, side)?.name || "Add " + side + "’s solicitor",
                  [sideName(side) + "’s solicitor", proOf(d, side)?.handler].filter(Boolean).join(" · "),
                )}
                {proOf(d, side, true) &&
                  (side === "buyer" ? fund === "Mortgage" : d.onward) &&
                  row(side + "Broker", Briefcase, proOf(d, side, true).name, proOf(d, side, true).handler)}
              </React.Fragment>
            ))}
            {row(
              "extra",
              Paperclip,
              "Notes and documents",
              [d.file, d.papers?.length ? d.papers.length + " attachments" : "", d.note ? "Internal note" : ""]
                .filter(Boolean)
                .join(" · ") || "Add details",
            )}
          </div>
        </Fold>
      </div>
      {!who.client && (fees.gross != null || fees.refs.length > 0) && (
        <button type="button" className="p4-panel p41-income" data-edit="fees" onClick={() => edit("fees")}>
          <span>
            {ico(HandCoins, 20)}
            <b>Commission and referrals</b>
            {ico(CaretRight, 16)}
          </span>
          {fees.gross != null && (
            <small>
              Commission incl. VAT <b>{gbp(fees.gross)}</b>
            </small>
          )}
          {fees.refs.map(([key, name]) => (
            <small key={key}>
              {name}
              <b>{d[key]?.fee ? gbp(Math.round(Number(d[key].fee) * 100)) : "Check fee"}</b>
            </small>
          ))}
        </button>
      )}
    </div>
  );
}
function FeeDetail({ c, edit, close }) {
  const f = statement(c),
    who = responsibility(c);
  return (
    <Modal title={f.client ? "Client fee" : c.out ? "Progression fee" : "Exchange fee"} close={close}>
      <div className="p41-total">
        <strong>{f.issue || gbp(f.charge)}</strong>
        <span>{f.client ? c.agency.agency : c.out ? who.name : "Due on exchange"}</span>
      </div>
      <p className="p4-note">
        {f.client
          ? "The agreed rate for this client applies."
          : c.out
            ? "This is the rate agreed with " + who.name + "."
            : c.allowance
              ? "Whichever eligible sale exchanges first is free. If another sale exchanges before this one, the fee for this sale is " +
                gbp(statement({ ...c, allowance: false }).charge) +
                "."
              : "Adding this sale costs nothing today. The fee is due when contracts exchange."}
      </p>
      <div className="p4-pair">
        <Button variant="ghost" onClick={() => edit("fees")}>
          View fees
        </Button>
        <Button onClick={close}>Done</Button>
      </div>
    </Modal>
  );
}
function Bottom({ c, back, showReview, returning }) {
  const { book: b, problems, opened, jump, working } = c;
  const state = b.status,
    broken = state === "failed",
    issue = problems[0];
  if (!working) return null;
  const label = issue
    ? problems.length > 1
      ? "Check " + problems.length + " details"
      : "Check detail"
    : returning
      ? "Back to review"
      : "Review sale";
  return (
    <div className="p4-float" data-hidden={!!opened || void 0}>
      <div className="p4-dock" data-warn={broken || void 0}>
        <button
          className="p4-draft-status"
          aria-label={broken ? "Retry draft save" : "Save and close draft"}
          onClick={
            broken
              ? () => {
                  b.flush(true);
                }
              : back
          }
        >
          {broken ? ico(WarningCircle) : state === "saved" ? <Tick size={19} /> : ico(Clock, 18)}
          <span aria-live="polite">
            {broken
              ? "Retry save"
              : state === "saved"
                ? "Draft saved"
                : state === "existing"
                  ? "Already added"
                  : "Saving…"}
          </span>
        </button>
        <Button type="button" onClick={showReview} size="lg">
          {label}
        </Button>
      </div>
    </div>
  );
}
export function Finish() {
  const base = useFile(),
    { book: b, d, working, entry, fund, out, jump, modal, scene, reduced } = base;
  const r = b.loading;
  const controls = mailFor(base);
  const [mail, setMail] = useState(() => ({ ...controls, copies: r?.mail?.copies || {} }));
  useLayoutEffect(() => {
    setMail((prev) => ({ ...controls, copies: prev.copies }));
  }, [controls]);
  const refreshDesign = () => setMail((prev) => ({ ...prev, design: controls.design }));
  const saved = useRef(null);
  const [stage, stageSet] = useState(r?.review ? "review" : "form");
  const [notice, N] = useState(""),
    dismiss = useRef(null),
    origin = useRef(null);
  const tell = (msg) => {
    clearTimeout(dismiss.current);
    N(msg);
    dismiss.current = setTimeout(() => N(""), 2500);
  };
  useEffect(() => () => clearTimeout(dismiss.current), []);
  const storeMail = async (next, patch, msg) => {
    await b.writeMail({ ...c, mail: next, d: { ...d, ...patch } });
    setMail(next);
    if (Object.keys(patch).length) base.patch(patch);
    tell(msg);
  };
  const c = { ...base, mail, setMail, storeMail, tell, refreshDesign };
  const example=base.config.canonical && r?.example;
  useEffect(() => {
    if (example?.notification) tell(example.notification);
  }, [example?.notification]);
  const transferOpened=useRef(false);
  useEffect(()=>{if(example?.transfer && !transferOpened.current){transferOpened.current=true;base.config.relist({duplicateId:"related",fileTenure:"freehold",inChain:true},c);}},[]);
  const [sheet, pop] = useState(example?.outcome ? "followup" : example?.sheet || ""),
    [existing, other] = useState(example?.existing || null),
    [record, receipt] = useState(example?.outcome || (r?.live ? r : null));
  const [checking, setChecking] = useState(false);
  const [run, launch] = useState(null),
    [toReview, returning] = useState(false);
  const [peek, look] = useState(false),
    [mailMode, detail] = useState(""),
    [replaying, playing] = useState(false);
  const inReview = stage === "review",
    editing = stage === "form",
    live = stage === "live";
  const reviewScroll = useRef(null),
    last = useRef(r?.reviewY || 0),
    press = useRef(null),
    busy = useRef(false);
  const drawer = useRef(null);
  const issuesNow = base.problems,
    blocked = issuesNow.length > 0;
  const ignore = !editing || !!sheet || !!modal || !!base.studio || !!run;
  const [hide, conceal] = useState(false);
  useLayoutEffect(() => {
    b.screen(!editing);
    if (inReview) {
      const el = reviewScroll.current;
      el.scrollTop = last.current;
      focus(".p4-bar h1");
      const saved2 = origin.current;
      if (saved2) {
        origin.current = null;
        const elKey = saved2.k === "price" ? "property" : saved2.k;
        const target = el.querySelector('[data-edit="' + elKey + '"]') || el.querySelector('[data-edit="people"]');
        if (target) {
          const inView = target.getBoundingClientRect();
          if (inView.top < 72 || inView.bottom > innerHeight - 144) target.scrollIntoView({ block: "center" });
          if (target.tagName === "BUTTON") target.focus({ preventScroll: true });
          if (saved2.d !== d || saved2.fund !== fund || saved2.agency !== base.agency || saved2.out !== out) {
            target.dataset.fixed = "yes";
            tell("Review updated");
          }
        }
      }
    }
    return () => {
      if (!editing) b.screen(false);
    };
  }, [stage]);
  useLayoutEffect(() => {
    if (!r || !editing) return;
    const t = setTimeout(() => {
      if (example?.focus) {
        document.getElementById(example.focus)?.scrollIntoView({block:"center",behavior:"instant"});
      } else if (r.viewport && Math.abs(r.viewport - innerWidth) > 200) {
        const n = document.getElementById(r.d._edit ? "slot-" + r.d._edit : r.panel || "working");
        if (n && r.scroll) n.scrollIntoView({ block: "center" });
      } else document.getElementById("scroller").scrollTop = r.scroll || 0;
    }, 80);
    return () => clearTimeout(t);
  }, []);
  useLayoutEffect(() => {
    if (live || run || b.m.done) return;
    b.m.review = inReview;
    b.queue(c);
  }, [d, fund, base.agency, base.profile, base.allowance, out, base.panel, base.tucked, base.studio, mail, stage]);
  useEffect(() => {
    if (!editing) return;
    const check = () =>
      conceal(!!document.activeElement?.closest("input,textarea,[contenteditable]") && innerWidth < 880);
    document.addEventListener("focusin", check);
    document.addEventListener("focusout", check);
    return () => {
      document.removeEventListener("focusin", check);
      document.removeEventListener("focusout", check);
    };
  }, [editing]);
  useEffect(() => {
    const fn = (e) => {
      if (e.key !== "Escape" || (ignore && (!inReview || sheet || run)) || document.querySelector("dialog[open]"))
        return;
      if (inReview) {
        e.stopImmediatePropagation();
        e.preventDefault();
        back();
      }
    };
    document.addEventListener("keydown", fn, true);
    return () => document.removeEventListener("keydown", fn, true);
  });
  function goReview() {
    if (!toReview) last.current = 0;
    conceal(false);
    stageSet("review");
  }
  function back() {
    last.current = reviewScroll.current?.scrollTop || 0;
    stageSet("form");
    returning(true);
    requestAnimationFrame(() => focus(".p4-dock button:last-child"));
  }
  function fix(k) {
    origin.current = { k, d, fund, agency: base.agency, out };
    pop("");
    back();
    if (k === "chain" || k === "property" || k === "tenure" || k === "price") {
      jump(k);
      return;
    }
    requestAnimationFrame(() => jump(k));
  }
  function close() {
    if (sheet !== "lost") pop("");
  }
  const [feedback, say] = useState("");
  useEffect(() => {
    if (!example?.create) return;
    const timer = setTimeout(() => begin(), 450);
    return () => clearTimeout(timer);
  }, []);
  function begin(duplicateId) {
    if (busy.current) return;
    if (base.config.gate?.()) return;
    busy.current = true;
    say("");
    pop("");
    launch({
      key: performance.now(),
      photo: document.querySelector("[data-from]")?.getBoundingClientRect(),
      button: press.current?.getBoundingClientRect(),
      offset: last.current,
      result: b.submit(c, duplicateId),
    });
  }
  function arrived(response) {
    if (response.record) {
      saved.current = response.record;
      receipt(response.record);
      base.config.prefetch?.(response.record);
      return;
    }
    busy.current = false;
    launch(null);
    if (response.uncertain) { pop("uncertain"); return; }
    if (response.reviewRequired) {
      base.config.refreshReview(response.settings);
      pop("changed");
      return;
    }
    if (response.duplicate === "address") {
      other(response);
      pop("duplicate");
      return;
    }
    if (response.needsAgencyCard) {
      pop("billing");
      return;
    }
    say(response.error || "Your sale couldn’t be saved. Please try again.");
    requestAnimationFrame(() =>
      document.querySelector(".p4-note[role=status]")?.scrollIntoView({ block: "center" }),
    );
  }
  async function landed() {
    const result = saved.current;
    if (
      result?.incomplete ||
      result?.introductionFailed ||
      result?.failed?.length ||
      result?.chainFailed ||
      result?.chainInvitesFailed?.length ||
      result?.held
    ) {
      launch(null);
      pop("followup");
      return;
    }
    await leaveCreated();
  }
  async function leaveCreated() {
    try {
      await base.config.complete(saved.current, d);
    } catch {
      launch(null);
      pop("followup");
    }
  }
  const proceed = () => begin();
  const primary = blocked
    ? "Check " + (issuesNow.length === 1 ? "detail" : issuesNow.length + " details")
    : held(c)
      ? "Save on hold"
      : out
        ? "Add and hand over"
        : entry === "welcome"
          ? "Add my first sale"
          : "Add sale";
  const leave = () => pop("leave");
  const host = document.getElementById("tsp");
  if (!host) return null;
  return createPortal(
    <>
      {editing && !hide && <Bottom c={c} back={leave} showReview={goReview} returning={toReview} />}
      {(inReview || replaying) && (
        <section
          className="p4-surface"
          data-rehearsal={replaying || void 0}
          ref={drawer}
          inert={!!run}
          aria-label="Final review"
        >
          <header className="p4-bar" data-notice={!!notice || void 0}>
            {notice && (
              <div key={notice} role="status" className="p4-island">
                <Tick size={19} />
                {notice}
              </div>
            )}
            <button className="agent-icon-btn agent-icon-btn-md fgsh-tbx-refresh sale-icon" aria-label="Back to editing" onClick={back}>
              {ico(CaretLeft, 20)}
            </button>
            <h1 tabIndex={-1}>
              {entry === "welcome" ? "Your first sale" : out ? "Review handover" : "Review sale"}
            </h1>
            <button className="agent-icon-btn agent-icon-btn-md fgsh-tbx-refresh sale-icon" aria-label="Save and close draft" onClick={leave}>
              {ico(FloppyDisk, 20)}
            </button>
          </header>
          <div
            className="p4-scroll"
            onScroll={(e) => {
              last.current = b.m.reviewY = e.currentTarget.scrollTop;
            }}
            ref={reviewScroll}
          >
            <div className="p4-layout">
              {b.status === "failed" && (
                <p className="p4-danger p4-autosave" role="alert">
                  Your draft couldn’t be saved. Keep this page open until you’ve retried.
                </p>
              )}
              <Overview c={c} edit={fix} />
              <div className="p4-decision">
                {blocked ? (
                  <section className="p4-fixes">
                    <div className="p4-title">
                      <h2>Before you continue</h2>
                    </div>
                    <div className="p4-panel">
                      {issuesNow.map(([k, v], i) => (
                        <button key={i} className="p4-row" onClick={() => fix(k)}>
                          {ico(WarningCircle, 19)}
                          <span>
                            <b>{v}</b>
                          </span>
                          {ico(CaretRight, 16)}
                        </button>
                      ))}
                    </div>
                  </section>
                ) : null}
                <Outbox c={c} />
                {!blocked && (d.file || d.buyerReceived || d.sellerReceived) && (
                  <button
                    onClick={() => {
                      detail("memo");
                      pop("memo");
                    }}
                    className="p4-memo-status"
                  >
                    {ico(FileText, 18)}
                    <span>
                      Memo received ·{" "}
                      {d.buyerReceived && d.sellerReceived
                        ? "Both sides"
                        : d.buyerReceived
                          ? "Buyer only"
                          : d.sellerReceived
                            ? "Seller only"
                            : "Unconfirmed"}
                    </span>
                    {ico(PencilSimple, 16)}
                  </button>
                )}
                {feedback && (
                  <p className="p4-note" role="status">
                    {feedback}
                  </p>
                )}
              </div>
            </div>
          </div>
          <footer className="p4-footer">
            <div>
              <CostSummary c={c} edit={() => pop("cost")} />
              <button type="button" className="plain" onClick={leave}>
                {b.status === "failed" ? "Retry save" : "Finish later"}
              </button>
              <div ref={press} className="p41-go">
                <Button
                  size="lg"
                  type="button"
                  disabled={!!run}
                  onClick={blocked ? () => fix(issuesNow[0][0]) : proceed}
                >
                  {primary}
                </Button>
              </div>
            </div>
          </footer>
        </section>
      )}
      {run && (
        <Launch
          key={run.key}
          request={run}
          c={c}
          reduced={reduced}
          arrived={arrived}
          landed={landed}
          replay={false}
        />
      )}
      {sheet === "changed" && (
        <Modal title="Your settings have changed" close={close}>
          <p>We’ve refreshed the fees, handover and email settings. Check the review again before you create the sale.</p>
          <Button onClick={close}>Review changes</Button>
        </Modal>
      )}
      {sheet === "uncertain" && (
        <Modal title="Did the sale save?" close={close}>
          <p>We lost the connection before we could confirm. Check the file before trying again.</p>
          <Button disabled={checking} onClick={async()=>{
            setChecking(true);
            const outcome=await b.checkStatus();
            setChecking(false);
            if(outcome.uncertain) { tell("Still offline. Check your connection."); return; }
            pop("");
            arrived(outcome);
            if (outcome.record) await landed();
          }}>{checking?"Checking…":"Check sale status"}</Button>
        </Modal>
      )}
      {sheet === "duplicate" && (
        <Modal
          title={existing.relistable ? "New buyer for this property?" : "There’s already a sale here"}
          close={close}
          sub={d.street + (existing.assignedTo ? " · " + existing.assignedTo : "")}
        >
          <div className="rows">
            {existing.relistable && (
              <Row
                Icon={Users}
                label="Add a new buyer to the existing file"
                onClick={() => {
                  pop("");
                  base.config.relist(existing, c);
                }}
              />
            )}
            <Row
              Icon={FolderSimple}
              label="Open existing sale"
              onClick={() => b.saveExit(() => base.config.open(existing.duplicateId))}
            />
            <Row Icon={Plus} label="Create a separate sale" onClick={() => pop("separate")} />
          </div>
        </Modal>
      )}
      {sheet === "separate" && (
        <Modal
          title="Create another file?"
          close={close}
          sub="This will start a separate sale for the same address. The existing file will stay as it is."
        >
          <div className="p4-pair">
            <Button variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button onClick={() => begin(existing.duplicateId)}>Create separately</Button>
          </div>
        </Modal>
      )}
      {sheet === "billing" && (
        <Modal
          title="Add a payment card"
          close={close}
          sub={
            base.config.isDirector
              ? "We’ve saved your draft. Add a card to continue."
              : "Ask your agency director to add a payment card in Billing. Your draft is saved."
          }
        >
          {base.config.isDirector && <Button onClick={() => base.config.openBilling()}>Open Billing</Button>}
        </Modal>
      )}
      {sheet === "followup" && (
        <Modal title={record?.held ? "Handover on hold" : "Sale saved"} locked close={() => {}}>
          {record?.held && <p>Your progressor needs to complete their billing setup. Introductions are on hold.</p>}
          {record?.incomplete && (
            <p>Check the file for outstanding steps, reminders and emails before continuing.</p>
          )}
          {record?.introductionFailed && (
            <p>An introduction couldn’t be queued. Check the email history before sending it again.</p>
          )}
          {record?.chainFailed && (
            <p>Some chain details or invitations need checking. Open the chain from this sale to finish.</p>
          )}
          {!!record?.chainInvitesFailed?.length && <p>The chain is saved. Resend the invitations for {record.chainInvitesFailed.join(", ")} from the chain.</p>}
          {!!record?.failed?.length && (
            <p>
              These portal invitations weren’t sent. You can resend them from the file. {record.failed.join(", ")}
            </p>
          )}
          <Button onClick={leaveCreated}>Continue</Button>
        </Modal>
      )}
      {sheet === "leave" && <Leave book={b} exit={base.quit} close={close} />}
      {sheet === "cost" && <FeeDetail c={c} edit={fix} close={close} />}
      {sheet === "memo" && (
        <Modal
          title="Memorandum of sale"
          sub="Check who has received the memo. Changing this won’t send a copy."
          close={close}
        >
          {["buyer", "seller"].map((k) => (
            <Toggle
              key={k}
              title={sideName(k) + " received it"}
              value={d[k + "Received"]}
              on={(v) => base.patch({ [k + "Received"]: v })}
            />
          ))}
          <Button onClick={close}>Done</Button>
        </Modal>
      )}
    </>,
    host,
  );
}
