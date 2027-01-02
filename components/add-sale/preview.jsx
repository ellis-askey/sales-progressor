"use client";
import { DocumentViewer } from "@/components/ui/DocumentViewer";
import "./intake.css";
import { flushSync } from "react-dom";
import { revealTheme } from "@/components/ui/theme-reveal";
import { ScrollFade } from "@/components/ui/ScrollFade";
import { request, extractMemo, useDirectory } from "./gateway";
import { usePropertyIntel } from "@/lib/hooks/usePropertyIntel";
import { branch, invitees, reviewIssues, responsibility } from "./business";
import React, { useLayoutEffect, useState, useRef, useEffect } from "react";
import { Button } from "@/components/arc/button/button";
import { LabelInput } from "@/components/ui/LabelInput";
import { Checkbox } from "@/components/ui/Checkbox";
import { ContactAvatar } from "@/components/ui/Avatar";
import Segmented from "@/components/arc/segmented-control/segmented-control";
import { GlassTabs } from "@/components/futureglass/liquid-glass/glass-tabs";
import {
  CaretDown,
  Moon,
  Sun,
  FileText,
  UploadSimple,
  MapPin,
  HouseLine,
  Buildings,
  NotePencil,
  PencilSimple,
  Check,
  X,
  User,
  ArrowLeft,
  CaretLeft,
  CaretRight,
  Clock,
  Plus,
  WarningCircle,
  EnvelopeSimple,
  Scales,
  Bank,
  Users,
  Camera,
  FileMagnifyingGlass,
  ArrowsOutSimple,
  Briefcase,
  Trash,
  ArrowUUpLeft,
  FloppyDisk,
} from "@phosphor-icons/react";
import { useNotebook } from "./notebook";
import { Finish, Library, Leave } from "./finish";
import { Director, FINISH, QUICK } from "./score";
import { Facade, PlanIllustration, Discovery } from "./details";
import { StartTeam, ExtrasPanel, AgencyChoice } from "./arrangements";
import { PlanAction } from "./chain";
export {
  Portrait,
  SceneImage,
  Row,
  useFile,
  activeMotion,
  FieldBox,
  Fold,
  Toggle,
  Tick,
  Modal,
  show,
  ico,
  moveNext,
};
const blank = {
  id: "typed",
  street: "",
  town: "",
  pc: "",
  price: "",
  tenure: "",
  buyer: "",
  seller: "",
  buyerEmail: "",
  sellerEmail: "",
  bFirm: "",
  sFirm: "",
  photo: "",
};
const format = (v) =>
  v !== "" && v != null
    ? new Intl.NumberFormat("en-GB", {
        style: "currency",
        currency: "GBP",
        minimumFractionDigits: Number.isInteger(Number(v)) ? 0 : 2,
        maximumFractionDigits: 2,
      }).format(Number(v))
    : "Add price";
const place = (d) => [d.town, d.pc].filter(Boolean).join(", ");
const choices = ["Mortgage", "Cash", "Cash from a sale"];
const noMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const ico = (C, size = 20) => <C size={size} aria-hidden="true" />;
const km = (key) => (key.startsWith("buyer") ? "buyer" : key.startsWith("seller") ? "seller" : key);
const roleRows = roles;
const rowsOf = (d) => roleRows.filter((k) => d[k] || k === km(k));
const firm = firmKey;
const org = isOrg;
const addressToken = (d) => [d.street, d.town, d.pc].map((x) => x?.toLowerCase().replace(/[\s,]+/g, "")).join(".");
const moneyVal = (s) => {
  const n = String(s)
    .trim()
    .replace(/^(?:GBP|£)\s*/i, "");
  if (!n) return "";
  if (!/^(?:\d{1,10}|\d{1,3}(?:,\d{3}){1,3})(?:\.\d{1,2})?$/.test(n)) return null;
  const value = Number(n.replaceAll(",", ""));
  return value > 0 && value < 1e10 ? String(value) : null;
};
function Portrait({ d, k, size = 40 }) {
  if (!d[k]) return <span className="unknown">{ico(Plus, 18)}</span>;
  if (corporate(d, k)) return <span className="unknown">{ico(Buildings, 19)}</span>;
  return (
    <ContactAvatar
      size={size}
      identityRole={km(k)}
      contact={{ name: d[k], roleType: km(k) === "buyer" ? "purchaser" : "vendor" }}
    />
  );
}
function Company({ d }) {
  return (
    <div className="client-tag">
      {ico(Buildings, 18)}
      {d.agency}
    </div>
  );
}
function SceneImage({ d }) {
  return d.photo ? (
    <img className="photo" src={d.photo} alt="" fetchPriority="high" key={d.photo} />
  ) : (
    <Facade pc={d.pc} town={d.town} />
  );
}
function Artwork({ d, live }) {
  let pages = d.pages || [];
  return (
    <div id="artwork" aria-hidden="true">
      <div id="ground" />
      <div id="paper">
        <div className="leaf">
          <div id="spine" />
          {pages.length ? (
            pages.map((sheet, i) => (
              <img key={sheet.src.slice(-35) + i} className="sheet-print" data-page={i} src={sheet.src} alt="" />
            ))
          ) : (
            <div className="waiting-paper">
              <div className="paper-title">
                Memorandum
                <br />
                of sale
              </div>
              <div className="paper-lines">
                {[70, 115, 95, 0, 205, 140, 185, 170, 0, 134, 168, 125, 0, 165, 181, 145].map((w, i) => (
                  <i key={i} style={{ width: w }} />
                ))}
              </div>
            </div>
          )}
          {["street", "price", "tenure"].map((k) => (
            <div id={"capture-" + k} key={k} className="lift-out" />
          ))}
          <div id="impression" />
          <div id="lenswash" />
          <div id="loupe">
            <img alt="" />
          </div>
          <div id="ripple" />
          <div id="foil" />
          {rowsOf(d).map((key) => (
            <div key={key} className="lift-out" id={"cut-" + key} />
          ))}
        </div>
      </div>
      <div id="stock" />
      <div id="print">
        <div className="matt">
          <SceneImage d={live} />
          {d.photo && live.photo === d.photo && d.refs?.photo && pages[0] && (
            <img id="photograph" src={pages[0].src} alt="" />
          )}
        </div>
        <span id="reflection" />
      </div>
      {["street", "price", "tenure"].map((k) => (
        <span key={k} className="printed" id={"move-" + k}>
          {k === "street"
            ? d.street
            : k === "price"
              ? d.price
                ? format(d.price)
                : ""
              : d.share
                ? "Share of freehold"
                : d.tenure}
        </span>
      ))}
      {rowsOf(d)
        .filter((k) => d[k])
        .map((k) => (
          <div id={k + "-pass"} className="person-motion" key={k}>
            <div className="mini">
              <Portrait d={d} k={k} />
            </div>
            <span>{d[k]}</span>
          </div>
        ))}
      <div id="caustic" />
      <div id="current">
        <div className="prism" />
        <div id="optic-rim" />
        <canvas />
        <img src="/welcome/2-0.png" alt="" />
      </div>
    </div>
  );
}
function Row({ label, Icon, onClick, hint, selected }) {
  return (
    <button type="button" className="row" onClick={onClick}>
      {ico(Icon, 21)}
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
      {selected != null ? (selected ? ico(Check, 20) : null) : ico(CaretRight, 16)}
    </button>
  );
}
function Modal({ title, children, close, wide = false, sub = null, locked = false, portalRef, status }) {
  const heading = React.useId();
  const ownDialog = useRef(null);
  const dlg = portalRef || ownDialog;
  useLayoutEffect(() => {
    const n = dlg.current;
    const vv = window.visualViewport;
    const position = () => {
      if (!vv) return;
      n.style.setProperty("--sale-available", Math.max(160,vv.height-20)+"px");
      const keyboard = window.innerHeight-vv.height>100;
      n.toggleAttribute("data-keyboard",keyboard);
      n.style.setProperty("--sale-keyboard-y",vv.offsetTop+10+"px");
      if(keyboard && n.contains(document.activeElement)) document.activeElement.scrollIntoView({block:"nearest"});
    };
    n.showModal();
    n.querySelector("h2")?.focus({ preventScroll: true });
    position();
    vv?.addEventListener("resize",position);
    vv?.addEventListener("scroll",position);
    return () => {
      vv?.removeEventListener("resize",position);
      vv?.removeEventListener("scroll",position);
      n.close();
    };
  }, []);
  return (
    <dialog
      ref={dlg}
      aria-labelledby={heading}
      className={wide ? "sheet wide" : "sheet"}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === dlg.current) close();
      }}
    >
      <div className="sheetbody">
        <header>
          <div>
            <h2 tabIndex={-1} id={heading}>
              {title}
            </h2>
            {sub && <p>{sub}</p>}
          </div>
          {status && <span className="sale-saved" role="status">{ico(Check,16)} {status}</span>}
          {!locked && (
            <button type="button" className="agent-icon-btn agent-icon-btn-md fgsh-tbx-refresh sale-icon" aria-label="Close" onClick={close}>
              {ico(X, 20)}
            </button>
          )}
        </header>
        {children}
      </div>
    </dialog>
  );
}
const asText = (d, k) =>
  k === "price" && d.price ? format(d.price) : k === "tenure" && d.share ? "Share of freehold" : d[k];
const changed = (d, s, k) => asText(d, k) !== asText(s, k);
const fact = (d, s, k) =>
  changed(d, s, k)
    ? "Edited here"
    : d.checks?.includes(k)
      ? "Please check"
      : s.checks?.includes(k)
        ? "Checked"
        : s.refs?.[k]
          ? "From the memorandum"
          : s.id === "lookup" && s[k]
            ? "Address search"
            : s[k]
              ? "Entered here"
              : "Not supplied";
