"use client";
// Private, non-writing fixtures. This module is imported only by Canonical.
import { extractFirstName as firstOf } from "@/lib/contacts/displayName";
import { createPortal } from "react-dom";
import { AuthFrame, primary as authPrimary } from "@/components/auth/AuthFrame";
import { Providers } from "@/components/auth/Providers";
import { Arrival } from "@/components/auth/Arrival";
import { RadioGroup } from "@/components/arc/radio-group/radio-group";
import { Checkbox } from "@/components/arc/checkbox/checkbox";
import { LabelInput } from "@/components/ui/LabelInput";
import { useRailDrawer, FutureGlassRail, RailBackdrop } from "@/components/layout/futureglass/FutureGlassRail";
import {
  FutureGlassTopBar,
  TopBarRefreshButton,
  TopBarActionButton,
} from "@/components/layout/futureglass/FutureGlassTopBar";
import {
  CalendarDots,
  Handshake,
  CheckCircle,
  DotsThree,
  CaretLeft,
  CaretUp,
  CaretDoubleRight,
  Key,
  NotePencil,
  ChartBar,
  FileMagnifyingGlass,
  Gauge,
  Target,
  Tray,
  UsersThree,
  MagnifyingGlass,
  CalendarDots as DateIcon,
  PaperPlane,
  PencilLine,
  GearSix,
  UserCircle,
  ArrowUpRight,
  ArrowDown,
  CheckSquare,
  ListChecks,
  CalendarPlus,
  ArrowDownLeft,
  ArrowUUpLeft,
  Folder,
  At,
  IdentificationBadge,
  CaretCircleRight,
  ClipboardText,
  Flag,
  Paperclip,
  LockSimple,
} from "@phosphor-icons/react";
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
  FolderOpen,
  MapPinLine,
  PencilSimple,
  FileArrowUp,
} from "@phosphor-icons/react";
export function reviewParts({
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
}) {
  const performance = window.performance;
  // One motion for live and scrubbed registration. Distances are true SVG lengths.
  // The same silhouette leaves the masthead, opens, then signs in two pen strokes.
  function useRegistrationMark(active) {
    layoutEffect(() => {
      if (!active) return;
      const mark = target("[data-studio-mark]");
      if (!mark) return;
      const seal = mark.parentElement,
        caption = seal.nextElementSibling;
      const arc = mark.querySelector("[data-arc]"),
        ink = mark.querySelector("[data-ink]");
      const a = arc.getTotalLength(),
        b = ink.getTotalLength();
      for (const stroke of [arc, ink]) stroke.style.strokeDasharray = stroke.getTotalLength() + 0.04 + " 240";
      const zero = performance.now(),
        limited = reduced();
      let loop = 0;
      const c = (t) => Math.max(0, Math.min(1, t));
      const blend = (t, l, h) => {
        const x = c((t - l) / (h - l));
        return x * x * (3 - 2 * x);
      };
      function stroke(path, length, progress) {
        path.style.strokeDashoffset = String(length * (1 - progress));
        path.style.opacity = String(c(progress * 17));
      }
      // Same local time on either side of the heading change. One beat for the
      // downstroke, a fraction of a beat at the corner, then the long upstroke.
      function draw(t) {
        const done = seal.parentElement.dataset.state === "signed";
        if (limited) t = done ? 2.6 : 1.14;
        const ease = (t) => 1 - (1 - c(t)) ** 3;
        const peel = 1 - blend(t, 0.015, 0.29);
        const sweep = blend(t, 0.19, 1.23);
        const first = c((t - 1.215) / 0.195);
        const second = c((t - 1.405) / 0.35);
        const markLength = 0.325 * first * (1.3 - 0.3 * first) + 0.675 * (1 - (1 - second) ** 2);
        const setDown = Math.sin(Math.PI * second) * (1 - second);
        const settle = Math.sin(Math.PI * c((t - 1.49) / 0.46));
        stroke(arc, a, Math.min(1, peel + 0.028 * (1 - peel) + 0.972 * sweep));
        stroke(ink, b, Math.max(1 - ease((t - 0.025) / 0.21), markLength));
        arc.style.transformOrigin = "50px 50px";
        arc.style.transform = "rotate(" + -36 * Math.sin(Math.PI * sweep) + "deg)";
        mark.style.transform =
          "scale(" +
          (1 + 0.027 * Math.sin(Math.PI * blend(t, 0.32, 0.99)) - 0.04 * setDown + 0.021 * settle) +
          ")";
        // Let the mark recede first. Its old silhouette should be gone when
        // the glass comes into focus at the same point on the screen.
        const depart = done ? blend(t, 2.66, 3.005) : 0;
        seal.style.opacity = String(1 - depart);
        seal.style.scale = String(1 - 0.16 * depart);
        seal.style.translate = "0 " + -14 * depart + "px";
        const opacity = done ? ease((t - 1.45) / 0.36) : 1 - blend(t, 1.23, 1.45);
        const lift = done ? blend(t, 2.74, 3.114) : 0;
        caption.style.setProperty("--name-alpha", opacity * (1 - lift));
        caption.style.setProperty("--name-y", (done ? 6 : -5) * (1 - opacity) - 9 * lift + "px");
      }
      if (desk) {
        desk.paintMark = draw;
        draw(desk.shot.signed ? 1.45 + desk.local : desk.local);
      } else {
        const play = (now) => {
          const t = (now - zero) * 0.001;
          draw(t);
          if (t < 3.17 || seal.parentElement.dataset.state === "created") loop = requestAnimationFrame(play);
        };
        play(zero);
      }
      return () => {
        cancelAnimationFrame(loop);
        if (desk) desk.paintMark = null;
      };
    }, [active]);
  }
  function Registration({ exit, shot }) {
    const [step, setStep] = useState(shot?.step || 1),
      [org, business] = useState(shot?.org || false),
      [role, pickRole] = useState("director");
    const [name, rename] = useState("Ellis Askey"),
      [agency, setFirm] = useState("Rose & Vale"),
      [company, setCompany] = useState("Orchard Progression");
    const [consent, agree] = useState(true),
      [moving, move] = useState(false),
      [liveArrival, enter] = useState(false),
      [busy, sso] = useState(false),
      [ssoUsed, setSsoUsed] = useState(false);
    const arriving = shot ? !!shot.arrival : liveArrival;
    const wrap = ref(null),
      back = ref(false);
    useRegistrationMark(arriving);
    const place = org ? company : agency;
    function advance(n) {
      if (moving || arriving) return;
      back.current = n === 1;
      move(true);
      setTimeout(
        () => {
          move(false);
          setStep(n);
          wrap.current?.scrollTo({ top: 0, behavior: reduced() ? "instant" : "smooth" });
        },
        reduced() ? 0 : 168,
      );
    }
    layoutEffect(() => {
      const app = target("#app");
      app.inert = true;
      document.body.classList.add("in-signup");
      window.previewSSO = () => {
        setSsoUsed(true);
        advance(2);
      };
      return () => {
        app.inert = false;
        document.body.classList.remove("in-signup");
        window.previewSSO = null;
        window.resumeWalk?.();
      };
    }, []);
    const go = () => {
      if (step === 1) return advance(2);
      Object.assign(identity, {
        name: name.trim(),
        first: firstOf(name),
        company: place.trim(),
        org,
        role: org ? "owner" : "director",
      });
      window.enrolPreview(org);
      wrap.current.scrollTop = 0;
      enter(true);
    };
    effect(() => {
      if (!arriving || desk) return;
      const t = setTimeout(
        () => {
          window.resumeWalk?.();
          if (reduced()) {
            exit();
            return;
          }
          const a = wrap.current.animate([{ opacity: 1 }, { opacity: 0 }], {
            duration: 560,
            easing: "cubic-bezier(.5,.02,.29,1)",
            fill: "forwards",
          });
          a.onfinish = exit;
        },
        reduced() ? 1000 : 2820,
      );
      return () => clearTimeout(t);
    }, [arriving]);
    const disabled = busy || moving || arriving;
    return createPortal(
      <div ref={wrap} id="join" data-state={arriving ? "enter" : "form"}>
        <AuthFrame
          title="Create your account"
          journey
          arrival={
            arriving ? (
              <Arrival embedded preview="Walkthrough" state={shot?.signed ? "signed" : "created"} registration />
            ) : null
          }
          track={
            <>
              <p className="auth-alt auth-in" key={step + String(org)}>
                {step === 1 ? "Your details" : org ? "Set up your business" : "Set up your agency"}
              </p>
              <div
                className="auth-track"
                data-step={moving ? 3 - step : step}
                aria-label={"Step " + step + " of 2"}
              >
                <i />
                <i />
              </div>
            </>
          }
          footer={
            <p className="auth-note auth-foot">
              <LockSimple size={14} /> Private preview · Sample account only
            </p>
          }
        >
          <div className="auth-stage" data-leaving={moving} data-back={back.current}>
            <form
              className="auth-stack auth-in"
              key={step}
              data-back={back.current}
              autoComplete="off"
              onSubmit={(e) => {
                e.preventDefault();
                if (!disabled && consent && name.trim() && (step === 1 || place.trim())) go();
              }}
            >
              {step === 1 ? (
                <>
                  <Providers
                    preview
                    register
                    progressor={org}
                    onBusy={sso}
                    disabled={moving || !name.trim() || !consent}
                    onFailure={() => sso(false)}
                    onStart={() => {}}
                  />
                  <LabelInput
                    type="text"
                    label="Full name"
                    fullWidth
                    size="auth"
                    value={name}
                    maxLength={34}
                    onChange={(e) => rename(e.target.value)}
                    autoComplete="off"
                  />
                  <LabelInput
                    type="text"
                    locked
                    onChange={() => {}}
                    label="Work email"
                    fullWidth
                    size="auth"
                    value="ellis@example.com"
                  />
                  <LabelInput
                    type="text"
                    locked
                    onChange={() => {}}
                    label="Password"
                    fullWidth
                    size="auth"
                    value="••••••••••••"
                  />
                  <Checkbox
                    style={{ "--foreground": "#ff6b4a", "--background": "white" }}
                    checked={consent}
                    onCheckedChange={(v) => agree(v === true)}
                    label={
                      <span style={{ fontSize: 12, fontWeight: 420 }}>
                        I agree to the sample terms and privacy policy
                      </span>
                    }
                  />
                </>
              ) : (
                <>
                  <LabelInput
                    type="text"
                    fullWidth
                    size="auth"
                    label={org ? "Business name" : "Agency name"}
                    value={place}
                    maxLength={40}
                    onChange={(e) => (org ? setCompany : setFirm)(e.target.value)}
                    autoComplete="off"
                  />
                  {!org && (
                    <RadioGroup
                      label="What’s your role?"
                      name="role"
                      value={role}
                      onValueChange={pickRole}
                      options={[
                        {
                          value: "director",
                          label: "Director",
                          description: "Manage your agency, view all sales and oversee your team.",
                        },
                        {
                          value: "negotiator",
                          label: "Negotiator",
                          description: "You’ll also administer this new agency. Use your invitation instead if you’re joining a team.",
                        },
                      ]}
                    />
                  )}
                </>
              )}
              <Button
                variant="primary"
                size="lg"
                type="submit"
                style={authPrimary}
                loading={arriving}
                className="join-main"
                disabled={disabled || !consent || !name.trim() || (step === 2 && !place.trim())}
              >
                {step === 1 ? "Continue" : "Create account"}
              </Button>
              {step === 2 ? (
                <button
                  type="button"
                  disabled={disabled}
                  className="auth-link auth-back"
                  onClick={() => advance(1)}
                >
                  Back
                </button>
              ) : (
                <p className="auth-alt">
                  {org ? "Registering as an estate agent?" : "Progressing sales independently?"}
                  <br />
                  <button type="button" className="auth-link" disabled={disabled} onClick={() => business(!org)}>
                    {org ? "Set up an estate agency →" : "Set up a progression business →"}
                  </button>
                </p>
              )}
            </form>
          </div>
        </AuthFrame>
      </div>,
      document.body,
    );
  }
  const tenures = ["Freehold", "Leasehold", "Share of freehold"];
  const funding = { mortgage: "Mortgage", cash: "Cash", proceeds: "Cash from proceeds" };
  const clientRoles = ["buyer", "seller"];
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const emailOk = (x) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x);
  const trimmed = (o) =>
    Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "string" ? v.trim() : v]));
  function checkDetails(doc, field) {
    if (field === "price") {
      if (!doc.street || doc.street.trim().length < 3) return "Enter the property address.";
      if (!doc.pc || !/^[A-Z]{1,2}\d[A-Z0-9]?\d[A-Z]{2}$/.test(plain(doc.pc)))
        return "Check the property postcode.";
      if (!tenures.includes(doc.tenure)) return "Choose the property tenure.";
      if (doc.price && +doc.price < 1) return "Check the agreed price or leave it blank.";
      return "";
    }
    const firm = field[0] + "Firm",
      em = doc[field + "Email"],
      tel = doc[field + "Phone"];
    if ((em || tel) && !doc[field]) return "Add the " + field + "’s name as well.";
    if (em && !emailOk(em)) return "Check the " + field + "’s email address.";
    if ((tel && !/^\+?[\d()\s.-]+$/.test(tel)) || (tel && tel.replace(/\D/g, "").length < 7))
      return "Check the phone number.";
    if (doc[firm + "Email"] && (!emailOk(doc[firm + "Email"]) || !doc[firm]))
      return "Check the solicitor’s firm and email address.";
    return "";
  }
  function HomePhoto({ draft }) {
    return draft.photo !== undefined ? (
      <Picture index={draft.photo} />
    ) : (
      <span className="no-picture">
        <HouseLine size={24} />
      </span>
    );
  }
  const describeHome = (d) => [d.town, d.pc].filter(Boolean).join(", ");
  function IntroTitle({ title, back, end }) {
    return (
      <div className="new-title">
        {back ? (
          <button type="button" className="back-entry" onClick={back}>
            <ArrowLeft size={16} />
            Back
          </button>
        ) : (
          <span />
        )}
        <h1 tabIndex={-1}>{title}</h1>
        {end || <span />}
      </div>
    );
  }
  function ClientSetup({ record, to }) {
    const [entry, edit] = useState(
      record.client || {
        name: "Rose & Vale",
        email: "jamie@example.com",
        contact: "Jamie Clarke",
        fee: "",
        kind: "new",
      },
    );
    const [busy, doing] = useState(""),
      [failure, issue] = useState("");
    const timer = ref(null);
    effect(() => () => clearTimeout(timer.current), []);
    const ok = entry.ready,
      pending = entry.pending,
      fresh = entry.kind === "new";
    function adjust(k, s) {
      const next = { ...entry, [k]: s };
      edit(next);
      record.client = next;
      issue("");
    }
    function submit() {
      if (busy) return;
      if (!ok && !pending) {
        if (fresh && (!entry.name.trim() || entry.contact.trim().length < 2))
          return issue("Enter the agency and agent’s name.");
        if (!emailOk(entry.email.trim())) return issue("Check the agency email address.");
      }
      if (!pending && (entry.fee || ok) && !(+entry.fee > 0)) {
        target(".j-fee input")?.focus();
        return issue("Enter a fee in whole pounds before adding a sale.");
      }
      doing("yes");
      note("save");
      timer.current = setTimeout(
        () => {
          doing("");
          note("ok");
          if (ok) {
            record.client = trimmed(entry);
            to("start");
            return;
          }
          const linked = pending || fresh;
          record.client = {
            ...trimmed(entry),
            name: fresh ? entry.name.trim() : "Elm & Howe",
            pending: !linked,
            ready: linked,
          };
          edit(record.client);
        },
        reduced() ? 90 : 740,
      );
    }
    return (
      <div className="new-sheet j-client">
        <IntroTitle
          title={ok ? "Client added" : pending ? "Request sent" : "Your first client"}
          back={ok || pending ? null : () => to("start")}
        />
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <div className="starter-card" inert={!!busy} key={ok ? "linked" : pending ? "wait" : "enter"}>
            {ok || pending ? (
              <div className="j-client-accept">
                <div className="j-client-monogram">
                  {entry.name[0]?.toUpperCase()}
                  <span>{ok ? <Tick size={20} /> : <Clock size={19} />}</span>
                </div>
                <h2>{entry.name}</h2>
                <p>
                  {ok
                    ? fresh
                      ? "We’ve invited " +
                        firstOf(entry.contact) +
                        " to join. Set your fee to start their first sale."
                      : "The director has approved your connection. Only sales assigned to you are shared."
                    : "The agency director needs to approve your connection before you can progress their sales."}
                </p>
              </div>
            ) : (
              <>
                <GlassTabs
                  futureGlass
                  size="lg"
                  className="segments"
                  aria-label="Agency type"
                  value={entry.kind}
                  options={[
                    { label: "New agency", value: "new" },
                    { label: "Already on TSP", value: "match" },
                  ]}
                  onValueChange={(v) => {
                    if (!busy) {
                      adjust("kind", v);
                      note("settle");
                    }
                  }}
                />
                <div className="j-client-form" key={entry.kind}>
                  {fresh && (
                    <>
                      <LabelInput
                        type="text"
                        required
                        label="Agency name"
                        value={entry.name}
                        fullWidth
                        maxLength={44}
                        onChange={(e) => adjust("name", e.target.value)}
                      />
                      <LabelInput
                        type="text"
                        label="Agent’s name"
                        required
                        value={entry.contact}
                        fullWidth
                        maxLength={42}
                        onChange={(e) => adjust("contact", e.target.value)}
                      />
                    </>
                  )}
                  <LabelInput
                    type="email"
                    label={fresh ? "Agent’s email" : "Agency email"}
                    required
                    value={entry.email}
                    autoComplete="off"
                    fullWidth
                    onChange={(e) => adjust("email", e.target.value)}
                  />
                </div>
              </>
            )}
            {!pending && (
              <div className="j-fee">
                <LabelInput
                  type="text"
                  inputMode="numeric"
                  required={ok}
                  label={"Fee per sale (£)" + (ok ? "" : ", optional")}
                  value={entry.fee}
                  fullWidth
                  onChange={(e) => adjust("fee", e.target.value.replace(/\D/g, "").slice(0, 8))}
                />
                <small>
                  {ok
                    ? "The fee you charge this agency."
                    : fresh
                      ? "We’ll invite the agent to set up their login. You can set your fee before the first sale."
                      : "We’ll ask the director to approve the connection. Only assigned sales are shared."}
                </small>
              </div>
            )}
          </div>
          {failure && (
            <div className="j-warn" role="alert">
              {failure}
            </div>
          )}
          <Button size="lg" disabled={!!busy} className="big-action" variant="primary" type="submit">
            {busy ? (
              <>
                <ArrowsClockwise className="spin" size={19} />
                Updating…
              </>
            ) : ok ? (
              "Continue to first sale"
            ) : pending ? (
              "Simulate agency approval"
            ) : fresh ? (
              "Add client and invite"
            ) : (
              "Request connection"
            )}
            {!busy && <ArrowRight size={18} />}
          </Button>
          <button type="button" disabled={!!busy} className="go-hub" onClick={() => to("hub")}>
            Explore my Hub <ArrowRight size={16} />
          </button>
        </form>
      </div>
    );
  }
  function autoPlan(d, value) {
    const people = clientRoles.filter((role) => d[role + "Email"] && d[role]);
    const clients = people.map((r) => firstOf(d[r])).join(" and ");
    const legal = ["bFirm", "sFirm"]
      .filter((k) => d[k] && d[k + "Email"])
      .map((k) => d[k])
      .join(" and ");
    const items = [];
    if (value & 1)
      items.push(
        clients
          ? clients + (people.length === 1 ? " gets" : " get") + " a chase when a step is due."
          : "Add a client email for automatic chases.",
      );
    if (value & 2)
      items.push(legal ? "Legal reminders go to " + legal + "." : "Solicitor chases need a contact email.");
    if (value & 4) items.push("Enquiry chases start when replies are due and we have the right contact.");
    if (value & 8)
      items.push(
        clients
          ? "Quieter weeks include a progress update for " + clients + "."
          : "Weekly updates need a client email.",
      );
    if (value & 16) items.push("Chain updates wait until another agent is connected.");
    return items;
  }
  function CheckFile({ record, to, review, draft: d, org, value, ask, scenario, failNext }) {
    const [saving, setSaving] = useState(false),
      [failure, setFailure] = useState(false),
      [details, expand] = useState(false);
    const timer = ref(0),
      stamp = ref(false),
      paper = ref(null),
      buttons = ref(null);
    const memo = d.source === "memo";
    const plan = autoPlan(d, value);
    const agency = record.client?.name || firmFor(org);
    effect(() => {
      if (!saving) return;
      const header = target("#app>header");
      header.inert = true;
      return () => {
        header.inert = false;
      };
    }, [saving]);
    effect(() => () => clearTimeout(timer.current), []);
    function send() {
      if (stamp.current) return;
      stamp.current = true;
      setSaving(true);
      setFailure(false);
      note("save", 0, buttons.current);
      timer.current = setTimeout(
        () => {
          if (failNext.current && scenario === "create") {
            failNext.current = false;
            stamp.current = false;
            setSaving(false);
            setFailure(true);
            note("issue");
            requestAnimationFrame(() => buttons.current.scrollIntoView({ block: "nearest", behavior: "smooth" }));
            return;
          }
          const pic = paper.current?.getBoundingClientRect();
          record.startPhoto = pic;
          record.sold = true;
          record.justAdded = true;
          record.events = [];
          record.checked = {};
          record.snooze = {};
          record.invited = {};
          record.tasks = [];
          record.created = Date.now();
          note("ok");
          to("creating");
        },
        scenario === "slow" ? 3480 : reduced() ? 140 : 670,
      );
    }
    return (
      <div className="new-sheet j-brief" data-locked={saving}>
        <IntroTitle title="Review sale" back={saving ? null : () => to("draft")} />
        <section className="starter-card">
          <button className="new-property" disabled={saving} onClick={() => to("draft")}>
            <span className="j-picture" ref={paper}>
              <HomePhoto draft={d} />
            </span>
            <span>
              <strong>{d.street}</strong>
              <small>{describeHome(d)}</small>
            </span>
            <PencilSimple size={18} />
          </button>
          <div className="j-chips">
            {[money(d.price), d.tenure, funding[d.method]].filter(Boolean).map((n) => (
              <span key={n}>{n}</span>
            ))}
          </div>
          {org && (
            <div className="j-split">
              <Buildings size={17} />
              {agency} · {money(record.client?.fee)} per sale
            </div>
          )}
          {clientRoles.map((k) => (
            <button
              key={k}
              type="button"
              className="new-contact j-contact"
              disabled={saving}
              onClick={() => to("draft")}
            >
              {d[k] ? (
                <ContactAvatar image={samplePortrait(d, k)} identityRole={k} contact={{ name: d[k] }} size={33} />
              ) : (
                <span className="blank-role">
                  <UserPlus size={18} />
                </span>
              )}
              <span>
                <strong>{d[k] || "Add " + k}</strong>
                <small>{d[k] ? d[k + "Email"] || "No email yet" : "You can do this later"}</small>
              </span>
              <small>{cap(k)}</small>
            </button>
          ))}
        </section>
        <section className="j-consequences">
          <h2>When you add this sale</h2>
          <div className="j-reason">
            <FileText size={20} />
            <div>
              {memo
                ? "We’ll mark the memorandum as received for both sides."
                : "We’ll track the memorandum for both sides."}
            </div>
          </div>
          <div className="j-reason">
            <EnvelopeSimple size={20} />
            <div>
              Portal invitations are up to you. <span>Send them from your Hub when you’re ready.</span>
            </div>
          </div>
          <div className="j-reason">
            <Clock size={20} />
            <div>
              {identity.role === "negotiator" ? (
                "Your director manages automatic emails."
              ) : !value ? (
                "We’ll remind you. You’ll send every follow-up yourself."
              ) : (
                <>
                  <button type="button" aria-expanded={details} onClick={() => expand(!details)} disabled={saving}>
                    {" "}
                    {plan.length === 1 ? "1 automation" : plan.length + " automations"} on your schedule{" "}
                    <CaretDown size={16} />
                  </button>
                  {!details && <span>{plan[0]}</span>}
                  <div className="j-expand" data-open={details}>
                    <div>
                      {plan.map((p, i) => (
                        <span key={i}>{p}</span>
                      ))}
                    </div>
                  </div>
                </>
              )}
              {identity.role !== "negotiator" && (
                <button type="button" className="j-change" onClick={review} disabled={saving}>
                  Review choices <CaretRight size={13} />
                </button>
              )}
            </div>
          </div>
        </section>
        <div ref={buttons}>
          {failure && (
            <div className="j-warn" role="alert">
              <WarningCircle size={19} />
              The sale wasn’t added. Your details are still here.
            </div>
          )}
          <Button
            variant="primary"
            size="lg"
            className="big-action j-add"
            onClick={send}
            aria-busy={saving}
            disabled={saving}
          >
            {saving ? (
              <>
                <ArrowsClockwise size={19} className="spin" />
                Adding sale…
              </>
            ) : (
              <>
                {failure ? "Try again" : "Add sale"}
                <ArrowRight size={18} />
              </>
            )}
          </Button>
          {!org && (
            <button className="j-price" disabled={saving} onClick={ask}>
              First exchange free <Info size={15} />
            </button>
          )}
        </div>
      </div>
    );
  }
  function projectPhoto(elem, rect, ms = 680) {
    if (!elem || !rect || reduced() || !rect.width) return;
    const box = elem.getBoundingClientRect();
    if (!box.width) return;
    const x = rect.left - box.left + (rect.width - box.width) * 0.5,
      y = rect.top - box.top + (rect.height - box.height) * 0.5;
    if (Math.abs(y) > innerHeight) return;
    motion(
      elem,
      [
        {
          transform:
            "translate3d(" +
            x +
            "px," +
            y +
            "px,0) scale(" +
            rect.width / box.width +
            "," +
            rect.height / box.height +
            ")",
          borderRadius: Math.min(27, box.width * 0.24) + "px",
        },
        { transform: "translate3d(0,0,0) scale(1)", borderRadius: Math.min(25, box.width * 0.21) + "px" },
      ],
      ms,
      0,
      "cubic-bezier(.23,.82,.23,1)",
    );
  }
  function Filing({ record, to, draft: d, org }) {
    const photo = ref(null);
    const [phase, stamp] = useState(desk ? 2 : reduced() ? 2 : 0);
    layoutEffect(() => {
      projectPhoto(photo.current, record.startPhoto, 670);
      const flag = document.body.classList;
      flag.add("sealing");
      if (desk) return () => flag.remove("sealing");
      const complete = () => {
        record.endPhoto = photo.current?.getBoundingClientRect();
        to("hub");
      };
      const timers = reduced()
        ? [setTimeout(complete, 1050)]
        : [
            setTimeout(() => {
              stamp(1);
              note("ok");
            }, 1120),
            setTimeout(() => stamp(2), 1620),
            setTimeout(complete, 2990),
          ];
      return () => {
        timers.forEach(clearTimeout);
        flag.remove("sealing");
      };
    }, []);
    return (
      <div className="j-filing" data-phase={phase}>
        <div className="j-fold" aria-hidden="true">
          <div className="j-leaf">
            <div />
            <div />
            <div />
          </div>
          <div className="j-leaf">
            <div />
            <div />
            <div />
          </div>
          <div ref={photo} className="j-print">
            <HomePhoto draft={d} />
          </div>
          <div className="j-mark">{phase > 0 && <Tick size={31} />}</div>
        </div>
        <h1 tabIndex={-1}>{d.street}</h1>
        <div className="j-caption" role="status">
          <span>Adding your sale…</span>
          <span>
            Sale added<span className="j-stop">.</span>
          </span>
        </div>
        <div className="j-echo">
          {d.source === "memo" ? (
            clientRoles.map((k) => (
              <span key={k}>
                {phase > 1 && <Tick size={17} />} {cap(k)}’s memorandum
              </span>
            ))
          ) : (
            <span>{phase > 1 && <Tick size={17} />} Reminders set up</span>
          )}
        </div>
      </div>
    );
  }
  const sections = [
    { href: "/agent/hub", label: "Hub", Icon: Gauge },
    { href: "/agent/focus", label: "Client care", Icon: Target },
    { href: "/agent/work-queue", label: "Reminders", Icon: Tray },
    { href: "/agent/transactions", label: "All files", Icon: FolderOpen },
    { href: "/agent/updates", label: "Updates", Icon: Bell },
  ];
  function diary(d, record, value) {
    const rows = [];
    const legal = (k) => d[k[0] + "Firm"] || cap(k) + "’s solicitor";
    const task = (id, title, side, info, condition = true) => {
      const role = side === "file" ? "seller" : side;
      const source = role.endsWith("Firm") ? 2 : 1;
      const email = d[role + "Email"];
      const canAuto = condition && !!(value & source) && !!email;
      const memo = d.source === "memo" && (id === "memoB" || id === "memoS");
      rows.push({
        id,
        title,
        side,
        info,
        who: d[side] || (side.endsWith("Firm") ? legal(side[0] === "b" ? "buyer" : "seller") : cap(side)),
        ready: memo || record.checked[id],
        auto: canAuto,
        missing: !!(value & source) && !email,
        wait: record.snooze[id],
        memo,
      });
    };
    for (const k of clientRoles) {
      task(
        k === "buyer" ? "memoB" : "memoS",
        "Memorandum of sale",
        k,
        "Confirm once the memorandum has been received.",
      );
    }
    task(
      "solB",
      "Solicitor instructed",
      "buyer",
      "Check the buyer has formally instructed their solicitor. A firm named on the memorandum may still be waiting for instructions.",
    );
    task("solS", "Solicitor instructed", "seller", "Check the seller has formally instructed their solicitor.");
    if (d.tenure !== "Freehold")
      task(
        "lease",
        "Management pack",
        "seller",
        "Check the management pack has been ordered. The managing agent may need payment first.",
      );
    if (d.method === "mortgage")
      task(
        "application",
        "Mortgage application",
        "buyer",
        "Check the buyer has submitted their application to the lender.",
      );
    task(
      "contract",
      "Draft contract pack",
      "sFirm",
      "Confirm the seller’s solicitor has sent the draft contract pack.",
    );
    if (d.method === "mortgage")
      task("offer", "Mortgage offer", "buyer", "Confirm the lender has issued the formal offer.");
    return rows;
  }
  function HomePanel({ label, close, children }) {
    const dialog = ref(null);
    layoutEffect(() => {
      const el = dialog.current;
      el.showModal();
      el.querySelector("h2").focus({ preventScroll: true });
      arrive(el, 0, 16);
      return () => el.close();
    }, []);
    return (
      <dialog
        ref={dialog}
        aria-labelledby="j-title"
        className="jh-panel"
        onClick={(e) => {
          if (e.target === dialog.current) close();
        }}
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
      >
        <div>
          <div className="jh-hd">
            <h2 id="j-title" tabIndex={-1}>
              {label}
            </h2>
            <Round label="Close" click={close}>
              <X size={18} />
            </Round>
          </div>
          {children}
        </div>
      </dialog>
    );
  }
  function Invite({ d, role, close, accept, agency, org }) {
    const [busy, send] = useState(false),
      clock = ref(0);
    effect(() => () => clearTimeout(clock.current), []);
    return (
      <HomePanel label="Invite to the portal" close={close}>
        <div className="jh-envelope">
          <div>
            <small>To</small>
            <strong>{d[role]}</strong>
            <small>{d[role + "Email"]}</small>
          </div>
          <div>
            <small>From</small>
            {identity.name} · {agency}
          </div>
          <h3>
            Follow your {role === "seller" ? "sale" : "purchase"} at {d.street}
          </h3>
          <p>Hi {firstOf(d[role])},</p>
          <p>
            You can follow your {role === "seller" ? "sale" : "purchase"} and see what we need from you in your
            portal. Use your invitation to get started.
          </p>
          <p>
            Many thanks,
            <br />
            {identity.first}
          </p>
          <span className="jh-stationery">
            <Agency business={org} />
          </span>
        </div>
        <Button
          variant="primary"
          size="lg"
          className="jh-primary"
          disabled={busy}
          onClick={() => {
            send(true);
            clock.current = setTimeout(() => {
              accept();
              close();
            }, 780);
          }}
        >
          {busy ? (
            <>
              <ArrowsClockwise size={18} className="spin" />
              Sending…
            </>
          ) : (
            <>
              <PaperPlaneTilt size={19} />
              Simulate invitation
            </>
          )}
        </Button>
      </HomePanel>
    );
  }
  function SalesHome({ draft: d, record, to, write, review, org, value, ask }) {
    const { navOpen, setNavOpen, railProps } = useRailDrawer();
    const [view, viewAs] = useState(0),
      [dialog, openDialog] = useState(""),
      [correct, edit] = useState("");
    const [selected, select] = useState(""),
      [filter, show] = useState("next"),
      [who, expand] = useState("");
    const [refreshing, refresh] = useState(false),
      [toast, message] = useState("");
    const [search, query] = useState(""),
      [note, comment] = useState("");
    const photo = ref(null),
      scroll = ref(null),
      timer = ref(0),
      loadTimer = ref(0);
    const agency = firmFor(org),
      sold = !!record.sold,
      hasDraft = record.draft && !sold;
    const [dark, darken] = useState(document.documentElement.dataset.theme === "dark");
    layoutEffect(() => {
      if (!desk) return;
      const watch = new MutationObserver(() => darken(document.documentElement.dataset.theme === "dark"));
      watch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      return () => watch.disconnect();
    }, []);
    const [, update] = useState(0);
    const logged = identity.role !== "negotiator";
    const active = sold ? diary(d, record, value) : [],
      finished = active.filter((t) => t.ready),
      pending = active.filter((t) => !t.ready).sort((a, b) => Number(!!a.wait) - Number(!!b.wait));
    const tasks = filter === "next" ? pending : finished;
    const memo = d.source === "memo";
    const routes = sold ? sections : [sections[0]];
    const page = routes[view] || sections[0],
      isHub = view === 0;
    const auto = pending.filter((t) => t.auto && !t.wait);
    const modeCaption = !logged ? "Agency" : value & 7 ? ((value & 7) === 7 ? "Automatic" : "Custom") : "Manual";
    const names = [...new Set(auto.filter((t) => clientRoles.includes(t.side)).map((t) => firstOf(t.who)))];
    const followup = !logged
      ? "Your agency sets the chase schedule."
      : !pending.length
        ? "Your confirmed steps no longer need chasing."
        : names.length
          ? "We’ll chase " + names.join(" and ") + " when their steps are due."
          : !(value & 7)
            ? "We’ll flag the next step. You’ll do the chasing."
            : !auto.length && pending.some((t) => t.missing)
              ? "Add contact emails to start automatic chases."
              : auto.length
                ? "We’ll follow up when the legal steps are due."
                : "We’ll flag the next step for you.";
    const needsClient = org && (!record.client?.ready || !+record.client?.fee);
    const contactName = (k) => d[k] || cap(k);
    const notes = sold
      ? [
          ...record.events,
          ...(memo
            ? [{ label: "Memorandum confirmed", detail: "Buyer and seller · " + d.documentName, Icon: FileText }]
            : []),
          {
            label: "Sale added",
            detail: [money(d.price), d.tenure, funding[d.method]].filter(Boolean).join(" · "),
            Icon: HouseLine,
          },
        ]
      : [];
    function tell(msg) {
      message(msg);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => message(""), 2350);
    }
    function register(label, detail, Icon) {
      record.events.unshift({ label, detail, Icon });
      tell(label);
      update((n) => n + 1);
    }
    function close() {
      openDialog("");
      query("");
    }
    function next(place) {
      close();
      setNavOpen(false);
      select("");
      expand("");
      show("next");
      viewAs(place);
      scroll.current?.scrollTo({ top: 0, behavior: "instant" });
    }
    const add = () => {
      setNavOpen(false);
      if (sold) {
        openDialog("more");
        return;
      }
      to(needsClient ? "client" : hasDraft ? "draft" : "start");
    };
    function theme() {
      window.setTheme(!dark);
      darken(!dark);
    }
    layoutEffect(() => {
      document.body.classList.add("in-portal");
      target("#app").inert = true;
      const entering = record.justAdded;
      if (entering) {
        const body = scroll.current.querySelector(".jh-body");
        if (body) body.style.animation = "none";
        projectPhoto(photo.current, record.endPhoto, 822);
        const face = scroll.current.querySelector(".jh-lead");
        if (face)
          motion(
            face,
            [
              { backgroundColor: "transparent", boxShadow: "none" },
              {
                backgroundColor: getComputedStyle(face).backgroundColor,
                boxShadow: getComputedStyle(face).boxShadow,
              },
            ],
            490,
            110,
          );
        record.justAdded = false;
      }
      const wrapper = scroll.current;
      wrapper.querySelector("h1")?.focus({ preventScroll: true });
      if (!reduced()) {
        for (const [i, el] of [
          ...wrapper.querySelectorAll(
            ".jh-welcome,.jh-lead-copy,.jh-action,.jh-cards>section,.jh-bottom,.jh-nav-action",
          ),
        ].entries()) {
          arrive(el, Math.min(215 + i * 66, 600), 11);
        }
        motion(target(".fgsh-topbar-wrap"), [{ transform: "translateY(-100%)" }, { transform: "none" }], 591, 96);
        motion(
          target(".fgsh-rail-shell"),
          [
            { opacity: 0, translate: "-15px 0" },
            { opacity: 1, translate: "0px 0" },
          ],
          480,
          140,
        );
      }
      return () => {
        clearTimeout(timer.current);
        clearTimeout(loadTimer.current);
        target("#app").inert = false;
        document.body.classList.remove("in-portal");
        window.glassAlign?.();
        window.resumeWalk?.();
      };
    }, []);
    layoutEffect(() => {
      window.hubNav = (href) => {
        if (href === "/agent/new") {
          add();
          return;
        }
        const i = routes.findIndex((r) => r.href === href);
        if (i >= 0) next(i);
      };
      const key = (e) => {
        if (e.key === "Escape") setNavOpen(false);
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && sold && !dialog && !correct) {
          e.preventDefault();
          setNavOpen(false);
          openDialog("search");
        }
      };
      document.addEventListener("keydown", key);
      return () => {
        window.hubNav = null;
        document.removeEventListener("keydown", key);
      };
    });
    function refreshHub() {
      if (refreshing) return;
      refresh(true);
      loadTimer.current = setTimeout(() => {
        refresh(false);
        tell("Up to date");
      }, 700);
    }
    function invite(k) {
      record.invited[k] = true;
      register("Portal invitation sent", d[k] + " · " + d[k + "Email"], EnvelopeSimple);
      expand("");
    }
    function confirm(t) {
      if (t.ready) return;
      record.checked[t.id] = true;
      delete record.snooze[t.id];
      select("");
      register("Step confirmed", t.who + " · " + t.title, CheckCircle);
    }
    function postpone(t) {
      if (t.wait) {
        delete record.snooze[t.id];
        register("Reminder restored", t.who + " · " + t.title, Clock);
      } else {
        record.snooze[t.id] = true;
        register("Snoozed for a week", t.who + " · " + t.title, Clock);
      }
      select("");
    }
    const goFile = () => next(isHub ? 3 : 0);
    const contactSmall = (k) =>
      record.invited[k] ? "Invited" : d[k] && d[k + "Email"] ? "Invite" : "Add details";
    const closePanel = () => {
      close();
      setNavOpen(false);
    };
    const chosen = active.find((t) => t.id === selected);
    const fromSale = () => {
      return (
        <div className="jh-body">
          <div className="jh-welcome">
            <div>
              <h1 tabIndex={-1}>
                {isHub ? "Your Hub" : page.label}
                {isHub && <span>.</span>}
              </h1>
              <p>
                {isHub
                  ? (org ? record.client.name : "1 active sale") +
                    " · " +
                    (finished.length
                      ? finished.length + (finished.length === 1 ? " step confirmed" : " steps confirmed")
                      : "No steps confirmed yet")
                  : d.street}
              </p>
            </div>
            <button
              className="jh-profile"
              onClick={() => openDialog("account")}
              aria-label="Account and preview options"
            >
              <ContactAvatar identityRole="agent" contact={{ name: identity.name }} size={37} />
            </button>
          </div>
          {(isHub || view === 3) && (
            <section className="jh-lead">
              <button
                className="jh-card-link"
                onClick={goFile}
                aria-label={isHub ? "Open file for " + d.street : "Return to Hub"}
              >
                <span className="jh-image" ref={photo}>
                  <HomePhoto draft={d} />
                </span>
                <span className="jh-lead-copy">
                  <strong>{d.street}</strong>
                  <small>{describeHome(d)}</small>
                  <span>{[money(d.price), d.tenure].filter(Boolean).join(" · ")}</span>
                </span>
                {isHub ? (
                  <CaretRight className="jh-nav-action" size={19} />
                ) : (
                  <ArrowUUpLeft className="jh-nav-action" size={19} />
                )}
              </button>
              <div className="jh-action">
                {view === 3 ? (
                  <div className="jh-filedt">
                    <div>
                      <small>Purchase</small>
                      <strong>{funding[d.method]}</strong>
                    </div>
                    <div>
                      <small>Managing</small>
                      <strong>{agency}</strong>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => {
                      show(finished.length ? "done" : "next");
                      select(!finished.length ? pending[0]?.id : "");
                      scroll.current
                        .querySelector(".jh-checks")
                        ?.scrollIntoView({ behavior: reduced() ? "instant" : "smooth", block: "center" });
                    }}
                  >
                    {memo ? (
                      <>
                        <Tick size={18} />
                        Memorandum confirmed for both sides
                      </>
                    ) : (
                      <>
                        <ClipboardText size={17} />{" "}
                        {finished.length ? "See confirmed steps" : "File opened · Waiting for confirmation"}
                      </>
                    )}
                    <CaretRight size={15} />
                  </button>
                )}
              </div>
            </section>
          )}
          <div className={"jh-cards " + (!isHub && view !== 3 ? "jh-sole" : "")}>
            {(isHub || view === 2 || view === 3) && (
              <section className="jh-checks">
                <div className="jh-hd">
                  <h2>{view === 3 ? "Sale progress" : view === 2 ? "Reminders" : "Next on this sale"}</h2>
                  <button onClick={() => openDialog("plan")} className="jh-setting">
                    <SlidersHorizontal size={17} />
                    {modeCaption}
                  </button>
                </div>
                {isHub && <p className="jh-next-copy">{followup}</p>}
                <GlassTabs
                  futureGlass
                  size="lg"
                  className="segments"
                  aria-label="Sale steps"
                  value={filter}
                  options={[
                    { label: "Coming up", value: "next" },
                    { label: "Confirmed " + finished.length, value: "done" },
                  ]}
                  onValueChange={(v) => {
                    select("");
                    show(v);
                  }}
                />
                <div key={filter} className="jh-list">
                  {tasks.slice(0, isHub && filter === "next" ? (isMobile ? 3 : 4) : tasks.length).map((t, i) => (
                    <div key={t.id} className="jh-row" data-open={selected === t.id} style={{ "--i": i }}>
                      <button
                        onClick={() => select(selected === t.id ? "" : t.id)}
                        aria-expanded={selected === t.id}
                      >
                        <span className={"jh-symbol " + (t.ready ? "jh-good" : "")}>
                          {t.ready ? (
                            <Tick size={19} />
                          ) : t.wait ? (
                            <ClockCountdown size={22} />
                          ) : (
                            <Clock size={22} />
                          )}
                        </span>
                        <span>
                          <strong>{t.title}</strong>
                          <small>
                            {t.who}
                            {clientRoles.includes(t.side) && d[t.side] ? " · " + cap(t.side) : ""}
                            {t.wait ? " · Snoozed" : ""}
                          </small>
                        </span>
                        <CaretDown size={16} />
                      </button>
                      <div className="j-expand" data-open={selected === t.id} inert={selected !== t.id}>
                        <div>
                          <div className="jh-open">
                            <p>
                              {t.memo
                                ? "The memorandum you attached confirmed this step."
                                : t.ready
                                  ? "You confirmed this step. No more reminders will go out for it."
                                  : t.info}
                            </p>
                            {!t.ready && (
                              <>
                                <small>
                                  {t.wait
                                    ? "On hold for a week."
                                    : !logged
                                      ? "Your agency manages automatic follow-ups."
                                      : t.auto
                                        ? "We’ll follow up with " + t.who + " when this step is due."
                                        : t.missing
                                          ? "Add an email address for automatic follow-up."
                                          : "You’ll follow this up yourself."}
                                </small>
                                <div className="jh-row-actions">
                                  <button className="jh-text" onClick={() => postpone(t)}>
                                    <ClockCountdown size={16} />
                                    {t.wait ? "Restore" : "Snooze 1 week"}
                                  </button>
                                  <Button variant="primary" size="sm" onClick={() => openDialog("confirm")}>
                                    Confirm step
                                  </Button>
                                </div>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                  {!tasks.length && (
                    <div className="jh-up">
                      {filter === "next"
                        ? "All the steps in this preview are confirmed."
                        : "Confirm a step and it’ll appear here."}
                    </div>
                  )}
                </div>
                {isHub && filter === "next" && pending.length > (isMobile ? 3 : 4) && (
                  <button className="jh-link" onClick={() => next(2)}>
                    All reminders <CaretRight size={15} />
                  </button>
                )}
              </section>
            )}
            {(isHub || view === 1 || view === 3) && (
              <section className="jh-people">
                <div className="jh-hd">
                  <h2>Client care</h2>
                  <span>{clientRoles.filter((k) => record.invited[k]).length}/2 invited</span>
                </div>
                <div className="jh-list">
                  {clientRoles.map((k) => (
                    <div key={k} className="jh-row" data-open={who === k}>
                      <button onClick={() => expand(who === k ? "" : k)} aria-expanded={who === k}>
                        {d[k] ? (
                          <ContactAvatar
                            image={samplePortrait(d, k)}
                            contact={{ name: d[k] }}
                            size={36}
                            identityRole={k}
                          />
                        ) : (
                          <span className="jh-symbol">
                            <UserPlus size={20} />
                          </span>
                        )}
                        <span>
                          <strong>{contactName(k)}</strong>
                          <small>{d[k] ? cap(k) : "No contact yet"}</small>
                        </span>
                        <span className={"jh-intent" + (record.invited[k] ? " invited" : "")}>
                          {contactSmall(k)}
                        </span>
                        <CaretDown size={15} />
                      </button>
                      <div className="j-expand" data-open={who === k} inert={who !== k}>
                        <div>
                          <div className="jh-open">
                            <p>{d[k + "Email"] || "Add an email to invite your " + k + " to their portal."}</p>
                            {d[k[0] + "Firm"] && (
                              <small>
                                {d[k[0] + "Firm"]}
                                {!d[k[0] + "FirmEmail"] ? " · No email" : ""}
                              </small>
                            )}
                            <div className="jh-row-actions">
                              <button className="jh-text" onClick={() => edit(k)}>
                                <PencilSimple size={17} /> {d[k] ? "Edit details" : "Add " + k}
                              </button>
                              {d[k] && d[k + "Email"] && !record.invited[k] && (
                                <Button variant="primary" size="sm" onClick={() => openDialog(k)}>
                                  Preview invite
                                </Button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                {!clientRoles.some((k) => record.invited[k]) && (
                  <p className="jh-hint">You choose when each portal invitation goes out.</p>
                )}
              </section>
            )}
            {(isHub || view === 4 || view === 3) && (
              <section className="jh-history">
                <div className="jh-hd">
                  <h2>Recent activity</h2>
                  <button aria-label="New note" className="jh-icon" onClick={() => openDialog("note")}>
                    <NotePencil size={19} />
                  </button>
                </div>
                {notes.slice(0, isHub ? 3 : notes.length).map(({ label, detail, Icon }, i) => (
                  <div className="jh-entry" key={label + i + notes.length}>
                    <span>
                      <Icon size={18} />
                    </span>
                    <div>
                      <strong>{label}</strong>
                      <small>{detail}</small>
                    </div>
                  </div>
                ))}
                {isHub && notes.length > 3 && (
                  <button className="jh-link" onClick={() => next(4)}>
                    All updates <CaretRight size={15} />
                  </button>
                )}
              </section>
            )}
          </div>
        </div>
      );
    };
    const startLabel = hasDraft
      ? "Continue your sale"
      : needsClient
        ? record.client
          ? "Continue client setup"
          : "Add your first client"
        : "Add your first sale";
    const [example, tryExample] = useState(0);
    function empty() {
      return (
        <div className="jh-body jh-start">
          <div className="jh-welcome">
            <h1 tabIndex={-1}>
              Welcome, {identity.first}
              <span>.</span>
            </h1>
            <button
              className="jh-profile"
              onClick={() => openDialog("account")}
              aria-label="Account and preview options"
            >
              <ContactAvatar identityRole="agent" contact={{ name: identity.name }} size={37} />
            </button>
          </div>
          <div className="jh-empty-grid">
            <section className="jh-empty-hero">
              <div className="jh-empty-art">
                <img src="/welcome/house-b.jpg" alt="" />
                <img src="/welcome/house-c.jpg" alt="" />
                <img src="/welcome/house-a.jpg" alt="" />
              </div>
              <h2>{needsClient ? "One Hub for every agency" : "Let’s get your first sale moving"}</h2>
              <p>
                {needsClient
                  ? "Connect a client agency to bring its sales into your Hub."
                  : hasDraft
                    ? "Your details are still here when you’re ready."
                    : "Your reminders, key dates and client updates will come together here."}
              </p>
              <Button className="jh-primary" size="lg" variant="primary" onClick={add}>
                <Plus size={18} />
                {startLabel}
              </Button>
            </section>
            <div className="jh-ws">
              <section className="jh-sample">
                <div className="jh-hd">
                  <h2>Try a reminder</h2>
                  <small>Sample sale</small>
                </div>
                <div className="jh-demo-home">
                  <Picture index={1} />
                  <span>
                    <strong>6 The Crescent</strong>
                    <small>Maldon, CM9 5HA</small>
                  </span>
                </div>
                <div className="jh-sample-view" key={example}>
                  {example ? (
                    <>
                      <Tick size={21} />
                      <span>
                        <strong>{example === 1 ? "Snoozed for a week" : "Mortgage offer confirmed"}</strong>
                        <small>
                          {example === 1
                            ? "It’ll return if the offer is still outstanding."
                            : "No more reminders for this step."}
                        </small>
                      </span>
                    </>
                  ) : (
                    <>
                      <ClockCountdown size={21} />
                      <span>
                        <strong>Mortgage offer</strong>
                        <small>Due today · Buyer</small>
                      </span>
                    </>
                  )}
                </div>
                <div className="jh-row-actions">
                  {example ? (
                    <button className="jh-text" onClick={() => tryExample(0)}>
                      <ArrowCounterClockwise size={16} />
                      Try again
                    </button>
                  ) : (
                    <>
                      <button className="jh-text" onClick={() => tryExample(1)}>
                        <Clock size={16} />
                        Snooze 1 week
                      </button>
                      <Button size="sm" variant="primary" onClick={() => tryExample(2)}>
                        Confirm step
                      </Button>
                    </>
                  )}
                </div>
              </section>
              <section className="jh-org">
                <div className="jh-hd">
                  <h2>Your workspace</h2>
                </div>
                <button onClick={() => openDialog("plan")}>
                  <SlidersHorizontal size={18} />
                  <span>
                    <strong>
                      {!logged
                        ? "Agency settings"
                        : value
                          ? sets(org).filter((_, i) => value & (1 << i)).length + " automations enabled"
                          : "Manual follow-up"}
                    </strong>
                    <small>{agency}</small>
                  </span>
                  <CaretRight size={16} />
                </button>
              </section>
            </div>
          </div>
        </div>
      );
    }
    function fork(which) {
      const client = record.client;
      for (const k of Object.keys(record)) delete record[k];
      if (client) record.client = client;
      record.view = which;
      write({ ...emptySale, source: "" });
      record.draft = null;
      close();
      to(which);
    }
    const searchItems = routes
      .map((r, i) => [r.label, () => next(i)])
      .concat(
        sold
          ? [
              [d.street + " · " + describeHome(d), () => next(3)],
              ...clientRoles
                .filter((k) => d[k])
                .map((k) => [
                  d[k],
                  () => {
                    next(1);
                    expand(k);
                  },
                ]),
              ...active.map((t) => [
                t.title + " · " + t.who,
                () => {
                  next(2);
                  show(t.ready ? "done" : "next");
                  select(t.id);
                },
              ]),
            ]
          : [],
      );
    const found = searchItems.filter(([s]) => s.toLowerCase().includes(search.trim().toLowerCase()));
    const notify = () => {
      if (sold) next(4);
      else openDialog("account");
    };
    const right = (
      <>
        <button
          className="agent-icon-btn agent-icon-btn-md fgsh-tbx-refresh"
          aria-label={sold ? "Updates" : "Account and preview options"}
          onClick={notify}
        >
          {sold ? <Bell size={18} /> : <SlidersHorizontal size={17} />}
        </button>
        <TopBarActionButton label={needsClient ? "New client" : "New sale"} Icon={Plus} onAction={add} />
      </>
    );
    const [isMobile, mobile] = useState(matchMedia("(width < 1023px)").matches);
    effect(() => {
      let m = matchMedia("(width < 1023px)"),
        sync = () => mobile(m.matches);
      m.addEventListener("change", sync);
      return () => m.removeEventListener("change", sync);
    }, []);
    const labelled = navOpen || isMobile;
    return createPortal(
      <div
        id="journey-home"
        className="agent-shell-root agx-root fgsh-root"
        data-theme="custom"
        data-appearance="futureglass"
        data-fg-rail={navOpen ? "expanded" : "collapsed"}
      >
        <div className="jh-ground" aria-hidden="true" />
        <div className="fgsh-topbar-wrap" inert={navOpen}>
          <FutureGlassTopBar
            key={page.href}
            crumbs={[{ label: page.label }]}
            refreshControl={<TopBarRefreshButton onRefresh={refreshHub} refreshing={refreshing} />}
            rightControls={right}
            onOpenNav={() => setNavOpen(true)}
            navOpen={navOpen}
          />
          {toast && (
            <div key={toast} className="jh-toast" role="status">
              <Tick size={17} />
              {toast}
            </div>
          )}
        </div>
        <aside {...railProps} className="fgsh-rail" data-open={navOpen}>
          <FutureGlassRail
            main={routes}
            secondary={[]}
            pathname={page.href}
            expanded={navOpen}
            onToggleExpanded={() => setNavOpen(!navOpen)}
            onNavigate={() => setNavOpen(false)}
            ctas={[
              { href: "/agent/new", label: needsClient ? "New client" : "New sale", Icon: Plus, active: false },
            ]}
            resolveContext={() => null}
            workspaceSlot={
              <div className="jh-rail-user">
                <img src="/welcome/tsp-mark.svg" width="27" alt="" />
                <span>
                  <strong>Sales Progressor</strong>
                  <small>{agency}</small>
                </span>
              </div>
            }
            searchSlot={
              sold ? (
                <button
                  className="jh-search"
                  onClick={() => {
                    setNavOpen(false);
                    openDialog("search");
                  }}
                >
                  <MagnifyingGlass size={18} />
                  Search…
                </button>
              ) : null
            }
            accountSlot={
              <button
                className="jh-rail-user"
                aria-label="My account"
                onClick={() => {
                  setNavOpen(false);
                  openDialog("account");
                }}
              >
                <ContactAvatar contact={{ name: identity.name }} identityRole="agent" size={30} />
                {labelled && (
                  <span>
                    <strong>{identity.name}</strong>
                    <small>{agency}</small>
                  </span>
                )}
              </button>
            }
            themeSlot={
              <button
                type="button"
                onClick={theme}
                aria-label="Switch theme"
                className={labelled ? "fgsh-theme-row" : "fgsh-item fgsh-rail-item"}
              >
                {dark ? <Sun size={18} /> : <Moon size={18} />}
                {labelled && <span>{dark ? "Light" : "Dark"} mode</span>}
              </button>
            }
          />
        </aside>
        <RailBackdrop open={navOpen} onClose={() => setNavOpen(false)} />
        <main className="agent-main-content fgsh-main" ref={scroll} inert={navOpen} data-dim={refreshing}>
          <div className="jh-wrap" key={view}>
            {sold ? fromSale() : empty()}
            <div className="jh-bottom">
              {view !== 0 ? (
                <button onClick={() => next(0)} className="jh-text">
                  <ArrowLeft size={16} />
                  Hub
                </button>
              ) : (
                <button className="jh-text" onClick={theme}>
                  {dark ? <Sun size={17} /> : <Moon size={17} />}
                  {dark ? "Light" : "Dark"} mode
                </button>
              )}
              <button className="jh-text" onClick={() => openDialog("account")}>
                <SlidersHorizontal size={16} />
                Preview options
              </button>
            </div>
          </div>
        </main>
        {correct && (
          <EditSale
            field={correct}
            draft={d}
            close={() => edit("")}
            save={(v) => {
              if (d[correct + "Email"] !== v[correct + "Email"] || d[correct] !== v[correct])
                record.invited[correct] = false;
              write(v);
              register("Contact updated", v[correct] || cap(correct), Users);
            }}
          />
        )}
        {clientRoles.includes(dialog) && (
          <Invite d={d} role={dialog} accept={() => invite(dialog)} org={org} agency={agency} close={close} />
        )}
        {dialog === "confirm" && chosen && (
          <HomePanel label="Confirm step" close={close}>
            <div className="jh-summary">
              <h3>{chosen.title}</h3>
              <p>
                {chosen.who} · {d.street}
              </p>
            </div>
            <p>Confirm this step as complete today? We’ll clear its reminder.</p>
            <div className="jh-dialog-actions">
              <button className="jh-text" onClick={close}>
                Cancel
              </button>
              <Button
                size="lg"
                variant="primary"
                onClick={() => {
                  confirm(chosen);
                  close();
                }}
              >
                Confirm
              </Button>
            </div>
          </HomePanel>
        )}
        {dialog === "note" && (
          <HomePanel label="New note" close={close}>
            <p>{d.street}</p>
            <textarea
              onChange={(e) => comment(e.target.value)}
              maxLength={500}
              value={note}
              aria-label="Note"
              placeholder="Add a note to this file…"
              rows={4}
            />
            <div className="jh-dialog-actions">
              <button className="jh-text" onClick={close}>
                Cancel
              </button>
              <Button
                variant="primary"
                size="lg"
                disabled={!note.trim()}
                onClick={() => {
                  register("Note added", note.trim(), NotePencil);
                  comment("");
                  close();
                }}
              >
                Save note
              </Button>
            </div>
          </HomePanel>
        )}
        {dialog === "search" && (
          <HomePanel label="Search" close={close}>
            <LabelInput
              type="search"
              fullWidth
              value={search}
              label="Property, contact or step"
              onChange={(e) => query(e.target.value)}
            />
            <div className="jh-menu">
              {found.map(([k, fn], i) => (
                <button key={i} onClick={fn}>
                  {k}
                  <CaretRight size={16} />
                </button>
              ))}
              {!found.length && <p>No matches. Try the street or the buyer’s name.</p>}
            </div>
          </HomePanel>
        )}
        {dialog === "plan" && (
          <HomePanel label="Follow-up settings" close={close}>
            {!logged ? (
              <p>Your agency director manages email settings. You can check and confirm reminders in your Hub.</p>
            ) : (
              <>
                <p>{agency}</p>
                <div className="jh-menu">
                  {sets(org).map(([Icon, n, detail], i) => (
                    <div key={i}>
                      <Icon size={19} />
                      <span>
                        <strong>{n}</strong>
                        <small>{detail}</small>
                      </span>
                      <small>{value & (1 << i) ? "On" : "Off"}</small>
                    </div>
                  ))}
                </div>
                <Button
                  variant="primary"
                  size="lg"
                  className="jh-primary"
                  onClick={() => {
                    record.view = "hub";
                    review();
                  }}
                >
                  Review choices
                </Button>
              </>
            )}
          </HomePanel>
        )}
        {(dialog === "account" || dialog === "more") && (
          <HomePanel label={dialog === "more" ? "Try a different sale" : "Preview options"} close={closePanel}>
            <p>
              {dialog === "more"
                ? "This walkthrough covers one sale. Trying another route replaces the current sample file."
                : "No emails, invitations or payments are sent. Refreshing clears this walkthrough."}
            </p>
            <div className="jh-menu">
              {sold && dialog !== "more" && (
                <button onClick={() => openDialog("more")}>
                  <ArrowUUpLeft size={19} />
                  Try the other sale route
                  <CaretRight size={16} />
                </button>
              )}
              {dialog === "more" && (
                <>
                  <button onClick={() => fork("memo")}>
                    <FileArrowUp size={19} />
                    Use a memorandum
                    <CaretRight size={16} />
                  </button>
                  <button onClick={() => fork("post")}>
                    <MapPinLine size={19} />
                    Start with a postcode
                    <CaretRight size={16} />
                  </button>
                </>
              )}
              {dialog !== "more" && (
                <>
                  {logged && (
                    <button
                      onClick={() => {
                        record.view = "hub";
                        review();
                      }}
                    >
                      <SlidersHorizontal size={19} />
                      Review choices
                      <CaretRight size={16} />
                    </button>
                  )}
                  <button onClick={theme}>
                    {dark ? <Sun size={19} /> : <Moon size={19} />}
                    {dark ? "Light mode" : "Dark mode"}
                  </button>
                  <button onClick={restartJourney}>
                    <ArrowCounterClockwise size={19} />
                    Restart from registration
                  </button>
                </>
              )}
            </div>
          </HomePanel>
        )}
      </div>,
      document.body,
    );
  }
  const previewDoc = {
    street: "14 Rose Lane",
    town: "Pinner",
    pc: "HA5 3QP",
    price: "625000",
    tenure: "Freehold",
    buyer: "Alex Taylor",
    seller: "Sam Morgan",
    bFirm: "Cedar Conveyancing",
    sFirm: "Maple Law",
    buyerEmail: "alex@example.com",
    sellerEmail: "sam@example.com",
  };
  const emptySale = {
    street: "",
    town: "",
    pc: "",
    price: "",
    tenure: "",
    buyer: "",
    seller: "",
    bFirm: "",
    sFirm: "",
  };
  const money = (value) => (value ? "£" + Number(value).toLocaleString("en-GB") : "");
  function FileFace({ src }) {
    return (
      <div className="document-face" aria-hidden="true">
        {src ? (
          <img src={src} draggable={false} alt="" />
        ) : (
          <div className="folio-plain">
            <FileText size={35} />
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
          </div>
        )}
      </div>
    );
  }
  function ReaderView({ job, cancel, finish, issue }) {
    const [label, show] = useState("Reading the memorandum"),
      [thumb, preview] = useState(job.sample ? "/welcome/rose-lane.jpg" : "");
    const mount = ref(null);
    layoutEffect(() => {
      const paper = mount.current;
      if (desk) {
        arrive(paper, 10, 9);
        motion(
          paper,
          [{ clipPath: "inset(0 round 8px)" }, { clipPath: "inset(22.61% 63.4% 61.966% 6.96% round 12px)" }],
          302,
          2120,
          "cubic-bezier(.55,.02,.24,1)",
        );
        return;
      }
      if (job.rect && !reduced()) {
        const a = job.rect,
          b = paper.getBoundingClientRect();
        motion(
          paper,
          [
            {
              opacity: 0.8,
              transform:
                "translate3d(" +
                (a.left - b.left) +
                "px," +
                (a.top - b.top) +
                "px,0) scale(" +
                a.width / b.width +
                ") rotate(-3deg)",
            },
            { opacity: 1, transform: "none" },
          ],
          535,
        );
      } else arrive(paper, 10, 9);
      note("post", 0, paper);
      const boot = performance.now(),
        abort = new AbortController(),
        signal = abort.signal;
      let timer = 0;
      const ended = () => {
        clearTimeout(timer);
        clearTimeout(timeout);
        abort.abort();
      };
      const timeout = setTimeout(() => {
        ended();
        issue("That file is taking too long to read. Try a clearer PDF, use the sample or enter the postcode.");
      }, 39000);
      const say = (text, n) => {
        if (!signal.aborted) show(text + (n > 0 ? " · " + n + "%" : ""));
      };
      async function open() {
        let result;
        try {
          result = { ...previewDoc };
        } catch (e) {
          if (signal.aborted) return;
          if (job.sample) result = { ...previewDoc };
          else {
            clearTimeout(timeout);
            issue(
              e.publicReason
                ? e.message
                : "We couldn’t read that file. Try an unlocked PDF, a clear photo or the postcode.",
            );
            return;
          }
        }
        if (signal.aborted) return;
        clearTimeout(timeout);
        const matched = plain(result.pc) === "HA53QP" && /^14 rose lane\b/i.test(result.street);
        if (job.sample)
          result = {
            ...previewDoc,
            ...result,
            buyerEmail: result.buyerEmail || previewDoc.buyerEmail,
            sellerEmail: result.sellerEmail || previewDoc.sellerEmail,
          };
        if (matched && /14 Rose Lane,? Pinner$/i.test(result.street)) {
          result.street = "14 Rose Lane";
          result.town = "Pinner";
        }
        const delay = Math.max(0, (reduced() ? 0 : 2120) - (performance.now() - boot));
        timer = setTimeout(() => {
          if (signal.aborted) return;
          note("ok");
          const prev = paper.getBoundingClientRect();
          const source =
            matched && job.sample
              ? {
                  left: prev.left + 0.0696 * prev.width,
                  top: prev.top + 0.2261 * prev.height,
                  width: prev.width * 0.2964,
                  height: prev.height * 0.15425,
                }
              : null;
          if (source)
            motion(
              paper,
              [{ clipPath: "inset(0 round 8px)" }, { clipPath: "inset(22.61% 63.4% 61.966% 6.96% round 12px)" }],
              302,
              0,
              "cubic-bezier(.55,.02,.24,1)",
            )?.finished.then(
              () => {},
              () => {},
            );
          else
            motion(
              paper,
              [
                { opacity: 1, transform: "none" },
                { opacity: 0, transform: "translateY(-14px) scale(.923)" },
              ],
              300,
              0,
              "ease-out",
            );
          timer = setTimeout(
            () =>
              finish(source, {
                ...result,
                photo: matched ? 0 : undefined,
                source: "memo",
                sample: job.sample,
                documentName: job.sample ? "14 Rose Lane.pdf" : job.file.name,
              }),
            reduced() ? 0 : 282,
          );
        }, delay);
      }
      open();
      return ended;
    }, []);
    return (
      <div className="scan-view">
        <div className="page-cradle">
          <div ref={mount} className="lift-page">
            <FileFace src={thumb} />
            <div className="light-sheet" />
            <b className="edge-glass" />
          </div>
        </div>
        <h1 className="scan-title" tabIndex={-1} role="status">
          {label}
        </h1>
        <p className="read-note">Nothing is sent to your clients.</p>
        <button className="back-entry" onClick={cancel}>
          Cancel
        </button>
      </div>
    );
  }
  function DataField({ name, title, draft, edit, placeholder }) {
    if (name === "tenure")
      return (
        <label className="j-select">
          <span>Tenure</span>
          <select
            aria-label="Tenure"
            required
            value={draft.tenure || ""}
            onChange={(e) => edit(name, e.target.value)}
          >
            <option value="">Choose</option>
            {tenures.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
          <CaretDown size={16} />
        </label>
      );
    const value = draft[name] || "",
      number = name === "price";
    return (
      <label className="correct-field">
        <input
          type={/Email/.test(name) ? "email" : /Phone/.test(name) ? "tel" : "text"}
          value={number && value ? money(value) : value}
          autoComplete="off"
          maxLength={number ? 13 : 120}
          inputMode={
            number ? "numeric" : name.includes("Email") ? "email" : name.includes("Phone") ? "tel" : "text"
          }
          placeholder={placeholder || " "}
          onChange={(e) =>
            edit(
              name,
              number
                ? e.target.value.replace(/\D/g, "").slice(0, 9)
                : name === "pc"
                  ? e.target.value.toUpperCase()
                  : e.target.value,
            )
          }
        />
        <span>{title}</span>
      </label>
    );
  }
  function ContactLine({ role, draft, correct }) {
    const who = draft[role],
      firm = draft[role === "buyer" ? "bFirm" : "sFirm"];
    return (
      <button className="new-contact" onClick={() => correct(role)}>
        {who ? (
          <ContactAvatar
            image={samplePortrait(draft, role)}
            identityRole={role}
            contact={{ name: who }}
            size={38}
          />
        ) : (
          <span className="blank-role">
            <UserPlus size={20} />
          </span>
        )}
        <span>
          {who ? (
            <>
              <strong>{who}</strong>
              <small>
                {role === "buyer" ? "Buyer" : "Seller"}
                {firm ? " · " + firm : ""}
              </small>
            </>
          ) : (
            <>
              <strong className="invite">Add {role}</strong>
              {firm && <small>{firm}</small>}
            </>
          )}
        </span>
        <CaretRight size={16} />
      </button>
    );
  }
  function EditSale({ draft, save, close, field }) {
    const dial = ref(null);
    const [value, change] = useState(draft),
      [error, setError] = useState("");
    const config = {
      price: [
        "Sale details",
        ["street", "Property address"],
        ["town", "Town"],
        ["pc", "Postcode"],
        ["price", "Agreed price"],
        ["tenure", "Tenure"],
      ],
      buyer: [
        "Buyer",
        ["buyer", "Buyer’s name"],
        ["buyerEmail", "Email"],
        ["buyerPhone", "Phone"],
        ["bFirm", "Solicitor firm"],
        ["bFirmEmail", "Solicitor’s email"],
      ],
      seller: [
        "Seller",
        ["seller", "Seller’s name"],
        ["sellerEmail", "Email"],
        ["sellerPhone", "Phone"],
        ["sFirm", "Solicitor firm"],
        ["sFirmEmail", "Solicitor’s email"],
      ],
    }[field];
    layoutEffect(() => {
      const el = dial.current;
      el.showModal();
      el.querySelector("h2").focus({ preventScroll: true });
      arrive(el, 0, 10);
      return () => el.close();
    }, []);
    return (
      <dialog
        className="exchange-terms file-correct"
        ref={dial}
        aria-labelledby="correction-title"
        onClick={(e) => {
          if (e.target === dial.current) close();
        }}
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
      >
        <form
          className="terms-inner"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const cleaned = trimmed(value);
            const issue = checkDetails(cleaned, field);
            if (issue) {
              setError(issue);
              return;
            }
            save(cleaned);
            close();
          }}
        >
          <div className="c-between">
            <h2 tabIndex={-1} id="correction-title">
              {config[0]}
            </h2>
            <Round label="Close" click={close}>
              <X size={18} />
            </Round>
          </div>
          {config.slice(1).map(([id, title]) => (
            <DataField
              key={id}
              name={id}
              title={title}
              draft={value}
              edit={(field, next) => change((v) => ({ ...v, [field]: next }))}
            />
          ))}
          {error && (
            <div className="j-warn" role="alert">
              {error}
            </div>
          )}
          <Button type="submit" size="lg" variant="primary">
            Done
          </Button>
        </form>
      </dialog>
    );
  }
  function DraftSale({ draft, write, back, another, to, record }) {
    const [field, correct] = useState(""),
      [problem, showProblem] = useState("");
    const source = draft.source === "memo";
    const method = draft.method || "";
    const desc = [draft.town, draft.pc].filter(Boolean).join(", ");
    const photo = draft.photo;
    const firstName = draft.buyer?.trim() ? firstOf(draft.buyer) : "";
    const label =
      firstName &&
      /^[A-Z][a-z]{1,14}$/.test(firstName) &&
      !["Mr", "Miss", "Mrs", "Dr", "Ms", "The"].includes(firstName)
        ? "How is " + firstName + " buying?"
        : "How is the buyer paying?";
    const update = (k, v) => {
      showProblem("");
      write({ ...draft, [k]: v });
    };
    return (
      <div className="new-sheet">
        <div className="new-title">
          <button className="back-entry" onClick={back}>
            <ArrowLeft size={16} />
            Back
          </button>
          <h1 tabIndex={-1}>New sale</h1>
          <span />
        </div>
        <div className="starter-card">
          <button className="new-property" onClick={() => correct("price")} aria-label="Edit property details">
            {photo !== undefined ? (
              <Picture index={photo} />
            ) : (
              <span className="no-picture">
                <HouseLine size={24} />
              </span>
            )}
            <span>
              <strong>{draft.street || "Add address"}</strong>
              <small>{desc || "Property details"}</small>
            </span>
            <PencilSimple size={18} />
          </button>
          {source ? (
            <div className="sale-facts">
              <button onClick={() => correct("price")}>
                <small>Agreed price</small>
                <strong>{money(draft.price) || "Add price"}</strong>
              </button>
              <button onClick={() => correct("price")}>
                <small>Tenure</small>
                <strong>{draft.tenure || "Add tenure"}</strong>
              </button>
            </div>
          ) : (
            <div className="manual-start">
              {photo === undefined && (
                <DataField name="street" title="Property address" {...{ draft }} edit={update} />
              )}
              <DataField name="price" title="Agreed price" {...{ draft }} edit={update} />
              <DataField name="tenure" title="Tenure" {...{ draft }} edit={update} />
            </div>
          )}
          <div className="record-parties">
            <ContactLine role="buyer" {...{ draft, correct }} />
            <ContactLine role="seller" {...{ draft, correct }} />
          </div>
          {source && (
            <div className="read-from">
              <FileText size={17} />
              <span>{draft.documentName}</span>
              <Tick size={17} />
            </div>
          )}
        </div>
        <section className="how-buy">
          <h2>{label}</h2>
          <GlassTabs
            value={method}
            aria-label={label}
            futureGlass
            className="segments"
            size="lg"
            options={[
              { label: "Mortgage", value: "mortgage" },
              { label: "Cash", value: "cash" },
              { label: "Cash from proceeds", value: "proceeds" },
            ]}
            onValueChange={(v) => {
              update("method", v);
              note("add");
            }}
          />
        </section>
        <p className="what-now" key={method} role="status">
          {method
            ? method === "mortgage"
              ? "We’ll include mortgage steps for this sale."
              : method === "cash"
                ? "We’ll leave out mortgage steps."
                : "We’ll leave out the mortgage and deposit steps."
            : source
              ? "Tap a detail above to check or change it."
              : "Add the details you know. You can come back to the rest."}
        </p>
        <div className="demo-stop j-step">
          {problem && (
            <div className="j-warn" role="alert">
              <WarningCircle size={17} />
              {problem}
            </div>
          )}
          <Button
            variant="primary"
            size="lg"
            className="big-action"
            onClick={() => {
              const v = trimmed(draft),
                err = ["price", "buyer", "seller"].find((k) => !!checkDetails(v, k));
              if (err) {
                showProblem(checkDetails(v, err));
                correct(err);
                return;
              }
              if (!method) {
                showProblem("Choose how the buyer is paying.");
                return;
              }
              write(v);
              note("settle");
              to("review");
            }}
          >
            Review sale <ArrowRight size={18} />
          </Button>
          <button className="back-entry" onClick={another}>
            {source ? "Use a postcode instead" : "Use a memorandum instead"}
            <CaretRight size={15} />
          </button>
        </div>
        {field && (
          <EditSale
            field={field}
            draft={draft}
            close={() => correct("")}
            save={(v) => {
              showProblem("");
              write({ ...v, photo: v.street === draft.street && v.pc === draft.pc ? draft.photo : undefined });
              note("ok");
            }}
          />
        )}
      </div>
    );
  }
  function Controls({ org, scenario, apply, close, restart, current, repeatExchange }) {
    const panel = ref(null);
    layoutEffect(() => {
      const m = panel.current;
      m.showModal();
      target("#settings-title").focus({ preventScroll: true });
      arrive(m);
      return () => m.close();
    }, []);
    return (
      <dialog
        id="settings"
        aria-labelledby="settings-title"
        ref={panel}
        onClick={(e) => {
          if (e.target === panel.current) close();
        }}
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
      >
        <div className="options-sheet">
          <div className="c-between">
            <h2 id="settings-title" tabIndex={-1}>
              Preview options
            </h2>
            <Round click={close} label="Close preview options" extra="dismiss">
              <X size={18} />
            </Round>
          </div>
          <small>Sample accounts only. Nothing is sent or saved to TSP.</small>
          <h3>{identity.role === "negotiator" ? "Agency negotiator" : "Set up as"}</h3>
          {identity.role !== "negotiator" && (
            <div className="option-set">
              {["Agency director", "Progression business owner"].map((name, j) => (
                <button key={j} aria-pressed={+org === j} onClick={() => apply(!!j, scenario)}>
                  {j ? <Briefcase size={19} /> : <Buildings size={19} />}
                  <span>
                    {name}
                    <small>{firmFor(!!j)}</small>
                  </span>
                  {+org === j && <Check weight="bold" />}
                </button>
              ))}
            </div>
          )}

          {current && identity.role !== "negotiator" && (
            <button className="repeat-scene" onClick={repeatExchange}>
              <ArrowCounterClockwise size={17} />
              Replay exchange
            </button>
          )}
          <h3>Try a different outcome</h3>
          <div className="option-set">
            {[
              ["normal", "Normal connection"],
              ["slow", "Slow connection"],
              ["letter", "Email preview fails once"],
              ["send", "Test email fails once"],
              ["save", "Saving choices fails once"],
              ["create", "Adding a sale fails once"],
            ]
              .filter(([k]) => identity.role !== "negotiator" || !["save", "letter", "send"].includes(k))
              .map(([key, name]) => (
                <button key={key} aria-pressed={scenario === key} onClick={() => apply(org, key)}>
                  <span>{name}</span>
                  {scenario === key && <Check weight="bold" />}
                </button>
              ))}
          </div>
          <div className="c-between settings-foot">
            <button className="reset-link" onClick={restartJourney}>
              <ArrowCounterClockwise size={17} />
              Start again
            </button>
            <Button size="lg" onClick={close}>
              Done
            </Button>
          </div>
        </div>
      </dialog>
    );
  }
  return {
    Registration,
    ClientSetup,
    CheckFile,
    SalesHome,
    ReaderView,
    DraftSale,
    Filing,
    Controls,
    previewDoc,
    emptySale,
    FileFace,
  };
}