function Mark({ r }) {
  if (!r?.h) return null;
  return (
    <span
      key={[r.x, r.y].join()}
      className="flagged"
      style={{
        left: Math.max(6e-3, r.x - 0.01) * 100 + "%",
        top: (r.y - 6e-3) * 100 + "%",
        width: Math.min(0.99 - r.x, r.w + 0.02) * 100 + "%",
        height: (r.h + 0.014) * 100 + "%",
      }}
    />
  );
}
function Print({ source, field, index = 0 }) {
  let page = source.pages?.[index],
    r = source.refs?.[field];
  if (!page) return null;
  return (
    <div className="source-page" key={index} style={{ aspectRatio: page.w + "/" + page.h }}>
      <img draggable={false} src={page.src} alt={"Memorandum, page " + (index + 1)} />
      {r?.p === index && <Mark r={r} />}
    </div>
  );
}
function Reader({ source, keyAt, close, book, memo }) {
  return (
    <Modal title={source.file || "Memorandum of sale"} close={close} wide>
      <DocumentViewer file={source.memo || memo || {name:source.file}} read={book.read} pages={source.pages.length}
        initial={source.refs?.[keyAt]?.p || 0}
        renderPage={index => <Print source={source} field={keyAt} index={index} />} />
    </Modal>
  );
}
function Compare({ s, d, k, view }) {
  const r = s.refs?.[k],
    page = s.pages?.[r?.p || 0];
  if (!s.file || !page) return null;
  const full = r?.w || 1,
    f = Math.min(2.9, 1 / (full + 0.09)),
    a = Math.min(1 - 1 / f, Math.max(0, (r?.x || 0) + full / 2 - 0.5 / f));
  const cy = r ? r.y + r.h / 2 : 0.5;
  return (
    <button type="button" className="compare" onClick={view}>
      {r && (
        <span className="srcbar">
          <span>
            {ico(FileText, 16)}Page {r.p + 1}
          </span>
          <b>{fact(d, s, k)}</b>
          {ico(ArrowsOutSimple, 16)}
        </span>
      )}
      {r?.h > 0 ? (
        <div className="snippet">
          <div
            style={{
              position: "absolute",
              width: 100 * f + "%",
              top: "50%",
              left: -a * f * 100 + "%",
              transform: "translateY(" + -100 * cy + "%)",
            }}
          >
            <Print source={s} field={k} index={r.p} />
          </div>
        </div>
      ) : (
        <div className="no-snippet">
          <FileMagnifyingGlass size={21} />
          View memorandum {ico(ArrowsOutSimple, 15)}
        </div>
      )}
    </button>
  );
}
function displayPrice(value) {
  const raw = String(value ?? "").trim().replace(/^(?:GBP|£)\s*/i, "");
  if (!raw) return "";
  const [whole, ...fraction] = raw.split(".");
  return "£" + [whole.replace(/\B(?=(\d{3})+$)/g, ","), ...fraction].join(".");
}
function Input({ label, k, d, change, type = "text", focus, price = false }) {
  const f = useRef(null);
  const caret = useRef(null);
  useLayoutEffect(() => {
    if (caret.current === null) return;
    const input = f.current.querySelector("input");
    let pos = input.value.length;
    for (let remaining = caret.current; remaining > 0 && pos > 1;) {
      if (input.value[--pos] !== ",") remaining--;
    }
    input.setSelectionRange(pos, pos);
    caret.current = null;
  });
  useLayoutEffect(() => {
    const node = f.current?.querySelector("input");
    if (node) node.enterKeyHint = price ? "done" : "next";
  }, [price]);
  return (
    <div ref={f} onFocus={focus}>
      <LabelInput
        key={k}
        size="app"
        density="standard"
        fullWidth
        autoComplete={
          k === "pc" ? "postal-code" : k === "street" ? "address-line1" : k === "town" ? "address-level2" : "off"
        }
        type={type}
        name={k}
        inputMode={price ? "decimal" : void 0}
        label={label}
        value={price ? displayPrice(d[k]) : d[k] || ""}
        onChange={(e) => {
          let v = e.target.value;
          if (price) {
            const pos = e.target.selectionStart ?? v.length;
            const raw = v.trim().replace(/^(?:GBP|\u00a3)\s*/i, "");
            if (e.nativeEvent.inputType === "insertFromPaste" && raw.includes(",") && moneyVal(raw) === null) return;
            const clean = raw.replaceAll(",", "");
            if (!/^\d*(?:\.\d*)?$/.test(clean)) return;
            caret.current = v.slice(pos).replaceAll(",", "").length;
            change({ ...d, [k]: clean });
            return;
          }
          change({ ...d, [k]: k === "pc" ? v.toUpperCase().slice(0, 10) : v.slice(0, 130) });
        }}
      />
    </div>
  );
}
function Details({ d, setD, type, close, src, initial, book }) {
  const tenureGroup = useRef(null);
  const revealOptions = useRef(false);
  const [v, S] = useState(d),
    [msg, M] = useState(""),
    [field, H] = useState(initial || type),
    [compare, C] = useState(false);
  const person = roleRows.includes(type),
    role = km(type);
  useLayoutEffect(() => {
    if (!revealOptions.current) return;
    revealOptions.current = false;
    const group = tenureGroup.current;
    const scroller = group?.closest(".sale-property-scroll");
    if (!scroller) return;
    const hidden = group.getBoundingClientRect().bottom - scroller.getBoundingClientRect().bottom;
    if (hidden > 0) {
      scroller.scrollBy({
        top: hidden + 18,
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
    }
  }, [v.tenure, v.share]);
  const done = (e) => {
    e.preventDefault();
    const price = moneyVal(v.price);
    if (!person && v.street.trim().length < 3) {
      M("Add a street address with at least three characters.");
      return;
    }
    if (person && !v[type]?.trim()) {
      M("Enter a name or company.");
      return;
    }
    if (!person && v.pc?.trim() && !/^[A-Z]{1,2}\d[A-Z0-9]?\s*\d[A-Z]{2}$/i.test(v.pc.trim())) {
      M("Check the postcode or leave it blank for now.");
      H("pc");
      return;
    }
    if (!person && price === null) {
      M("Check the agreed price. Use a figure such as £415,000.00.");
      H("price");
      return;
    }
    const out = {
      ...v,
      managed: v.tenure === "Freehold" && v.managed,
      sharedOwnership: v.tenure === "Leasehold" && !v.share && v.sharedOwnership,
      price: person ? d.price : price,
      pc: v.pc
        .trim()
        .toUpperCase()
        .replace(/\s*(\d[A-Z]{2})$/, " $1"),
      street: v.street.trim(),
      town: v.town.trim(),
    };
    if (person) out[type] = out[type].trim();
    if (!person && d.street && addressToken(out) !== addressToken(d)) {
      out.photo = "";
      out.picture = null;
      out.photoBlob = null;
    }
    const corrected = person ? [type, type + "Email", firm(type)] : ["street", "price", "town", "pc", "tenure"];
    out.checks = v.checks?.filter((k) => !corrected.includes(k) || asText(d, k) === asText(out, k));
    setD(out);
    close();
  };
  useLayoutEffect(() => {
    if (compare || person || type === "manual") return;
    const node = document.querySelector('dialog input[name="' + field + '"]');
    if (node && initial !== "street") {
      node.focus({ preventScroll: true });
      node.select();
      requestAnimationFrame(() => node.scrollIntoView({ block: "nearest" }));
    }
  }, [compare]);
  if (compare) return <Reader book={book} memo={d.memo} source={src} keyAt={field} close={() => C(false)} />;
  return (
    <Modal
      title={
        person
          ? (role === "buyer" ? "Buyer" : "Seller") + (type.endsWith("2") ? " 2" : "") + " details"
          : "Property details"
      }
      close={close}
    >
      <ScrollFade className="sale-property-scroll">
      {type !== "manual" && <Compare s={src} k={field} d={v} view={() => C(true)} />}
      <form id="sale-property-form" onSubmit={done} className="edit fields" onKeyDown={moveNext}>
        {(person
          ? [
              [type, "Name or company"],
              [type + "Email", "Email"],
              [firm(type), "Solicitor firm"],
            ]
          : [
              ["street", "Street address"],
              ["town", "Town or city"],
              ["pc", "Postcode"],
              ["price", "Agreed price"],
            ]
        ).map(([key, l]) => (
          <Input
            key={key}
            k={key}
            d={v}
            label={l}
            change={(v2) => {
              S(v2);
              M("");
            }}
            price={key === "price"}
            type={key.endsWith("Email") ? "email" : "text"}
            focus={() => H(key)}
          />
        ))}
        {!person && (
          <div ref={tenureGroup} className="choice-group" onFocus={() => H("tenure")}>
            <label>Tenure</label>
            <GlassTabs
              futureGlass
              className="sale-tenure"
              size="lg"
              aria-label="Tenure"
              value={v.tenure}
              onValueChange={(x) => {
                revealOptions.current = true;
                S({ ...v, tenure: x, share: x === "Leasehold" && v.share });
              }}
              options={["Freehold", "Leasehold"].map((t) => ({ value: t, label: t }))}
            />
            {v.tenure === "Leasehold" && (
              <Toggle title="Share of freehold" value={v.share} on={(share) => {
                revealOptions.current = !share;
                S({ ...v, share });
              }} />
            )}
            {v.tenure === "Freehold" && (
              <Toggle title="Managed freehold" value={v.managed} on={(managed) => S({ ...v, managed })} />
            )}
            {v.tenure === "Leasehold" && !v.share && (
              <Toggle
                title="Shared ownership"
                value={v.sharedOwnership}
                on={(sharedOwnership) => S({ ...v, sharedOwnership })}
              />
            )}
          </div>
        )}
        {msg && (
          <div className="warn" role="alert">
            {msg}
          </div>
        )}
      </form>
      </ScrollFade>
      <Button form="sale-property-form" type="submit" size="lg">Done</Button>
    </Modal>
  );
}
import { Switch } from "@/components/futureglass/liquid-glass/controls/Switch";
import {
  fieldTitle,
  checkFile,
  checkPro,
  corporate,
  errorsFor,
  firmKey,
  ids,
  isOrg,
  memoFlags,
  milestones,
  peopleOf,
  personFields,
  proOf,
  roles,
  same,
  sideName,
  sides,
  trim,
  validateEmail,
  validatePhone,
} from "./file-model";
const office = React.createContext(null);
const useFile = () => React.useContext(office);
const activeMotion = () => !document.getElementById("tsp")?.hasAttribute("data-reduced");
function show(id, where = "nearest", eager = false) {
  const scroll = document.getElementById("scroller");
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const n = document.getElementById(id);
      if (!n || !scroll) return;
      const box = n.getBoundingClientRect(),
        win = scroll.getBoundingClientRect(),
        top = win.top + (innerWidth >= 900 ? 112 : id === "slot-buyer" || id === "slot-seller" ? 125 : 91);
      const offset =
        where === "start" || box.height > win.height - 128 || box.top < top
          ? box.top - top
          : Math.max(0, box.bottom - win.bottom + 24);
      if (Math.abs(offset) > 2)
        scroll.scrollBy({ top: offset, behavior: activeMotion() && !eager ? "smooth" : "instant" });
    }),
  );
}
const motion = ["#result .filedata", "#question", "#rail"];
function prepareFlip() {
  if (!activeMotion()) return;
  const items = motion
    .map((k) => document.querySelector(k))
    .filter((n) => n && n.clientWidth)
    .map((n) => [n, n.getBoundingClientRect()]);
  requestAnimationFrame(() => {
    for (const [el, a] of items) {
      if (!el.isConnected || !el.clientWidth) continue;
      const b = el.getBoundingClientRect();
      const scale = Math.min(1.12, Math.max(0.75, a.width / b.width));
      const dy = a.top - b.top,
        dx = a.left - b.left + (a.width - b.width) / 2;
      el.animate(
        [
          { transform: "translate3d(" + dx + "px," + dy + "px,0) scale(" + scale + ")", transformOrigin: "50% 0" },
          { transform: "none", transformOrigin: "50% 0" },
        ],
        { duration: 540, easing: "cubic-bezier(.21,.84,.21,1)" },
      );
    }
  });
}
function Fold({ open, children, cls = "" }) {
  const [alive, keep] = useState(open);
  useEffect(() => {
    if (open) {
      keep(true);
      return;
    }
    const id = setTimeout(() => keep(false), 310);
    return () => clearTimeout(id);
  }, [open]);
  return (
    <div className={"fold " + cls} data-show={!!open} inert={!open}>
      <div>{(open || alive) && children}</div>
    </div>
  );
}
function Tick({ size = 18 }) {
  return (
    <svg
      className="ptick"
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 22 22"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="11" cy="11" r="9" pathLength="1" />
      <path d="M6.9 11.1l2.7 2.7 5.7-6.1" pathLength="1" />
    </svg>
  );
}
function Toggle({ title, hint = null, value, on, disabled = false }) {
  return (
    <div className="option-line" data-disabled={disabled || void 0}>
      <span>
        {title}
        {hint && <small>{hint}</small>}
      </span>
      <Switch
        size="sm"
        color="#fc6c4d"
        label=""
        ariaLabel={title}
        disabled={disabled}
        checked={!!value}
        onChange={on}
      />
    </div>
  );
}
function FieldBox({
  label,
  on,
  value,
  kind = "text",
  name,
  msg = "",
  onFocus = null,
  auto = "off",
  decimal = false,
  errorId,
  maxLength = 138,
}) {
  const fieldRef = useRef(null),
    err = React.useId();
  useLayoutEffect(() => {
    const input = fieldRef.current?.querySelector("input");
    if (!input) return;
    input.enterKeyHint =
      name.endsWith("Query") || name === "pc"
        ? "search"
        : /(Phone|Fee)$/.test(name) || fieldRef.current.closest(".verify-form")
          ? "done"
          : "next";
    if (msg || errorId) {
      input.setAttribute("aria-invalid", "true");
      input.setAttribute("aria-describedby", errorId || err);
    } else {
      input.removeAttribute("aria-invalid");
      input.removeAttribute("aria-describedby");
    }
  }, [msg, name, errorId]);
  return (
    <div className="fieldbox" ref={fieldRef} onFocus={onFocus}>
      <LabelInput
        name={name}
        key={name}
        size="app"
        density="standard"
        fullWidth
        label={label}
        autoComplete={auto}
        value={value || ""}
        type={kind}
        inputMode={decimal ? "decimal" : kind === "tel" ? "tel" : kind === "email" ? "email" : void 0}
        onChange={(e) => on(e.target.value.slice(0, maxLength))}
      />
      {msg && (
        <p className="bad" role="alert" id={err}>
          {msg}
        </p>
      )}
    </div>
  );
}
function moveNext(e) {
  if (
    e.key !== "Enter" ||
    e.target.tagName !== "INPUT" ||
    !["tel", "text", "email", "search", "number"].includes(e.target.type) ||
    e.nativeEvent.isComposing
  )
    return;
  let els = Array.from(e.currentTarget.querySelectorAll("input")).filter(
    (t) =>
      !t.disabled && !t.closest("[inert]") && t.type !== "hidden" && t.type !== "checkbox" && t.offsetWidth > 1,
  );
  const next = els[els.indexOf(e.target) + 1];
  if (next) {
    e.preventDefault();
    next.focus();
  }
}
function Research() {
  const { d, config } = useFile();
  const [expanded, toggle] = useState(false);
  const { lookup: lookup2, clear, data, state, retry } = usePropertyIntel();
  useEffect(() => {
    if (d.pc && !config.canonical) lookup2({ postcode: d.pc, city: d.town, street: d.street });
    return clear;
  }, [d.pc, d.street, d.town]);
  if (!d.pc || state === "idle" || (!data && state === "success")) return null;
  return (
    <div className="research">
      <button
        type="button"
        className="research-toggle"
        aria-expanded={expanded}
        onClick={() => (state === "error" ? retry() : toggle(!expanded))}
      >
        {ico(Clock, 17)}Property history
        <span>
          {state === "loading"
            ? "Looking up…"
            : state === "error"
              ? "Retry"
              : data?.lastSold
                ? format(data.lastSold.price)
                : "View details"}
        </span>
        {ico(CaretDown, 16)}
      </button>
      <Fold open={expanded}>
        <div className="deeds">
          {data?.lastSold && (
            <p>
              Last sold for {format(data.lastSold.price)} on{" "}
              {new Date(data.lastSold.date).toLocaleDateString("en-GB")}
            </p>
          )}
          {data?.epc && <p>EPC rating {data.epc.rating}</p>}
          {data?.tenure && <p>Previously recorded as {data.tenure.value}</p>}
          {!data?.epc && !data?.tenure && !data?.lastSold && <p>No records found for this property.</p>}
        </div>
      </Fold>
    </div>
  );
}
function Search({ close, open, type, canonical }) {
  const errorId = React.useId();
  const [code, set] = useState(""),
    [lookup2, find] = useState(""),
    [failed, fail] = useState(false),
    [attempt, retry] = useState(0),
    [tried, T] = useState(false);
  const normalized = code.replace(/\s/g, "").toUpperCase();
  const full = /^[A-Z]{1,2}\d[A-Z0-9]?\d[A-Z]{2}$/.test(normalized);
  const [opts, results] = useState([]);
  useEffect(() => {
    find("");
    fail(false);
    results([]);
    if (!full) return;
    let live = true;
    const t = setTimeout(
      () =>
        (canonical
          ? Promise.resolve({ addresses: ["14 Rose Lane", "16 Rose Lane"] })
          : request("addresses", { q: normalized })
        )
          .then((r) => {
            if (live) results(r.addresses.map((item) => ({ ...(typeof item === "string" ? {street:item,town:""} : item), pc:postcode })));
          })
          .catch(() => { if(live) fail(true); })
          .finally(() => {
            if (live) find(normalized);
          }),
      300,
    );
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [normalized, attempt]);
  const ready = full && normalized === lookup2;
  const postcode = full ? normalized.replace(/(\d[A-Z]{2})$/, " $1") : "";
  const choose = (t, el) => {
    const from = el.querySelector(".find-picture")?.getBoundingClientRect();
    open({ ...blank, street: t.street, town: t.town, pc: t.pc, photo: "", id: "lookup" }, from);
  };
  return (
    <Modal title="Find the property" close={close}>
      <form
        className="finder-form"
        onSubmit={(e) => {
          e.preventDefault();
          T(true);
          if (full) e.currentTarget.querySelector("input").blur();
        }}
      >
        <div className="postcode-entry">
        <FieldBox
          label="Property postcode"
          errorId={tried && !full ? errorId : undefined}
          name="pc"
          auto="postal-code"
          value={code}
          on={(v) => {
            set(v.toUpperCase().slice(0, 10));
            T(false);
          }}
        />
        {!!code && (
          <button
            className="agent-icon-btn agent-icon-btn-sm wipe-search"
            onMouseDown={(e) => e.preventDefault()}
            type="button"
            aria-label="Clear postcode"
            onClick={(e) => {
              set("");
              T(false);
              e.currentTarget.form.querySelector("input")?.focus();
            }}
          >
            {ico(X, 16)}
          </button>
        )}
        </div>
      </form>
      <div className="finder-space" aria-live="polite">
        {full && !ready ? (
          <Discovery />
        ) : ready && !opts.length ? (
          <div className="empty-lookup" role="status">
            <div className="street-tile">
              <Facade pc={postcode} />
            </div>
            <strong>{postcode}</strong>
            {failed ? <><p>Address lookup is unavailable. You can still enter the address manually.</p><button className="textact" type="button" onClick={()=>retry(n=>n+1)}>Try again</button></> : <p>No addresses found. Check the postcode or enter the address manually.</p>}
          </div>
        ) : ready ? (
          <div key={lookup2} className="search-hit">
            <div className="lookup-title">
              <span>{opts.length === 1 ? "1 address" : `${opts.length} addresses`}</span>
            </div>
            <div className="findlist">
              {opts.map((t) => {
                return (
                  <button key={t.street} type="button" onClick={(e) => choose(t, e.currentTarget)}>
                    <span className="find-picture">
                      <Facade pc={t.pc} compact />
                    </span>
                    <span>
                      <strong>{t.street}</strong>
                      <small>{place(t)}</small>
                    </span>
                    {ico(CaretRight, 16)}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div id={errorId} className={tried ? "bad" : "lookup-prompt"} role={tried ? "alert" : undefined}>
            {tried ? "Enter a full postcode, such as HA5 3QP." : "Enter the full postcode to see matching addresses."}
          </div>
        )}
      </div>
      <div className="address-alternative">
        <Button type="button" variant="secondary" size="lg" onClick={() => type(postcode)}>
          {ico(NotePencil, 18)} Enter address manually
        </Button>
      </div>
    </Modal>
  );
}
function LivePlan({ d, fund }) {
  const groups = milestones(d, fund);
  const related = branch(d, "down")[0];
  if (related && fund !== "Cash from a sale")
    groups.splice(2, 0, ["chain", "Chain", ["Buyer’s related sale · " + (related.street || "Address to follow")]]);
  const onward = branch(d, "up")[0];
  if (onward)
    groups.splice(2, 0, [
      "onward",
      "Onward purchase",
      ["Seller’s purchase · " + (onward.street || "Address to follow")],
    ]);
  const {config} = useFile();
  const [expanded, toggle] = useState(!!(config.canonical && config.specimen?.plan));
  const steps = groups.reduce((n, row) => n + row[2].length, 0);
  const planRoot = useRef(null);
  const previous = useRef(null);
  const serial = groups.map((a) => a[1]).join("/");
  useLayoutEffect(() => {
    const root = planRoot.current;
    const old = previous.current;
    if (!root) return;
    previous.current = { serial, h: root.offsetHeight, w: root.offsetWidth, expanded };
    if (!old || old.serial === serial || old.w !== root.offsetWidth || old.expanded !== expanded || !activeMotion())
      return;
    const to = root.offsetHeight;
    if (Math.abs(old.h - to) > 1)
      root.animate([{ height: old.h + "px" }, { height: to + "px" }], {
        duration: 350,
        easing: "cubic-bezier(.19,.82,.2,1)",
      });
  }, [serial, expanded]);
  const pack = groups.find((row) => row[0] === "pack");
  const [kind, headline, description] =
    fund === "Mortgage"
      ? ["loan", "Mortgage", "We’ll track the application, valuation and offer."]
      : fund === "Cash"
        ? ["cash", "Cash purchase", "We’ll track proof of funds. No mortgage steps needed."]
        : [
            "linked",
            "Linked sale",
            related
              ? (related.street || "Address to follow") + " · Funds from this sale"
              : "The buyer needs their own sale to fund this one.",
          ];
  const note = d.sharedOwnership
    ? "We’ll check when the housing association sends the pack."
    : d.share
      ? "The lease still needs a management pack."
      : d.managed && d.tenure === "Freehold"
        ? "The estate management pack is included."
        : "From the initial request to receipt by the buyer’s solicitor.";
  return (
    <section className="living" aria-label="Sale plan">
      <button
        className="plan-head"
        type="button"
        onClick={() => toggle(!expanded)}
        aria-expanded={expanded}
        aria-controls="plan-detail"
      >
        <span>Sale plan</span>
        <span>
          <b key={steps}>{steps}</b> key steps {ico(CaretDown, 16)}
        </span>
      </button>
      <div ref={planRoot} className="plan-focus" data-pair={!!pack} aria-live="polite" aria-atomic="true">
        <div className="plan-feature" key={kind}>
          <PlanIllustration kind={kind} />
          <div>
            <strong>{headline}</strong>
            <p>
              {kind === "loan" ? (
                <>
                  We’ll track the <span>application,</span> <span>valuation</span> and <span>offer.</span>
                </>
              ) : (
                description
              )}
            </p>
            {kind === "linked" && <PlanAction />}
          </div>
        </div>
        {pack && (
          <div className="plan-extra">
            <div className="plan-feature" key={pack[1]}>
              <PlanIllustration kind="pack" />
              <div>
                <strong>{pack[1]}</strong>
                <p>{note}</p>
              </div>
            </div>
          </div>
        )}
      </div>
      <div id="plan-detail">
        <Fold open={expanded}>
          <div className="plan-detail-grid">
            {groups.map(([id, title, items], i) => (
              <div className="chapter" key={id + "-" + title} style={{ "--delay": 35 * i + "ms" }}>
                <h4>{title}</h4>
                {items.map((t, j) => (
                  <div key={t} style={{ "--beat": i * 32 + j * 35 + "ms" }}>
                    {id === "funds" && fund === "Cash from a sale" && related
                      ? "Linked to " + (related.street || "property awaiting details")
                      : t}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </Fold>
      </div>
    </section>
  );
}
function Funding({ d, onEdit, fund, setFund }) {
  const { working, patch, begin } = useFile();
  const buyers = peopleOf(d, "buyer").filter((k) => trim(d[k]));
  const multi = buyers.length > 1 || buyers.some((k) => !corporate(d, k) && /\s+(?:and|&)\s+/i.test(d[k]));
  const names = buyers.map((k) => trim(d[k]).split(/\s+/)[0]).join(" and ");
  const company = buyers.some((k) => corporate(d, k));
  const who = company ? "the company" : !names || names.length > 16 ? "the buyer" : names;
  const question = multi
    ? "How are " + (buyers.length === 2 && names.length < 24 && !company ? names : "the buyers") + " buying?"
    : "How is " + who + " buying?";
  const pick = (value) => {
    if (!working) begin();
    if (value !== "Mortgage" && d._edit === "buyerBroker") patch({ _edit: "" });
    setFund(value);
  };
  return (
    <section id="question">
      <h2 key={!!d.tenure ? "fund" : "tenure"}>{!d.tenure ? "What’s the tenure?" : question}</h2>
      {!d.tenure ? (
        <div className="tenure-now">
          <Segmented
            fullWidth
            label="Tenure"
            value=""
            onValueChange={(k) => onEdit("set", k)}
            options={["Freehold", "Leasehold"].map((label) => ({ label, value: label }))}
          />
        </div>
      ) : (
        <div className="fund-answers">
          <Segmented
            className="funding"
            value={fund}
            label="Purchase type"
            fullWidth
            options={choices.map((v) => ({ value: v, label: v }))}
            onValueChange={pick}
          />
          {!fund && <div className="help">This sets the steps we’ll track for this sale.</div>}
        </div>
      )}
    </section>
  );
}
function Confirmation({ d, patch, focus, edit, src, close }) {
  const flags = memoFlags(d);
  const [sel, S] = useState(focus);
  const k = flags.includes(sel) ? sel : flags[0];
  const [input, I] = useState(d[k] || "");
  const [issue, J] = useState("");
  useLayoutEffect(() => {
    I(d[k] || "");
    J("");
  }, [k]);
  if (!k) return null;
  const label = k === "price" ? "Agreed price (£)" : fieldTitle(k).replace(/^./, (s) => s.toUpperCase());
  return (
    <Modal title="Check against the memo" close={close}>
      <div className="verify" key={k}>
        <div className="verify-head" aria-live="polite">
          <b>{label}</b>
          <span>{flags.length} left</span>
        </div>
        <Compare d={d} s={src} k={k} view={() => edit("check-original", k)} />
        <form
          onSubmit={(e) => {
            e.preventDefault();
            let next = trim(input);
            if (k === "price") next = moneyVal(input);
            if (
              !next ||
              (k === "street" && next.length < 3) ||
              (k.endsWith("Email") && !validateEmail(next)) ||
              (k.endsWith("Phone") && !validatePhone(next)) ||
              (k === "pc" && !/^[A-Z]{1,2}\d[A-Z0-9]?\s*\d[A-Z]{2}$/i.test(next))
            ) {
              J("Check the " + label.toLowerCase() + ".");
              return;
            }
            if (k === "pc") next = next.toUpperCase().replace(/\s*(\d[A-Z]{2})$/, " $1");
            const data = { ...d, [k]: next, checks: flags.filter((x) => x !== k) };
            if (k === "tenure" && next === "Freehold") {
              data.share = false;
              data.sharedOwnership = false;
            }
            if (k === "tenure" && next === "Leasehold") data.managed = false;
            if (next !== d[k] && /^[bs]Firm(Phone|Email|Handler)?$/.test(k)) {
              const side = k.startsWith("b") ? "buyer" : "seller";
              const key = side + "Law";
              const previous = d[key];
              if (previous) {
                const revised = proOf({ ...data, [key]: void 0 }, side);
                data[key] = {
                  ...revised,
                  local: !revised?.matched,
                  referred: previous.referred && same(previous.name, revised?.name),
                  fee: same(previous.name, revised?.name) ? previous.fee : "",
                };
              }
            }
            if (next !== d[k] && /^(buyer|seller)[2-4]?Email$/.test(k)) data[k.replace("Email", "Invite")] = false;
            if (addressToken(data) !== addressToken(d)) {
              data.photo = "";
              data.photoBlob = null;
            }
            patch(data);
            if (flags.length === 1) close();
          }}
          className="verify-form"
        >
          {k === "tenure" ? (
            <Segmented
              label="Tenure"
              value={input}
              fullWidth
              options={["Leasehold", "Freehold"].map((t) => ({ label: t, value: t }))}
              onValueChange={I}
            />
          ) : (
            <FieldBox label={label} value={input} on={I} name={k} decimal={k === "price"} msg={issue} />
          )}
          <Button size="lg" type="submit">
            {ico(Check, 19)}
            {flags.length === 1 ? "Confirm" : "Confirm and continue"}
          </Button>
        </form>
        {flags.length > 1 && (
          <button className="plain" onClick={() => S(flags[(flags.indexOf(k) + 1) % flags.length])}>
            Check another field {ico(CaretRight, 15)}
          </button>
        )}
      </div>
    </Modal>
  );
}
function useDraft(k, initial, field = "person") {
  const { drafts, patch } = useFile();
  const [v, U] = useState(() => drafts.current[k]?.[field] ?? initial);
  return [
    v,
    (x) => {
      drafts.current[k] = { ...drafts.current[k], [field]: x };
      patch({});
      U(x);
    },
  ];
}
function ChangeActions({ onRemove, clearLabel = "Remove", onCancel, submit = "Done", disabled = false }) {
  return (
    <div className="bar-actions">
      {onRemove && (
        <button type="button" className="discard" aria-label={clearLabel} onClick={onRemove}>
          {ico(Trash, 19)}
        </button>
      )}
      <span />
      {onCancel && (
        <button type="button" className="plain" onClick={onCancel}>
          Cancel
        </button>
      )}
      <Button type="submit" disabled={disabled}>
        {submit}
      </Button>
    </div>
  );
}
function MiniIcon({ Icon, n = 20, tone = "" }) {
  return <span className={"medallion " + tone}>{ico(Icon, n)}</span>;
}
function PersonEdit({ side, k }) {
  const { d, patch, savePerson, remove, closePanel, edit, s, track, entry, out } = useFile();
  const [v, S] = useDraft(k, d);
  const [look, lookAt] = useState(k),
    [inspect, more] = useState(false),
    [tried, T] = useState(false);
  const change = (f, x) =>
    S({
      ...v,
      [k + f]: x,
      ...((f === "Email" && x !== v[k + "Email"]) || f === "Company" ? { [k + "Invite"]: false } : {}),
    });
  const co = corporate(v, k);
  const err = errorsFor({ ...d, ...Object.fromEntries(personFields.map((f) => [k + f, v[k + f]])) }, k);
  const isStored = peopleOf(d, side).includes(k);
  const emailOk = validateEmail(v[k + "Email"]) && !err.email;
  const bad = (f) => (tried || err[f]?.includes("already used") ? err[f] : "");
  const name = co ? "Company name" : "Full name";
  const details = (field, label, kind = "text", auto = "off") => (
    <FieldBox
      name={k + field}
      value={v[k + field]}
      label={label}
      kind={kind}
      auto={auto === "off" ? "off" : "section-" + k + " " + auto}
      on={(value) => {
        change(field, value);
        T(false);
      }}
      msg={bad(field.toLowerCase() || "name")}
      onFocus={() => {
        lookAt(k + field);
        track(k + field);
      }}
    />
  );
  return (
    <form
      className="inline-fields"
      noValidate
      onKeyDown={moveNext}
      onSubmit={(e) => {
        e.preventDefault();
        T(true);
        if (Object.keys(err).length) {
          const bad2 = Object.keys(err)[0];
          e.currentTarget
            .querySelector(
              'input[name="' + k + (bad2 === "name" ? "" : bad2 === "email" ? "Email" : "Phone") + '"]',
            )
            ?.focus();
          return;
        }
        savePerson(k, v, co, emailOk);
      }}
    >
      <Segmented
        fullWidth
        label={sideName(side) + " type"}
        value={co ? "company" : "person"}
        options={[
          { label: "Person", value: "person" },
          { label: "Company", value: "company" },
        ]}
        onValueChange={(x) => change("Company", x === "company")}
      />
      {s.file && s.refs?.[k] && (
        <div className="source-wrap">
          <button className="textact" type="button" aria-expanded={inspect} onClick={() => more(!inspect)}>
            {ico(FileText, 16)}Compare with memo {ico(CaretDown, 14)}
          </button>
          <Fold open={inspect}>
            <Compare s={s} k={s.refs?.[look] ? look : k} d={v} view={() => edit("original", look)} />
          </Fold>
        </div>
      )}
      {details("", name, "text", co ? "organization" : "name")}
      {co && (
        <div className="rep-block">
          <div className="rep-caption">
            {ico(User, 16)}
            <span>{trim(v[k]) ? "Contact at " + trim(v[k]) : "Company contact"}</span>
          </div>
          {details("Rep", "Representative’s name", "text", "name")}
        </div>
      )}
      {details("Email", co ? "Contact email" : "Email", "email", "email")}
      {details("Phone", co ? "Contact phone" : "Phone", "tel", "tel")}
      <Fold open={!!emailOk && !out && entry !== "client"} cls="invite-intent">
        <Toggle
          title="Invite to the portal"
          value={emailOk && v[k + "Invite"]}
          on={(x) => change("Invite", x)}
          hint={v[k + "Invite"] ? "You’ll review this before creating the sale." : null}
        />
      </Fold>
      <ChangeActions
        onRemove={isStored ? () => remove(k) : null}
        clearLabel={"Remove " + (d[k] || side)}
        onCancel={closePanel}
      />
    </form>
  );
}
function PersonRow({ side, k }) {
  const agencyInvite = useFile().entry !== "client";
  const { d, opened, open, track, out, drafts } = useFile();
  const co = corporate(d, k),
    expanded = k === opened,
    has = !!d[k],
    contact = [d[k + "Email"], d[k + "Phone"]].filter(Boolean);
  const unfinished = !expanded && drafts.current[k];
  const problem = Object.values(errorsFor(d, k))[0];
  const missing = has && !contact.length;
  const rep = co && d[k + "Rep"];
  const need =
    out &&
    missing &&
    !peopleOf(d, side).some((id) => validatePhone(d[id + "Phone"]) || validateEmail(d[id + "Email"]));
  return (
    <div id={"slot-" + k} className={"item person-row" + (expanded ? " is-editing" : "")}>
      <button
        className="slot"
        type="button"
        aria-expanded={expanded}
        onClick={() => open(k)}
        onFocus={() => track(k)}
        onPointerEnter={() => track(k)}
      >
        <div className="identity" key={String(d[k]) + co}>
          <Portrait d={d} k={k} />
        </div>
        <div className="summary">
          <strong>{has ? d[k] : unfinished?.person?.[k] || "Add " + side}</strong>
          {rep && (
            <span className="rep-person">
              {ico(User, 14)}
              {rep}
            </span>
          )}
          {unfinished ? (
            <small className="attention">Continue editing</small>
          ) : (
            has && (
              <small className={problem || need ? "attention" : missing ? "add-contact" : ""}>
                {problem || contact.join("  ·  ") || "Add phone or email"}
              </small>
            )
          )}
        </div>
        {!out && agencyInvite && d[k + "Invite"] && (
          <span aria-label="Portal invitation planned" className="invite-mark">
            {ico(EnvelopeSimple, 17)}
          </span>
        )}
        {ico(CaretDown, 16)}
      </button>
      <Fold open={expanded}>
        <PersonEdit side={side} k={k} />
      </Fold>
    </div>
  );
}
function ProForm({ side, broker, k }) {
  const { d, s, edit, open, savePro, closePanel, remove, track, agencyOnly } = useFile();
  const old = proOf(d, side, broker);
  const { book } = useFile();
  const [p, update] = useDraft(k, old || {}, "pro"),
    [search, searchFor] = useState(""),
    [tried, T] = useState(false);
  const [screen, to] = useDraft(
    k,
    old?.choices
      ? "choices"
      : old?.conflict
        ? "conflict"
        : old?.name
          ? old.handler
            ? "info"
            : old.firmId
              ? "person"
              : "new"
          : "search",
    "screen",
  );
  const [prevState, backup] = useState(null);
  const [showMemo, toggleMemo] = useState(false),
    [all, expandList] = useState(false);
  const fix = (part) => {
    update({ ...p, ...part });
    T(false);
  };
  const { list: firms, current: firm2, problem } = useDirectory(broker, search, p, book.config);
  const role = broker ? "Broker" : "Case handler";
  const forceNew = screen === "new";
  const reference = firmKey(side);
  const refName =
    p.conflict && s.refs?.[reference + "Phone"]
      ? reference + (p.conflict[1] !== p.phone ? "Phone" : "Email")
      : s.refs?.[reference + "Handler"]
        ? reference + "Handler"
        : reference;
  const showSource = !broker && s.file && s.refs?.[refName];
  const chooseFirm = (f) => {
    const linked = same(old?.name, f.name);
    update({ ...(linked && !old?.choices ? old : { name: f.name }), firmId: f.id });
    to(linked && old?.conflict ? "conflict" : "person");
    T(false);
    searchFor("");
  };
  const chooseHandler = (person) => {
    const [handler, phone, email, contactId] = person;
    update({
      ...p,
      handler,
      phone,
      email,
      contactId,
      firmId: firm2.id,
      matched: true,
      fromDirectory: true,
      local: false,
      conflict: null,
      choices: null,
    });
    to("info");
    T(false);
  };
  const conflictFields =
    screen === "conflict" && p.conflict
      ? [
          ["Phone", "phone", 1],
          ["Email", "email", 2],
        ].filter(([_, field, i]) => trim(p[field]).toLowerCase() !== trim(p.conflict[i]).toLowerCase())
      : [];
  const error = checkPro(p, broker);
  const visibleFirms = all || trim(search) || broker ? firms : firms.slice(0, 3);
  const goSearch = () => {
    expandList(false);
    backup({ p, screen });
    searchFor("");
    to("search");
    T(false);
  };
  const resolve = (saved) => {
    update({
      ...p,
      phone: saved ? p.conflict[1] : p.phone,
      email: saved ? p.conflict[2] : p.email,
      matched: saved,
      fromDirectory: saved,
      conflict: null,
      local: !saved,
    });
    to("info");
    T(false);
  };
  const fresh = () => {
    update({ name: trim(search), fresh: true });
    to("new");
    T(false);
  };
  const preferred = agencyOnly && firm2?.preferred;
  return (
    <form
      noValidate
      className="inline-fields pro-fields"
      onKeyDown={moveNext}
      onSubmit={(e) => {
        e.preventDefault();
        if (screen === "search") {
          if (firms.length === 1) chooseFirm(firms[0]);
          else if (!firms.length && trim(search)) fresh();
          return;
        }
        T(true);
        if (!error && ["info", "new"].includes(screen))
          savePro(k, {
            ...p,
            handler: trim(p.handler),
            name: trim(p.name),
            phone: trim(p.phone),
            email: trim(p.email),
            referred: agencyOnly && !!p.referred,
            fee: agencyOnly && p.referred ? p.fee : "",
          });
      }}
    >
      {showSource && (
        <div className="source-wrap">
          <button
            className="textact"
            type="button"
            aria-expanded={showMemo}
            onClick={() => {
              track(refName);
              toggleMemo(!showMemo);
            }}
          >
            {ico(FileText, 16)}Compare with memo {ico(CaretDown, 14)}
          </button>
          <Fold open={showMemo}>
            <Compare s={s} k={refName} d={d} view={() => edit("original", refName)} />
          </Fold>
        </div>
      )}
      {problem && <p role="alert">{problem}</p>}
      {screen === "choices" && (
        <>
          <b>Which firm is acting?</b>
          <p className="minor">The memorandum lists different firms for this side.</p>
          {old.choices.map((name) => (
            <button
              key={name}
              type="button"
              className="option-card"
              onClick={() => chooseFirm(firms.find((f) => same(f.name, name)) || { name, people: [] })}
            >
              {name}
              {ico(CaretRight, 17)}
            </button>
          ))}
          <button type="button" className="textact" onClick={goSearch}>
            Choose another firm
          </button>
        </>
      )}
      {screen === "conflict" && (
        <>
          <div className="difference">
            <span>
              {ico(WarningCircle, 18)}
              {conflictFields.length === 1 ? conflictFields[0][0] + " differs" : "The contact details differ"}
            </span>
            <p>Which details should this sale use for {p.handler}? The saved contact stays unchanged.</p>
          </div>
          <div className="compare-pair">
            {["Memorandum", "Saved contact"].map((label, j) => (
              <button key={label} type="button" onClick={() => resolve(j === 1)}>
                <span>
                  {label}
                  {ico(CaretRight, 14)}
                </span>
                {conflictFields.map(([name, k2, i]) => (
                  <strong key={name}>{j ? p.conflict[i] : p[k2]}</strong>
                ))}
              </button>
            ))}
          </div>
          {conflictFields.length === 1 && (
            <div className="consistent">
              <Tick size={16} />
              <span>{conflictFields[0][1] === "phone" ? p.email : p.phone} matches</span>
            </div>
          )}
          <button type="button" className="textact" onClick={goSearch}>
            Choose a different firm
          </button>
        </>
      )}
      {screen === "search" && (
        <>
          {prevState && (
            <button
              className="textact"
              type="button"
              onClick={() => {
                update(prevState.p);
                to(prevState.screen);
              }}
            >
              {ico(ArrowLeft, 15)}Back to {prevState.p.name}
            </button>
          )}
          <FieldBox
            label={broker ? "Search brokers" : "Search firms"}
            name={k + "Query"}
            value={search}
            on={searchFor}
          />
          <div className="lookup-list">
            {firms.length ? (
              visibleFirms.map((f) => (
                <button type="button" key={f.name} onClick={() => chooseFirm(f)}>
                  <MiniIcon Icon={broker ? Bank : Scales} n={17} />
                  <div className="summary">
                    <strong>{f.name}</strong>
                    <small>
                      {f.town}
                      {agencyOnly && f.preferred ? " · Preferred partner" : ""}
                    </small>
                  </div>
                  {ico(CaretRight, 15)}
                </button>
              ))
            ) : (
              <p className="minor">No matching firms.</p>
            )}
          </div>
          {visibleFirms.length < firms.length && (
            <button type="button" className="textact see-all" onClick={() => expandList(true)}>
              Show all {firms.length} firms {ico(CaretDown, 15)}
            </button>
          )}
          {!firms.some((f) => same(f.name, search)) && (
            <button className="textact" type="button" onClick={fresh}>
              {ico(Plus, 17)}
              {trim(search) ? "Add “" + trim(search) + "”" : "Add a new firm"}
            </button>
          )}
        </>
      )}
      {["person", "info", "new"].includes(screen) && (
        <>
          {forceNew && (!firm2 || p.fresh) ? (
            <FieldBox name={k + "Firm"} label="Firm name" value={p.name} on={(name) => fix({ name })} />
          ) : (
            <div className="change-firm">
              <span>
                <strong>{p.name}</strong>
                <small>{[firm2?.town, preferred ? "Preferred partner" : null].filter(Boolean).join(" · ")}</small>
              </span>
              <button type="button" onClick={goSearch}>
                Change
              </button>
            </div>
          )}
          {screen === "person" ? (
            <>
              <strong className="subheading">{broker ? "Choose a broker" : "Who’s handling the case?"}</strong>
              <div className="lookup-list">
                {firm2?.people.map((person) => (
                  <button key={person[0]} type="button" onClick={() => chooseHandler(person)}>
                    <ContactAvatar
                      contact={{ name: person[0], roleType: broker ? "broker" : "solicitor" }}
                      identityRole={broker ? "broker" : "solicitor"}
                      size={34}
                    />
                    <span className="summary">
                      <strong>{person[0]}</strong>
                      <small>{person[2]}</small>
                    </span>
                    {ico(CaretRight, 15)}
                  </button>
                ))}
              </div>
              <button
                className="textact"
                type="button"
                onClick={() => {
                  update({ name: p.name });
                  to("new");
                }}
              >
                {ico(Plus, 15)}Add a new {role.toLowerCase()}
              </button>
            </>
          ) : (
            <>
              {p.matched ? (
                <div className="verified-profile">
                  <ContactAvatar
                    contact={{ name: p.handler, roleType: broker ? "broker" : "solicitor" }}
                    identityRole={broker ? "broker" : "solicitor"}
                    size={38}
                  />
                  <span>
                    <b>
                      {p.handler} <Tick size={16} />
                    </b>
                    <small>{p.email}</small>
                    <small>{p.phone}</small>
                    <small className="contact-source">Saved contact</small>
                  </span>
                  <button
                    type="button"
                    aria-label="Edit for this sale"
                    onClick={() => fix({ matched: false, local: true, fromDirectory: false })}
                  >
                    {ico(PencilSimple, 17)}
                  </button>
                </div>
              ) : (
                <>
                  <FieldBox
                    name={k + "Handler"}
                    label={role + " name"}
                    value={p.handler}
                    on={(handler) => fix({ handler })}
                  />
                  <FieldBox
                    name={k + "Email"}
                    label="Email"
                    kind="email"
                    value={p.email}
                    on={(email) => fix({ email })}
                  />
                  <FieldBox
                    name={k + "Phone"}
                    label="Phone"
                    kind="tel"
                    value={p.phone}
                    on={(phone) => fix({ phone })}
                  />
                  {p.local && <p className="minor">Changes only apply to this sale.</p>}
                </>
              )}
              {firm2?.people.length > 0 && (
                <button type="button" className="textact" onClick={() => to("person")}>
                  {ico(Users, 16)}
                  {role === "Broker" ? "Choose another broker" : "Choose a different handler"}
                </button>
              )}
              {agencyOnly && (
                <div className="referral">
                  <Toggle
                    title="Our agency made the referral"
                    value={p.referred}
                    on={(v) => {
                      fix({ referred: v, fee: p.fee || firm2?.fee || "" });
                    }}
                  />
                  <Fold open={p.referred}>
                    <FieldBox
                      label="Referral fee (£)"
                      name={k + "Fee"}
                      value={p.fee}
                      decimal
                      on={(fee) => fix({ fee })}
                    />
                    {firm2?.fee && (
                      <p className="minor">
                        Usual fee for {firm2.name} · £{firm2.fee}
                      </p>
                    )}
                  </Fold>
                </div>
              )}
              {tried && error && (
                <p className="bad" role="alert">
                  {error}
                </p>
              )}
              <ChangeActions
                onCancel={closePanel}
                onRemove={old ? () => remove(k) : null}
                clearLabel={broker ? "Remove broker" : "No solicitor yet"}
                submit={old ? "Done" : broker ? "Use broker" : "Use solicitor"}
              />
            </>
          )}
        </>
      )}
      {["person", "conflict", "search", "choices"].includes(screen) && (
        <div className="bar-actions no-pro">
          <button type="button" onClick={() => (old ? remove(k) : closePanel())}>
            {broker ? "No broker" : "No solicitor yet"}
          </button>
          <span />
          <button type="button" onClick={closePanel}>
            Cancel
          </button>
        </div>
      )}
    </form>
  );
}
function ProRow({ side, broker = false }) {
  const { d, open, opened, track, agencyOnly, drafts } = useFile();
  const k = side + (broker ? "Broker" : "Law");
  const item = proOf(d, side, broker);
  const error = opened !== k && drafts.current[k] ? "Continue editing" : checkPro(item, broker);
  const role = broker ? (side === "buyer" ? "Mortgage broker" : "Onward broker") : "Solicitor";
  const expanded = opened === k;
  return (
    <div id={"slot-" + k} className={"item pro-row" + (expanded ? " is-editing" : "")}>
      <button
        className="slot"
        type="button"
        aria-expanded={expanded}
        onClick={() => open(k)}
        onPointerEnter={() => track(broker ? "" : firmKey(side))}
        onFocus={() => track(broker ? "" : firmKey(side))}
      >
        {item?.handler && !error ? (
          <div key={item.handler + item.matched} className={item.matched ? "matched" : "personalised"}>
            <ContactAvatar
              size={37}
              identityRole={broker ? "broker" : "solicitor"}
              contact={{ name: item.handler, roleType: broker ? "broker" : "solicitor" }}
            />
          </div>
        ) : (
          <MiniIcon Icon={broker ? Bank : Scales} tone={broker ? "broker" : "law"} />
        )}
        <div className="summary">
          {item ? (
            <>
              <div className="kicker">
                {role}
                {item.local ? " · This sale only" : !item.source && !item.matched ? " · New" : ""}
                {agencyOnly && item.referred ? " · Referred" : ""}
              </div>
              <strong>{item.name || "Add firm"}</strong>
              <small className={error ? "attention" : ""}>
                {error || item.handler}
                {!error && item.matched && (
                  <span className="known" aria-label="Saved contact">
                    <Tick size={15} />
                  </span>
                )}
              </small>
            </>
          ) : (
            <strong className={error ? "attention" : "unassigned"}>{error || "Add " + role.toLowerCase()}</strong>
          )}
        </div>
        {error && <span className="attention">{ico(WarningCircle, 18)}</span>}
        {ico(CaretDown, 16)}
      </button>
      <Fold open={expanded}>
        <ProForm side={side} broker={broker} k={k} />
      </Fold>
    </div>
  );
}
function Party({ side }) {
  const { d, open, opened, fund, patch, out, removed, undo, tucked, T, problems } = useFile();
  const collapsed = tucked[side] && !opened.startsWith(side);
  const error = problems.find((x) => x[0].startsWith(side));
  const small = peopleOf(d, side)
    .map((k) => d[k])
    .filter(Boolean)
    .join(", ");
  const here = peopleOf(d, side);
  const { drafts } = useFile();
  const unfinished = ids(side).filter((id) => !here.includes(id) && drafts.current[id]);
  const vacant = ids(side).find((k) => !here.includes(k) && !unfinished.includes(k));
  const adding = ids(side).includes(opened) && !here.includes(opened);
  const present = [...new Set([...here, ...unfinished, ...(adding ? [opened] : [])])];
  const showList = present.length ? present : [side];
  const has = here.some((k) => trim(d[k]) && (validateEmail(d[k + "Email"]) || validatePhone(d[k + "Phone"])));
  const received = d[side + "Received"];
  return (
    <section className={"party " + side} aria-label={sideName(side) + "s"}>
      <div className="sect-head">
        <h3>
          <button
            className="tuck"
            type="button"
            aria-expanded={!collapsed}
            disabled={opened.startsWith(side)}
            onClick={() => T((t) => ({ ...t, [side]: !collapsed }))}
          >
            {sideName(side)}
            {here.length > 1 ? "s" : ""}
            {ico(CaretDown, 16)}
          </button>
        </h3>
        {present.length > 0 && vacant && !adding ? (
          <button id={"add-" + side} className="textact" onClick={() => open(vacant)}>
            {ico(Plus, 15)}Add {side}
          </button>
        ) : here.length === 4 ? (
          <small>4 of 4</small>
        ) : null}
      </div>
      <div className="party-surface">
        <Fold open={!!collapsed}>
          <button
            type="button"
            className="a-split tucked-person"
            onClick={() => T((t) => ({ ...t, [side]: false }))}
          >
            <Portrait d={d} k={here[0] || side} size={35} />
            <span className="a-name">
              <strong>{small || "Add " + side}</strong>
              <small>{error ? error[1] : proOf(d, side)?.name || "No solicitor yet"}</small>
            </span>
            {error ? ico(WarningCircle, 18) : ico(CaretRight, 16)}
          </button>
        </Fold>
        <Fold open={!collapsed} cls="tuck-rest">
          {showList.map((k) => (
            <PersonRow key={k} k={k} side={side} />
          ))}
          {out && !has && !adding && !here.length && (
            <p className="needed">Include a phone number or email for handover.</p>
          )}
          <ProRow side={side} />
          <Fold cls="conditional" open={side === "buyer" ? fund === "Mortgage" : !!d.onward}>
            <ProRow side={side} broker />
          </Fold>
          {side === "seller" && (here.length > 0 || d.onward) && (
            <div className="onward">
              <Toggle
                title="Seller needs an onward mortgage"
                value={d.onward}
                on={(onward) => patch({ onward, ...(!onward && opened === "sellerBroker" ? { _edit: "" } : {}) })}
              />
            </div>
          )}
          {removed?.k?.startsWith(side) && (
            <div id={"undo-" + side} className="undo" role="status">
              <span>{removed.label} removed</span>
              <button className="textact" onClick={undo}>
                {ico(ArrowUUpLeft, 16)}Undo
              </button>
            </div>
          )}
          {(here.length > 0 || received || d.file) && (
            <div className="receipt">
              <Checkbox
                checked={!!received}
                onChange={(v) => patch({ [side + "Received"]: v })}
                label={
                  <span className="receipt-label">
                    Memo received by {here.length > 1 ? "the " + side + "s" : "the " + side}
                  </span>
                }
              />
            </div>
          )}
        </Fold>
      </div>
    </section>
  );
}
function Readiness() {
  const { d, edit, jump, out, problems, opened, open, closePanel, fund, patch, agencyOnly, entry } = useFile();
  const plan = responsibility(useFile());
  const inv = invitees(d);
  const [full, reveal] = useState(false);
  const emphasis = problems.length;
  const memoCount = problems.filter(([k]) => k.startsWith("verify:")).length;
  const others = emphasis - memoCount;
  const reason = memoCount
    ? memoCount +
      (memoCount === 1 ? " memo detail" : " memo details") +
      (others ? " · " + others + (others === 1 ? " other check" : " other checks") : "")
    : null;
  const list = peopleOf(d, "buyer").concat(peopleOf(d, "seller"));
  const nominees = list.filter((k) => d[k + "Invite"] && validateEmail(d[k + "Email"]));
  const agents = [
    "sellerLaw",
    "buyerLaw",
    ...(fund === "Mortgage" ? ["buyerBroker"] : []),
    ...(d.onward ? ["sellerBroker"] : []),
  ].filter((k) => d[k]?.referred);
  const review = () => {
    if (!full) setTimeout(() => show("end-note"), activeMotion() ? 379 : 0);
    reveal(!full);
  };
  return (
    <section className="ready" id="end-note">
      <button className="ready-head" onClick={review} aria-expanded={full}>
        <span className="medallion">{emphasis ? ico(FileMagnifyingGlass, 19) : <Tick size={23} />}</span>
        <span>
          <b>
            {emphasis
              ? emphasis === 1
                ? "One detail to check"
                : emphasis + " details to check"
              : out
                ? "Handover checks complete"
                : "Essential details checked"}
          </b>
          <small>
            {emphasis
              ? reason || (full ? "Select a detail to complete it" : problems[0][1])
              : [
                  list.length
                    ? list.length + " " + (list.length === 1 ? "person" : "people")
                    : "People can follow later",
                  sides.some((side) => proOf(d, side))
                    ? sides.filter((side) => proOf(d, side)).length +
                      " solicitor firm" +
                      (sides.filter((side) => proOf(d, side)).length === 1 ? "" : "s")
                    : list.length
                      ? "Solicitors can follow later"
                      : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
          </small>
        </span>
        {ico(CaretDown, 17)}
      </button>
      <Fold open={full}>
        <div className="read-details">
          {memoCount > 0 && (
            <button type="button" onClick={() => jump(problems.find(([k]) => k.startsWith("verify:"))[0])}>
              {ico(FileMagnifyingGlass, 17)}
              <span>
                Check {memoCount} {memoCount === 1 ? "detail" : "details"} against the memo
              </span>
              {ico(CaretRight, 16)}
            </button>
          )}
          {problems
            .filter(([k]) => !k.startsWith("verify:"))
            .map(([k, v], i) => (
              <button type="button" key={k + i} onClick={() => jump(k)}>
                {ico(WarningCircle, 16)}
                <span>{v}</span>
                {ico(CaretRight, 16)}
              </button>
            ))}
          {!emphasis && (
            <div>
              <span>Progression</span>
              <strong>{plan.display}</strong>
            </div>
          )}
          <div>
            <span>Property chain</span>
            <strong>
              {d.links?.length
                ? d.links.length + " linked"
                : d.ends?.up && d.ends?.down
                  ? "Chain free"
                  : "No links added"}
            </strong>
          </div>
          <div>
            <span>Agent invitations</span>
            <strong>{inv.map((n) => n.agent || n.email).join(", ") || "None selected"}</strong>
          </div>
          <div>
            <span>Memo received</span>
            <strong>
              {sides
                .filter((side) => d[side + "Received"])
                .map((side) => sideName(side))
                .join(" & ") || "Unconfirmed"}
            </strong>
          </div>
          {!out && entry !== "client" && (
            <div>
              <span>Portal invitations</span>
              <strong>{nominees.map((k) => d[k]).join(", ") || "None selected"}</strong>
            </div>
          )}
          {agencyOnly && (
            <div>
              <span>Referrals</span>
              <strong>
                {agents.map((k) => d[k].name + (d[k].fee ? " · " + format(d[k].fee) : "")).join(", ") || "None"}
              </strong>
            </div>
          )}
          {(out || entry === "client") && (
            <p className="hand-note">
              {ico(EnvelopeSimple, 17)}
              <span>
                The progressor’s introduction includes the portal link when available. Check who will receive it at
                review.
              </span>
            </p>
          )}
          <p className="minor">You’ll review recipients before creating the sale.</p>
        </div>
      </Fold>
    </section>
  );
}
function Work() {
  const { d, fund, edit, out, agencyOnly, entry, agency, problems, jump } = useFile();
  const next = problems.find(
    ([key, v]) =>
      !key.startsWith("verify:") &&
      key !== "fund" &&
      key !== "tenure" &&
      key !== "property" &&
      !v.startsWith("Finish editing"),
  );
  return (
    <div id="working">
      {fund && !!d.tenure && <LivePlan d={d} fund={fund} />}
      {out && !next && <div className="route-note">{ico(Briefcase, 17)} Preparing for handover</div>}
      {next && d.tenure && fund && (
        <button type="button" className="next-check" onClick={() => jump(next[0])}>
          {ico(out ? Briefcase : WarningCircle, 18)}
          <span>
            {out && /^(buyer|seller)/.test(next[0]) && <small>For handover</small>}
            {next[1]}
          </span>
          {ico(CaretRight, 15)}
        </button>
      )}
      <div className="setup-strip">
        <StartTeam />
      </div>
      <div className="sides">
        <Party side="buyer" />
        <Party side="seller" />
      </div>
      <ExtrasPanel />
      <Readiness />
      <div className="p4-clearance" />
    </div>
  );
}
function Caution() {
  const { d, edit } = useFile();
  const flags = memoFlags(d);
  return flags.length ? (
    <button type="button" className="verify-trigger" onClick={() => edit("verify", flags[0])}>
      {ico(FileMagnifyingGlass, 17)}Check {flags.length === 1 ? "one detail" : flags.length + " details"} against
      the memo {ico(CaretRight, 15)}
    </button>
  ) : null;
}
function ReadyHead({ d, has, working, go }) {
  return has && working ? (
    <button className="minifile" aria-label="Back to property" onClick={go}>
      <strong>{d.agency && d.id === "lookup" ? d.agency : "New sale"}</strong>
      <span className="mini-body">
        {d.photo ? <img alt="" src={d.photo} /> : <span>{ico(HouseLine, 18)}</span>}
        <span>
          {d.street || "New sale"}
          <small>{place(d)}</small>
        </span>
      </span>
    </button>
  ) : (
    <span>{has ? "New sale" : ""}</span>
  );
}
function File({
  book,
  night,
  changeTheme,
  reduced,
  quit,
  modal,
  d,
  source: s,
  edit,
  entry,
  agency,
  fund,
  setFund,
  busy,
  selectPicture,
  field,
  H,
  out,
  onData,
  profile,
  allowance,
  setOut,
  scene,
  changeClient,
}) {
  const [panel, P] = useState(book.loading?.panel || ""),
    [studio, openStudio] = useState(book.loading?.studio || "");
  const [tucked, T] = useState(book.loading?.tucked || {});
  const init = useRef(false);
  useLayoutEffect(() => {
    if (!book.loading) {
      P("");
      T({});
      openStudio("");
    }
  }, [s]);
  const toggle = (key, force = false) => {
    const closing = key === panel && !force;
    if (opened && !closing) patch({ _edit: "" });
    P(closing ? "" : key);
    position(
      () => {
        const id = document.getElementById(key);
        if (!id) return;
        if (force && document.activeElement !== document.body && !document.activeElement?.closest("#propertyTitle"))
          id.querySelector("button")?.focus({ preventScroll: true });
        if (
          force ||
          id.getBoundingClientRect().top > window.innerHeight * 0.31 ||
          id.getBoundingClientRect().top < 88
        )
          show(key, "start");
      },
      panel || closing ? 365 : 65,
    );
  };
  const working = !busy && (!s.file || d._started || !!fund);
  const opened = d._edit || "";
  const patch = (part) => onData((prev) => ({ ...prev, ...part }));
  const drafts = useRef(book.loading?.edits || {});
  const queued = useRef(0);
  const stopMove = () => {
    clearTimeout(queued.current);
    queued.current = 0;
  };
  useLayoutEffect(() => {
    if (!book.loading) drafts.current = {};
    return stopMove;
  }, [s]);
  useEffect(() => {
    const el = document.getElementById("scroller");
    el.addEventListener("wheel", stopMove, { passive: true });
    el.addEventListener("touchstart", stopMove, { passive: true });
    return () => {
      el.removeEventListener("wheel", stopMove);
      el.removeEventListener("touchstart", stopMove);
    };
  }, []);
  const position = (fn, ms = 0) => {
    stopMove();
    queued.current = window.setTimeout(fn, activeMotion() ? ms : 0);
  };
  const targetField = (k) => {
    const row = document.getElementById("slot-" + k);
    const target =
      row?.querySelector(".inline-fields input[aria-invalid=true]") ||
      row?.querySelector(".inline-fields input:not([type=checkbox]):not([disabled])") ||
      row?.querySelector(".inline-fields button:not([disabled])") ||
      row?.querySelector(".slot");
    target?.focus({ preventScroll: true });
  };
  const returned = (key, celebrate = true) => {
    position(() => {
      const row = document.getElementById("slot-" + key);
      const btn = row?.querySelector(".slot") || document.getElementById("add-" + km(key));
      btn?.focus({ preventScroll: true });
      if (row && celebrate && activeMotion()) {
        row.querySelector(".slot .summary")?.animate(
          [
            { opacity: 0.3, transform: "translateY(5px)", filter: "blur(2px)" },
            { opacity: 1, transform: "none", filter: "none" },
          ],
          { duration: 390, easing: "cubic-bezier(.17,.78,.28,1)" },
        );
        row
          .querySelector(".identity")
          ?.animate([{ scale: ".84" }, { scale: "1.06", offset: 0.47 }, { scale: "1" }], {
            duration: 400,
            easing: "ease-out",
          });
      }
      if (btn && btn.getBoundingClientRect().top < 85) show(row?.id || btn.id, "start");
    }, 16);
  };
  const closePanel = () => {
    delete drafts.current[opened];
    patch({ _edit: "" });
    returned(opened, false);
  };
  useEffect(() => {
    if (!opened || busy || book.overlay) return;
    const keydown = (e) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) {
        e.preventDefault();
        e.stopImmediatePropagation();
        patch({ _edit: "" });
        returned(opened, false);
      }
    };
    document.addEventListener("keydown", keydown, true);
    return () => document.removeEventListener("keydown", keydown, true);
  }, [opened, busy, book.overlay]);
  const track = (k) => H(k);
  const begin = (key = "") => {
    if (key) {
      T((t) => ({ ...t, [km(key)]: false }));
      P("");
    }
    if (!working) prepareFlip();
    patch({ _started: true, _edit: key });
    if (key) {
      if (document.querySelector(":focus-visible") || !document.activeElement?.closest(".slot") || !working)
        requestAnimationFrame(() => targetField(key));
      position(() => show("slot-" + key, "start"), !working ? 550 : opened ? 355 : 32);
    } else if (!working && innerWidth < 900) {
      position(() => show("question", "start"), 560);
    }
  };
  function open(k) {
    if (opened === k) {
      patch({ _edit: "" });
      return;
    }
    begin(k);
  }
  const savePerson = (key, v, co, valid) => {
    const p = {};
    for (const f of personFields) p[key + f] = trim(v[key + f]);
    p[key + "Company"] = co;
    p[key + "Invite"] = !!v[key + "Invite"] && valid;
    if (!co) p[key + "Rep"] = "";
    delete drafts.current[key];
    patch({ ...p, _edit: "", _removed: null, checks: d.checks?.filter((k) => !(k in p && d[k] !== p[k])) });
    track(key);
    returned(key);
  };
  const savePro = (k, p) => {
    const pre = firmKey(k);
    delete drafts.current[k];
    const update = { [k]: p, _edit: "", _removed: null };
    if (k.endsWith("Law")) {
      const before = proOf(d, km(k));
      const corrected = new Set();
      for (const [field2, key] of Object.entries({
        name: "",
        handler: "Handler",
        email: "Email",
        phone: "Phone",
      })) {
        if (
          trim(p[field2]) !== trim(before?.[field2]) ||
          (p.fromDirectory && trim(p[field2]) !== trim(d[pre + key]))
        ) {
          update[pre + key] = p[field2];
          corrected.add(pre + key);
        }
      }
      update.checks = d.checks?.filter((f) => !corrected.has(f));
    }
    patch(update);
    returned(k);
  };
  const remove = (k) => {
    const person = roles.includes(k);
    const wipe = person ? Object.fromEntries(personFields.map((f) => [k + f, void 0])) : { [k]: null };
    if (person && peopleOf(d, km(k)).length === 1) wipe[km(k) + "Received"] = false;
    const previous = Object.fromEntries(Object.keys(wipe).map((x) => [x, d[x]]));
    const restore =
      d.checks?.filter((f) => (person ? f in wipe : k.endsWith("Law") && f.startsWith(firmKey(k)))) || [];
    const label = person ? d[k] : d[k]?.name || d[firmKey(k)] || "Firm";
    delete drafts.current[k];
    patch({
      ...wipe,
      checks: d.checks?.filter((x) => !restore.includes(x)),
      _edit: "",
      _removed: { k, previous, label, restore },
    });
    position(() => {
      show("undo-" + km(k));
      document.querySelector("#undo-" + km(k) + " button")?.focus({ preventScroll: true });
    }, 24);
  };
  const undo = () => {
    if (!d._removed) return;
    const { previous, k, restore } = d._removed;
    patch({ ...previous, _removed: null, checks: [...(d.checks || []), ...restore] });
    returned(k);
  };
  const jump = (k) => {
    if (k === "price") {
      edit("property", "price");
      return;
    }
    if (k === "chain") {
      openStudio("list");
      return;
    }
    if (["fees", "team", "extra"].includes(k)) {
      toggle(k, true);
      return;
    }
    if (k.startsWith("verify:")) edit("verify", k.split(":")[1]);
    else if (k === "property" || k === "tenure") edit("property", k === "tenure" ? k : "street");
    else if (k === "fund") {
      if (!d.tenure) edit("property", "tenure");
      else {
        show("question", "start");
        document.querySelector("#question button")?.focus({ preventScroll: true });
      }
    } else if (k === opened) {
      show("slot-" + k, "start");
      targetField(k);
    } else open(k);
  };
  const problems = checkFile(d, fund, out);
  for (const id of Object.keys(drafts.current)) {
    if ((id === "buyerBroker" && fund !== "Mortgage") || (id === "sellerBroker" && !d.onward)) continue;
    if (!problems.some((pair) => pair[0] === id))
      problems.push([
        id,
        "Finish editing " +
          (id.endsWith("Law")
            ? "the " + km(id) + "’s solicitor"
            : id.endsWith("Broker")
              ? "the " + km(id) + "’s broker"
              : d[id] || "the new " + km(id)),
      ]);
  }
  const advanced = {
    profile,
    allowance,
    setOut,
    scene,
    changeClient,
    selectPicture,
    panel,
    toggle,
    studio,
    openStudio,
    tucked,
    T,
  };
  const ctx = {
    ...advanced,
    book,
    config: book.config,
    night,
    changeTheme,
    reduced,
    quit,
    modal,
    working,
    d,
    s,
    fund,
    edit,
    entry,
    agency,
    begin,
    patch,
    open,
    opened,
    track,
    out,
    agencyOnly: entry !== "client",
    closePanel,
    savePerson,
    savePro,
    remove,
    removed: d._removed,
    undo,
    jump,
    problems,
    drafts,
  };
  problems.push(...reviewIssues(ctx));
  const ref = s.refs?.[field];
  const crowded = rowsOf(d).length > 4;
  const preview = rowsOf(d).filter((k) => !crowded || k === km(k));
  const additional = (k) => (crowded ? peopleOf(d, km(k)).filter((key) => key !== k) : []);
  const highlight = (k) => ({
    onPointerEnter: () => {
      if (!busy) H(k);
    },
    onFocus: () => H(k),
    onBlur: () => H(""),
    onPointerLeave: () => H(""),
  });
  const concern = (k) => memoFlags(d).includes(k);
  const flag = (k) => (concern(k) ? <span className="flag-dot" aria-label="Needs checking" /> : null);
  const original = s.file && (
    <button id="rail" onClick={() => edit("original", field)}>
      <div id="railtarget">
        <Print source={s} field={field} index={ref?.p || 0} />
      </div>
      <span>
        {ico(ArrowsOutSimple, 16)}
        {field ? fact(d, s, field) : "View original"}
        {s.pages?.length > 1 ? " · " + (1 + (ref?.p || 0)) + " of " + s.pages.length : ""}
      </span>
    </button>
  );
  return (
    <office.Provider value={ctx}>
      <section data-working={working || void 0} id="result" aria-label="Property file" inert={busy}>
        {!working && original}
        <div className="fileStack">
          <div className="property-dock">
            <div className="filedata">
              <div id="cover" className={d.photo ? "" : "unpictured"}>
                <div id="still" className={d.photo !== s.photo ? "new-photo" : ""} key={d.photo || d.pc}>
                  <SceneImage d={d} />
                </div>
                <div id="edgeLight" />
                <div id="coverInk">
                  <div className="photoBar">
                    {s.file ? (
                      <button id="original" onClick={() => edit("original", "")}>
                        {ico(FileText, 16)}Memorandum
                      </button>
                    ) : (
                      <span />
                    )}
                    <div className="photoTools">
                      <button
                        className="round edit-prop"
                        aria-label={d.photo ? "Change property photo" : "Add property photo"}
                        onClick={selectPicture}
                      >
                        {ico(Camera, 18)}
                      </button>
                      <button
                        className="round edit-prop"
                        aria-label="Edit property details"
                        onClick={() => edit("property", "street")}
                      >
                        {ico(PencilSimple, 17)}
                      </button>
                    </div>
                  </div>
                  <div className="address">
                    {entry === "client" && <Company d={agency} />}
                    <h1 tabIndex={-1} id="propertyTitle">
                      <button type="button" {...highlight("street")} onClick={() => edit("property", "street")}>
                        {d.street || "Check the address"}
                      </button>
                    </h1>
                    <button
                      type="button"
                      className="place"
                      {...highlight("pc")}
                      onClick={() => edit("property", "pc")}
                    >
                      {place(d) || "Add a postcode"} {flag("street") || flag("pc") || flag("town")}
                    </button>
                  </div>
                </div>
              </div>
              <div id="money">
                {["price", "tenure"].map((k, i) => (
                  <button key={k} {...highlight(k)} onClick={() => edit("property", k)}>
                    <span>
                      {i ? "Tenure" : "Agreed price"} {flag(k)}
                    </span>
                    <b className={!d[k] ? "missing" : ""}>
                      {!i ? format(d.price) : d.share ? "Share of freehold" : d.tenure || "Add tenure"}
                    </b>
                  </button>
                ))}
              </div>
              {!working && (
                <div className="contacts">
                  {preview.map((k) => (
                    <button id={k} key={k} {...highlight(k)} onClick={() => open(k)}>
                      <div className="identity">
                        <span className="refraction" />
                        <Portrait d={d} k={k} />
                        {additional(k).length > 0 && <span className="count-peers">+{additional(k).length}</span>}
                      </div>
                      <div className="who">
                        <div className="rolename">
                          <strong className={!d[k] ? "missing" : ""}>{d[k] || "Add " + km(k)}</strong>
                          <span>{d[k] && (km(k) === "seller" ? "Seller" : "Buyer")}</span>
                          {flag(k)}
                        </div>
                        <small>
                          {additional(k).length > 0
                            ? additional(k)
                                .map((x) => d[x])
                                .join(", ")
                            : d[k + "Email"] ||
                              d[k + "Phone"] ||
                              proOf(d, km(k))?.name ||
                              (d[k] ? "Add contact details" : "")}
                        </small>
                      </div>
                      {ico(CaretRight, 16)}
                    </button>
                  ))}
                </div>
              )}
              <Caution />
              {working && d.tenure === "Leasehold" && !d.sharedOwnership && (
                <div className="inline-tenure">
                  <Toggle title="Share of freehold" value={d.share} on={(share) => patch({ share })} />
                </div>
              )}
              {working && <Research />}
            </div>
            {working && original}
          </div>
          <div className="work-dock">
            <Funding d={d} onEdit={edit} fund={fund} setFund={setFund} />
            {working && <Work />}
          </div>
        </div>
      </section>
      {!busy && <Finish />}
    </office.Provider>
  );
}
function Entry({ book, go, open, source, entry, upload, agency }) {
  const ordinary = entry !== "welcome";
  return (
    <section id="home" className={ordinary ? "other" : ""}>
      <button id="heroTarget" aria-label="Upload memorandum of sale" onClick={upload} />
      <div id="introText">
        {entry === "client" && (
          <button className="org" onClick={() => open("agency")}>
            <Company d={agency} />
            {ico(PencilSimple, 15)}
          </button>
        )}
        <h1>
          {ordinary ? (
            entry === "client" ? (
              "Add a client sale"
            ) : (
              "Add a sale"
            )
          ) : (
            <>
              Let’s get your first
              <br />
              sale moving
            </>
          )}
          <i>.</i>
        </h1>
        <p>
          {entry === "client" && !agency.rate
            ? "This client needs an agreed fee in Clients. You can still prepare a draft."
            : "Upload a memorandum of sale and we’ll fill in the details for you."}
        </p>
        <div className="entryActs">
          <Button size="lg" onClick={upload}>
            {ico(UploadSimple, 21)}Upload memorandum of sale
          </Button>
          <div className="split">
            <button type="button" onClick={() => open("post")}>
              {ico(MapPin, 19)}Use postcode
            </button>
            <div />
            <button type="button" onClick={() => open("manual")}>
              {ico(NotePencil, 17)}Enter manually
            </button>
          </div>
        </div>
        <Library book={book} />
      </div>
    </section>
  );
}
export default function Sale({ config }) {
  const [entry, E] = useState(config.entry),
    [night, N] = useState(config.dark);
  const [agency, Agency] = useState(config.clients.find((x) => x.id === config.agencyId) || config.clients[0]);
  const [field, Field] = useState(""),
    [target, Target] = useState("street");
  useEffect(()=>{
    Agency(current=>config.clients.find(x=>x.id===current?.id) || current);
  },[config.clients]);
  const [outsource, Out] = useState(config.defaultProgressedBy === "progressor" && config.firms.length > 0);
  const profile = config.profile,
    allowance = config.allowance,
    review = false,
    speed = 1,
    timing = "auto";
  const [, O] = useState(false),
    [, P] = useState(0),
    R = () => {};
  const empty = {
    ...blank,
    provider: config.firms.length === 1 ? config.firms[0].id : "",
    basis: "fixed",
    vat: "plus",
  };
  const receiptDefaults = (v) =>
    v.file ? { ...empty, buyerReceived: true, sellerReceived: true, ...v } : { ...empty, ...v };
  const [data, D] = useState(() => receiptDefaults(empty)),
    [source, V] = useState(empty);
  const [mode, M] = useState("home"),
    [modal, U] = useState(""),
    [fund, F] = useState(""),
    [addr, A] = useState(blank);
  const [clean, Clean] = useState(false);
  const restart = useRef(null);
  const guard = (fn) => {
    if (mode === "file" && !book.m.done) {
      restart.current = fn;
      U("back");
    } else fn();
  };
  const restartNow = () => {
    const fn = restart.current;
    restart.current = null;
    if (fn) fn();
    else reset();
  };
  const recent = useRef(false),
    [brief, B] = useState(timing === "quick" || (timing === "auto" && entry !== "welcome"));
  const total = brief ? QUICK : FINISH;
  const [err, fail] = useState(""),
    [readMsg, msg] = useState(""),
    [drag, G] = useState(false),
    [reduced, H] = useState(noMotion.matches),
    [notice, Z] = useState("");
  const picker = useRef(null),
    scene = useRef(null),
    reader = useRef(null),
    timer = useRef(0),
    photo = useRef(null);
  const ongoing = mode === "scene" || mode === "wait",
    hasFile = mode === "file",
    home = mode === "home",
    doc = !!source.file;
  const work = hasFile && (!doc || data._started || !!fund);
  const book = useNotebook({
    config,
    agency,
    entry,
    profile,
    hasFile,
    modal,
    reset,
    announce,
    reopen: (r) => {
      E(r.entry);
      Agency(config.clients.find((v) => v.id === r.agencyId) || agency);
      Out(!!r.out);
      openFile(r.s);
      D(r.d);
      F(r.fund);
      recent.current = true;
      if (config.canonical && r.example?.modal) { Target("tenure"); U(r.example.modal); }
    },
  });
  const requireAccess = (fn) => fn();
  const upload = () => requireAccess(() => picker.current?.click());
  const close = () => U("");
  function announce(v) {
    Z(v);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => Z(""), 2800);
  }
  const finish = () => {
    recent.current = true;
    M("file");
    O(false);
    P(scene.current.duration);
  };
  useEffect(() => {
    const photo2 = data.photo;
    return () => {
      if (photo2?.startsWith("blob:")) URL.revokeObjectURL(photo2);
    };
  }, [data.photo]);
  useEffect(() => {
    if (hasFile) document.getElementById("propertyTitle")?.focus({ preventScroll: true });
  }, [hasFile]);
  const stopRead = () => {
    reader.current?.abort();
    reader.current = null;
  };
  function reset(emptyNext = empty, stay = false) {
    book.fresh();
    stopRead();
    close();
    Clean(false);
    Field("");
    D(emptyNext);
    V(emptyNext);
    F("");
    Z("");
    M("home");
    P(0);
    O(false);
    if (!stay) R(false);
    Out(config.defaultProgressedBy === "progressor" && config.firms.length > 0);
    scene.current?.home();
  }
  function useDuration(short) {
    B(short);
    scene.current.duration = short ? QUICK : FINISH;
  }
  function automatic() {
    return timing === "quick" || (timing === "auto" && (entry !== "welcome" || recent.current));
  }
  async function start(s = empty, instant = false, elapsed = 0) {
    stopRead();
    close();
    Clean(false);
    Z("");
    G(false);
    Field("");
    D(receiptDefaults(s));
    V(s);
    F("");
    const control = scene.current;
    control.top();
    useDuration(instant && !elapsed ? brief : automatic());
    M("scene");
    P(0);
    O(true);
    control.start(reduced, elapsed);
  }
  function changeTheme(event) {
    revealTheme(event.currentTarget, () => {
      flushSync(() => N(v=>!v));
      scene.current?.redraw();
    });
  }
  function manual(code = "") {
    A({ ...blank, pc: code });
    U("manual");
  }
  function openFile(v, from = null) {
    close();
    Field("");
    D(receiptDefaults(v));
    V(v);
    F("");
    M("file");
    R(false);
    O(false);
    scene.current.plain();
    if (!v.file && !reduced)
      requestAnimationFrame(() => {
        const cover = document.getElementById("cover");
        if (!cover?.isConnected || document.getElementById("tsp").dataset.mode !== "file") return;
        const ease = "cubic-bezier(.19,.79,.18,1)",
          duration = from ? 610 : 390;
        const to = cover.getBoundingClientRect(),
          paper = cover.closest(".filedata");
        if (from?.width && to.width) {
          const dx = from.x + from.width / 2 - to.x - to.width / 2,
            dy = from.y + from.height / 2 - to.y - to.height / 2;
          const scale = Math.max(0.18, from.width / to.width);
          paper.animate(
            [
              {
                transformOrigin: "50% " + to.height / 2 + "px",
                transform: "translate(" + dx + "px," + dy + "px) scale(" + scale + ")",
                borderRadius: "68px",
              },
              { transformOrigin: "50% " + to.height / 2 + "px", transform: "none", borderRadius: "22px" },
            ],
            { duration, easing: ease },
          );
        } else
          paper.animate(
            [
              { transform: "translateY(13px) scale(.98)", opacity: 0 },
              { transform: "none", opacity: 1 },
            ],
            { duration, easing: ease },
          );
        ["#coverInk", "#money", ".research", "#question", "#working"].forEach((sel, i) =>
          document.querySelector(sel)?.animate(
            [
              { opacity: 0, transform: "translateY(9px)" },
              { opacity: 1, transform: "none" },
            ],
            { duration: 355, delay: (from ? 155 : 52) + i * 47, easing: ease, fill: "backwards" },
          ),
        );
      });
  }
  function edit(v, k) {
    if (v === "set") {
      D((d) => ({
        ...d,
        tenure: k,
        share: k === "Leasehold" && d.share,
        managed: k === "Freehold" && d.managed,
        sharedOwnership: k === "Leasehold" && d.sharedOwnership,
        checks: d.checks?.filter((i) => i !== "tenure"),
      }));
      return;
    }
    if (v === "manual") return manual();
    Target(k || "");
    U(v);
  }
  async function fileIn(f) {
    if (!f) return;
    G(false);
    close();
    stopRead();
    const handle = (reader.current = new AbortController());
    const failed = (reason) => {
      reset();
      fail(reason);
      U("error");
    };
    if (f.size > 10485760 || !f.size) return failed("Choose a PDF, JPG, PNG or WebP up to 10 MB.");
    const stamp = performance.now();
    const wait = { ...blank, file: f.name, id: "wait", street: "", price: "", agency: "" };
    V(wait);
    D(wait);
    M("wait");
    O(false);
    msg("Opening your document…");
    scene.current.wait();
    let limit = setTimeout(() => {
      if (!handle.signal.aborted) {
        failed("That took longer than expected. Try a clearer copy or use the property address.");
      }
    }, 9e4);
    try {
      const result = await extractMemo(f, book, handle.signal, msg, (sheet) => {
        if (!handle.signal.aborted) V({ ...wait, pages: [sheet] });
      });
      if (handle.signal.aborted) return;
      start({ ...empty, ...result, id: "local", file: f.name }, true, performance.now() - stamp);
    } catch (e) {
      if (!handle.signal.aborted) failed(e.message || "Try a clearer copy or enter the property address.");
    } finally {
      clearTimeout(limit);
    }
  }
  async function setPicture(f) {
    if (!f) return;
    if (f.size > 10485760 || !/^image\/(jpeg|png|webp)$/.test(f.type)) {
      announce("Choose a JPG, PNG or WebP under 10 MB.");
      return;
    }
    const u = URL.createObjectURL(f);
    const im = new Image();
    im.src = u;
    try {
      await im.decode();
      D((d) => ({ ...d, photo: u, photoBlob: f, picture: null }));
    } catch {
      URL.revokeObjectURL(u);
      announce("Try a different image.");
    }
  }
  useLayoutEffect(() => {
    const ctl = (scene.current = new Director({ finish, position: P }));
    ctl.duration = total;
    ctl.reduced = reduced;
    ctl.home();
    return () => ctl.destroy();
  }, []);
  useEffect(() => {
    scene.current.speed = speed;
    scene.current.reduced = reduced;
    scene.current.redraw();
  }, [speed, reduced]);
  useLayoutEffect(() => {
    const d = scene.current;
    d.source = source;
    d.data = data;
    d.measure();
    d.redraw();
  }, [entry, night, review, mode, source, data, fund, brief, book.rows.length, book.fault]);
  useEffect(() => {
    const paste = (e) => {
      if (home && !modal) {
        const f = e.clipboardData.files?.[0];
        if (f) {
          e.preventDefault();
          requireAccess(() => fileIn(f));
        }
      }
    };
    document.addEventListener("paste", paste);
    return () => document.removeEventListener("paste", paste);
  });
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    const startTimer = setTimeout(() => {
      started.current = true;
      const fixture = config.canonical && config.specimen;
      if (fixture?.home) {
        fail("We couldn’t identify the property address. Try the original PDF or a clearer photo.");
        U(fixture.home);
        return;
      }
      if (fixture?.row) {
        book.resume(fixture.row).then(() => { if (fixture.snack) announce(fixture.snack); });
        return;
      }
      const transfer = config.handoff;
      if (transfer?.file) fileIn(transfer.file);
      else if (transfer?.street) openFile({ ...empty, ...transfer });
      else if (transfer?.pc) manual(transfer.pc);
      else if (transfer?.manual) manual();
      else if (entry === "client" && !config.agencyId && config.clients.length > 1) U("agency");
    }, 0);
    return () => clearTimeout(startTimer);
  }, []);
  useEffect(
    () => () => {
      stopRead();
      clearTimeout(timer.current);
    },
    [],
  );
  return (
    <div className="sale-intake" data-theme={night ? "dark" : "light"}>
      <div
        id="tsp"
        data-working={work || void 0}
        data-mode={mode}
        data-clean={clean || void 0}
        data-review={review || void 0}
        data-reduced={reduced || void 0}
        data-kind={entry}
        data-hasdoc={doc || void 0}
        onDragOver={(e) => {
          e.preventDefault();
          if (home && !modal) G(true);
        }}
        onDragLeave={(e) => {
          if (!e.relatedTarget) G(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          G(false);
          if (home && !modal) {
            const f = e.dataTransfer.files[0];
            if (f) requireAccess(() => fileIn(f));
          }
        }}
      >
        <div id="daylight">
          <div />
        </div>
        <div id="worklight" />
        <div
          id="scroller"
          inert={book.overlay}
          onScroll={(e) => {
            const top = e.currentTarget.scrollTop;
            document.getElementById("top").classList.toggle("raised", top > 13);
            document.getElementById("top").classList.toggle("compact", top > 116 && innerWidth < 900);
          }}
        >
          <div id="space">
            <div id="landing" inert={!home}>
              <Entry
                book={book}
                agency={agency}
                source={empty}
                entry={entry}
                open={(v, k) => (v === "agency" ? edit(v, k) : requireAccess(() => edit(v, k)))}
                upload={upload}
              />
            </div>
            <div id="reading" inert>
              <div id="pageTarget" />
              <div id="subtitle">
                <div id="phrase">{mode === "wait" ? readMsg : ""}</div>
              </div>
            </div>
            <File
              key={book.id}
              book={book}
              quit={(created = false) => {
                if (created === true && entry === "welcome") {
                  E("new");
                  useDuration(timing === "quick" || timing === "auto");
                }
                reset();
              }}
              night={night}
              modal={modal}
              reduced={reduced}
              changeTheme={changeTheme}
              scene={scene}
              changeClient={Agency}
              profile={profile}
              allowance={allowance}
              setOut={Out}
              onData={D}
              out={outsource && entry !== "client"}
              d={data}
              source={source}
              edit={edit}
              entry={entry}
              fund={fund}
              setFund={F}
              busy={!hasFile}
              agency={agency}
              field={field}
              H={Field}
              selectPicture={() => photo.current.click()}
            />
            <Artwork d={source} live={data} />
          </div>
        </div>
        <div id="top" inert={clean || book.overlay}>
          <div className="brandLine">
            {home ? (
              <>
                {book.rows.length > 0 && <span>New sale</span>}
              </>
            ) : (
              <>
                <button className="agent-icon-btn agent-icon-btn-md fgsh-tbx-refresh sale-icon" aria-label="Back to start" onClick={() => guard(() => reset())}>
                  {ico(CaretLeft, 21)}
                </button>
                <ReadyHead
                  d={data}
                  has={hasFile}
                  working={work}
                  go={() =>
                    document
                      .getElementById("scroller")
                      ?.scrollTo({ top: 0, behavior: reduced ? "instant" : "smooth" })
                  }
                />
              </>
            )}
          </div>
          <div className="tools">
            {home && (
              <button type="button" className="agent-icon-btn agent-icon-btn-md fgsh-tbx-refresh sale-icon" aria-label="Close Add Sale" onClick={config.leave}>
                {ico(X)}
              </button>
            )}
            {hasFile && !work && (
              <button className="agent-icon-btn agent-icon-btn-md fgsh-tbx-refresh sale-icon" aria-label="Save and close draft" onClick={() => guard(() => reset())}>
                {ico(FloppyDisk)}
              </button>
            )}
            {ongoing && (!review || mode === "wait") && (
              <button className="exit-scene" onClick={() => (mode === "wait" ? reset() : scene.current.skip())}>
                {mode === "wait" ? "Cancel" : "Skip animation"}
              </button>
            )}
            <button className="agent-icon-btn agent-icon-btn-md fgsh-tbx-refresh sale-icon" aria-label={night ? "Light mode" : "Dark mode"} onClick={changeTheme}>
              {ico(night ? Sun : Moon, 21)}
            </button>
          </div>
        </div>
        {drag && <div id="drag">{ico(UploadSimple, 40)}Drop the memorandum here</div>}
        <input
          ref={picker}
          type="file"
          accept=".pdf,image/webp,image/png,image/jpeg,application/pdf"
          aria-label="Choose memorandum"
          hidden
          onChange={(e) => {
            fileIn(e.currentTarget.files?.[0]);
            e.currentTarget.value = "";
          }}
        />
        <input
          ref={photo}
          aria-label="Choose property photo"
          hidden
          type="file"
          accept="image/jpeg,image/webp,image/png"
          onChange={(e) => {
            setPicture(e.currentTarget.files?.[0]);
            e.currentTarget.value = "";
          }}
        />
        <div className="sr" role="status">
          {mode === "wait"
            ? "Reading your file"
            : mode === "scene"
              ? "Preparing the sale"
              : hasFile
                ? "Property details ready to check. " + data.street
                : ""}
        </div>
        {notice && (
          <div className="snack" role="status">
            {notice}
          </div>
        )}
        {modal === "agency" && (
          <Modal title="Client agency" close={close}>
            <AgencyChoice
              clients={config.clients}
              selected={agency}
              on={(a) => {
                Agency(a);
                close();
              }}
            />
          </Modal>
        )}
        {modal === "post" && <Search canonical={config.canonical} close={close} open={openFile} type={manual} />}
        {modal === "verify" && (
          <Confirmation d={data} src={source} focus={target} close={close} edit={edit} patch={D} />
        )}
        {modal === "check-original" && <Reader book={book} memo={data.memo} source={source} keyAt={target} close={() => U("verify")} />}
        {modal === "original" && <Reader book={book} memo={data.memo} source={source} keyAt={target} close={close} />}
        {["manual", "property"].includes(modal) && (
          <Details book={book}
            type={modal}
            src={source}
            initial={target || modal}
            d={modal === "manual" ? addr : data}
            setD={modal === "manual" ? openFile : D}
            close={close}
          />
        )}
        {modal === "error" && (
          <Modal title="We couldn’t read this file" close={close}>
            <div className="memo-recovery">
              <p role="status">{err}</p>
              <Button type="button" size="lg" onClick={upload}>
                {ico(UploadSimple, 19)} Choose another file
              </Button>
              <div className="memo-alternatives">
                <Button type="button" variant="ghost" onClick={() => U("post")}>{ico(MapPin, 18)} Use postcode</Button>
                <Button type="button" variant="ghost" onClick={() => manual()}>{ico(NotePencil, 18)} Enter manually</Button>
              </div>
            </div>
          </Modal>
        )}
        {modal === "back" && <Leave book={book} close={close} exit={restartNow} />}
      </div>
    </div>
  );
}
