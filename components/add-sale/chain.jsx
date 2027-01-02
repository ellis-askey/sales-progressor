import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/arc/button/button";
import Segmented from "@/components/arc/segmented-control/segmented-control";
import {
  X,
  Check,
  CaretRight,
  CaretLeft,
  CaretDown,
  Plus,
  LinkSimple,
  HouseLine,
  ArrowUUpLeft,
  Trash,
  EnvelopeSimple,
  Clock,
  Question,
  CaretUp,
  Crosshair,
  ArrowsOutSimple,
} from "@phosphor-icons/react";
import { ico, useFile, activeMotion, FieldBox, Toggle, Tick, moveNext } from "./preview";
import { mailFor, chainContactIssue, branch, sameProperty, ordered, direction, invitees, keyOf, linkTitle, chainPrompt } from "./business";
import { validateEmail, trim, peopleOf } from "./file-model";
import { Survey } from "./survey";
export function HomeImage({ n }) {
  return (
    <span className="homeshot" aria-hidden="true">
      {n.photo ? <img alt="" src={n.photo} /> : ico(n.kind === "unknown" ? Question : HouseLine, 22)}
    </span>
  );
}
const countLabel = (nodes) => nodes.length + " " + (nodes.length === 1 ? "property" : "properties");
const locationText = (n) => [n.town, n.pc].filter(Boolean).join(", ");
const first = (d, k) =>
  !d[k] || peopleOf(d, k).length > 1 || d[k + "Company"] || d[k].split(" ")[0].length > 16
    ? ""
    : d[k].split(" ")[0];
function anchorName(d, side) {
  const up = side === "up",
    n = first(d, up ? "seller" : "buyer");
  return (n ? n + "’s" : up ? "Seller’s" : "Buyer’s") + (up ? " onward purchase" : " related sale");
}
export function BranchPreview() {
  const { d, fund, openStudio } = useFile();
  const links = d.links || [],
    list = ordered(d),
    want = chainPrompt(d, fund),
    above = branch(d, "up"),
    below = branch(d, "down");
  const closed = d.ends?.up && d.ends?.down;
  const sub = links.length
    ? [
        below.length ? below.length + " below" : "",
        above.length ? above.length + " above" : "",
        invitees(d).length ? invitees(d).length + " to invite" : "",
      ]
        .filter(Boolean)
        .join(" · ")
    : want
      ? "Link the sale funding this purchase"
      : closed
        ? "No related sales"
        : d.onward && !d.ends?.up
          ? "Add the seller’s purchase"
          : "Add a related sale";
  const pictures = links.length ? [...above.slice(0, 1), list[above.length], ...below.slice(0, 1)] : [];
  return (
    <button
      id="chain"
      className="a-card a-split a-section chain-mini"
      type="button"
      onClick={() => openStudio("list")}
    >
      {pictures.length ? (
        <span className="mini-stack" key={pictures.map((x) => x.uid).join()}>
          {pictures.map((n) => (
            <HomeImage key={n.uid} n={n} />
          ))}
        </span>
      ) : (
        <span className="person-spare">{ico(LinkSimple, 20)}</span>
      )}
      <span className="a-name">
        <strong>{links.length ? "Chain · " + countLabel(list) : closed ? "Chain free" : "Property chain"}</strong>
        <small>{sub}</small>
      </span>
      {ico(links.length ? ArrowsOutSimple : CaretRight, 17)}
    </button>
  );
}
export function PlanAction() {
  const { d, openStudio } = useFile();
  const n = branch(d, "down")[0];
  return (
    <button type="button" className="plan-link" onClick={() => openStudio(n ? "list" : "down")}>
      {ico(LinkSimple, 16)}
      {n ? "View chain" : d.ends?.down ? "Check chain" : "Link a sale"}
    </button>
  );
}
const empty = { kind: "external", street: "", pc: "", town: "", agent: "", firm: "", email: "", invite: false };
const linkKey = (p) => p.uid || "added-" + Date.now();
function Editor({ action, commit, clear, finish, back, move, list }) {
  const ctx = useFile();
  const { d, entry, agency, fund, out } = ctx;
  const mail = mailFor(ctx);
  const blocked = (out || entry === "client") && mail.blockAgents;
  const { side, item } = action;
  const up = side === "up",
    mine = item?.kind === "file",
    peers = branch(d, side),
    pos = peers.findIndex((n) => n.uid === item?.uid);
  const [part, V] = useState(item ? (mine ? "file" : item.kind) : action.initialPart || "file");
  const [data, A] = useState(item || { ...empty }),
    [query, Q] = useState(""),
    [error, E] = useState(""),
    [ask, confirm] = useState(!!action.remove);
  const change = (x) => {
    E("");
    A((prev) => ({ ...prev, ...x }));
  };
  const occupied = (n) =>
    list.find(
      (existing) =>
        existing.uid !== item?.uid &&
        (sameProperty(existing, n) || (n.uid && (existing.uid === n.uid || existing.sourceId === n.uid))),
    );
  const clean = keyOf(query);
  const { book } = useFile();
  const [options, load] = useState([]);
  useEffect(() => {
    let live = true;
    const t = setTimeout(
      () =>
        book
          .request("chain", { q: query, agencyId: agency.id })
          .then((a) => {
            if (live) load(a.files);
          })
          .catch(() => {
            if (live) E("Couldn’t load your files. Try again.");
          }),
      220,
    );
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [agency.id, query]);
  const files = options.filter((n) => !sameProperty(n, d) && keyOf(n.street + n.town + n.pc).includes(clean));
  const local = entry === "client";
  const next = peers.length ? linkTitle(peers.at(-1)) : d.street;
  const needed = !peers.length && (up ? d.onward : fund === "Cash from a sale");
  const endpoint = up ? "No onward purchase" : "No sale below";
  const submit = (e) => {
    e.preventDefault();
    if (part === "file") return;
    let n = { ...data, uid: item?.uid || linkKey({}), kind: part, side };
    for (let field of ["street", "pc", "town", "email", "agent", "firm"]) n[field] = trim(n[field]);
    n.pc = n.pc.toUpperCase().replace(/\s*(\d[A-Z]{2})$/, " $1");
    if (part === "unknown") n = { ...n, street: "", town: "", pc: "", photo: "" };
    if (part === "external" && !n.street && !n.pc) {
      E("Add a street or postcode, or choose “Unknown”.");
      return;
    }
    if (n.pc && !/^[A-Z]{1,2}\d[A-Z0-9]?\s*\d[A-Z]{2}$/.test(n.pc)) {
      E("Check the postcode, for example HA6 2QJ.");
      return;
    }
    if ((n.email && !validateEmail(n.email)) || (n.invite && !validateEmail(n.email))) {
      E("Enter a valid agent email.");
      return;
    }
    if (blocked) n.invite=false;
    const issue=chainContactIssue(d,n);
    if(issue){ E(issue); return; }
    if (occupied(n)) {
      E("This property is already in the chain.");
      return;
    }
    commit(n);
  };
  const title = item ? linkTitle(item) : peers.length ? "Add " + direction(side) : anchorName(d, side);
  const unknown = part === "unknown";
  return (
    <div className="ch-editor">
      <header>
        <button type="button" className="textact" onClick={back}>
          {ico(CaretLeft, 15)}Chain
        </button>
        <h3>{title}</h3>
        <p>
          {item
            ? "Linked " + direction(side) + " " + linkTitle(peers[pos - 1] || d)
            : "Immediately " + direction(side) + " " + next}
        </p>
      </header>
      {mine ? (
        <div className="ch-frozen">
          <HomeImage n={item} />
          <div>
            <strong>{locationText(item)}</strong>
            <small>{item.stage}</small>
            <small>
              {item.agent}{local ? " @ " + agency.agency : " · Our file"}
            </small>
          </div>
        </div>
      ) : (
        <>
          <Segmented
            label="Property source"
            fullWidth
            value={part}
            options={[
              { label: local ? "Client files" : "Our files", value: "file" },
              { label: "Other agent", value: "external" },
              { label: "Unknown", value: "unknown" },
            ]}
            onValueChange={(v) => {
              E("");
              V(v);
              confirm(false);
            }}
          />
          <div key={part} className="ch-editor-form">
            {part === "file" ? (
              <>
                <FieldBox label="Search by address or postcode" name="linkQuery" value={query} on={Q} />
                <div className="ch-results">
                  {files.map((n) => {
                    let dup = occupied(n);
                    return (
                      <button
                        className="a-split"
                        disabled={!!dup}
                        key={n.uid}
                        onClick={() => commit({ ...n, side, uid: item?.uid || n.uid, sourceId: n.uid })}
                      >
                        <HomeImage n={n} />
                        <span className="a-name">
                          <strong>{n.street}</strong>
                          <small>{dup ? "Already in this chain" : locationText(n)}</small>
                        </span>
                        {ico(dup ? Check : Plus, 19)}
                      </button>
                    );
                  })}
                </div>
                {!files.length && (
                  <div className="no-files">
                    No matching files.
                    <button
                      className="textact"
                      onClick={() => {
                        change({ street: query });
                        V("external");
                      }}
                    >
                      Add another agent’s property
                    </button>
                  </div>
                )}
              </>
            ) : (
              <form onSubmit={submit} onKeyDown={moveNext} noValidate>
                {unknown ? (
                  <p className="aside-copy">
                    Keep a space here until you have the address. You can fill it in from the chain.
                  </p>
                ) : (
                  <>
                    <FieldBox
                      name="linkStreet"
                      label="Property address"
                      value={data.street}
                      on={(street) => change({ street })}
                    />
                    <div className="ch-pair">
                      <FieldBox name="linkTown" label="Town" value={data.town} on={(town) => change({ town })} />
                      <FieldBox name="linkPc" label="Postcode" value={data.pc} on={(pc) => change({ pc })} />
                    </div>
                  </>
                )}
                <FieldBox
                  name="linkFirm"
                  label="Agency (optional)"
                  value={data.firm}
                  on={(firm) => change({ firm })}
                />
                <FieldBox
                  name="linkAgent"
                  label="Agent’s name (optional)"
                  value={data.agent}
                  on={(agent) => change({ agent })}
                />
                <FieldBox
                  name="linkEmail"
                  kind="email"
                  label="Agent’s email (optional)"
                  value={data.email}
                  on={(email) => change({ email, invite: email === data.email && data.invite })}
                />
                <FieldBox
                  name="linkPhone"
                  kind="tel"
                  label="Agent’s phone (optional)"
                  value={data.phone || ""}
                  on={(phone) => change({ phone })}
                />
                <FieldBox
                  name="linkNote"
                  label="Chain note (optional)"
                  value={data.note || ""}
                  on={(note) => change({ note })}
                />
                <Toggle
                  title="Invite this agent"
                  hint={
                    blocked
                      ? "Chain invitations are off in the progressor’s settings."
                      : data.invite
                        ? "Selected for final review. Nothing sent."
                        : validateEmail(trim(data.email))
                          ? "You can link the sale without inviting them."
                          : "Add an email to include them in the review."
                  }
                  value={!blocked && data.invite}
                  on={(invite) => change({ invite })}
                  disabled={blocked || !validateEmail(trim(data.email))}
                />
                {error && (
                  <p role="alert" className="bad">
                    {error}
                  </p>
                )}
                <Button type="submit" size="lg">
                  {item ? "Save changes" : unknown ? "Add unknown property" : "Add property"}
                </Button>
              </form>
            )}
          </div>
        </>
      )}
      {item ? (
        <div className="ch-move">
          {peers.length > 1 && (
            <div className="ch-actions">
              {pos > 0 && (
                <button type="button" className="textact" onClick={() => move(item, -1)}>
                  Move nearer
                </button>
              )}
              {pos < peers.length - 1 && (
                <button type="button" className="textact" onClick={() => move(item, 1)}>
                  Move further away
                </button>
              )}
            </div>
          )}
          {!ask ? (
            <button className="textact" onClick={() => confirm(true)}>
              {ico(Trash, 16)}Remove link
            </button>
          ) : (
            <div className="ch-confirm">
              <p>
                Remove this link{item.invite ? " and its invitation" : ""}?
                {mine ? " The existing file stays intact." : ""}
              </p>
              <div className="ch-actions">
                <button className="textact" onClick={() => confirm(false)}>
                  Cancel
                </button>
                <Button type="button" onClick={() => clear(item)}>
                  Remove link
                </Button>
              </div>
            </div>
          )}
        </div>
      ) : needed ? (
        <button className="ch-limit" type="button" onClick={back}>
          {ico(Clock, 17)}Link later
        </button>
      ) : (
        <button className="ch-limit" onClick={() => finish(side)}>
          {ico(Check, 17)}
          {peers.length ? "End the chain here" : endpoint}
        </button>
      )}
    </div>
  );
}
function Endpoint({ side, add, unseal }) {
  const { d, fund } = useFile();
  const done = d.ends?.[side],
    peers = branch(d, side),
    up = side === "up";
  const required = up ? d.onward : fund === "Cash from a sale";
  const sub = done
    ? "Reopen this end"
    : peers.length
      ? "Next to " + linkTitle(peers.at(-1))
      : required
        ? up
          ? "Onward mortgage"
          : "Funding this purchase"
        : "Connect a property";
  const label = done
    ? peers.length
      ? up
        ? "Top of chain"
        : "Bottom of chain"
      : up
        ? "No onward purchase"
        : "No sale below"
    : !peers.length
      ? anchorName(d, side)
      : "Add " + direction(side);
  return (
    <button
      className="ch-limit-row"
      data-end={done || void 0}
      data-intent={(required && !done && !peers.length) || void 0}
      onClick={() => (done ? unseal(side) : add({ side }))}
    >
      <span className="new-ring">{done ? <Tick size={22} /> : ico(Plus, 19)}</span>
      <span>
        <strong>{label}</strong>
        <small>{sub}</small>
      </span>
    </button>
  );
}
function thread(stage, uid, scene) {
  if (!activeMotion()) return;
  const row = stage.querySelector('[data-key="' + uid + '"]');
  if (!row) return;
  const peer = row.dataset.side === "up" ? row.nextElementSibling : row.previousElementSibling;
  const ball = stage.querySelector(".ch-orbit"),
    canvas = ball.querySelector("canvas");
  const gpu = scene?.current?.gpu,
    src = document.querySelector("#current canvas");
  const ctx = canvas.getContext("2d");
  const start = peer?.querySelector(".homeshot"),
    end = row.querySelector(".homeshot");
  if (!start || !end) return;
  const coord = (n) => {
    const a = n.getBoundingClientRect(),
      r = stage.getBoundingClientRect();
    return [a.left - r.left + a.width / 2, a.top - r.top + a.height / 2];
  };
  const [x1, y1] = coord(start),
    [x2, y2] = coord(end);
  const track = stage.querySelector(".ch-filament");
  const route =
    "M" +
    x1 +
    " " +
    y1 +
    " C" +
    (x1 - 42) +
    " " +
    (y1 * 0.7 + y2 * 0.3) +
    " " +
    (x2 + 26) +
    " " +
    (y1 * 0.28 + y2 * 0.72) +
    " " +
    x2 +
    " " +
    y2;
  const paths = track.querySelectorAll("path");
  paths.forEach((p) => p.setAttribute("d", route));
  const path = paths[0],
    length = path.getTotalLength(),
    now = performance.now();
  const batch = String(now);
  ball.dataset.fly = batch;
  const night = document.querySelector(".sale-intake")?.dataset.theme === "dark";
  const step = (t) => {
    if (!ball.isConnected || ball.dataset.fly !== batch) return;
    const a = Math.min(1, (t - now) / 780),
      k = a * a * (3 - 2 * a),
      p = path.getPointAtLength(length * k),
      q = path.getPointAtLength(length * Math.min(1, k + 0.018));
    const z = Math.sin(Math.PI * a),
      angle = Math.atan2(q.y - p.y, q.x - p.x);
    ball.style.opacity = String(Math.min(1, z * 4));
    ball.style.transform =
      "translate3d(" +
      p.x +
      "px," +
      p.y +
      "px,0) rotate(" +
      angle +
      "rad) scale(" +
      (0.46 + 0.94 * z) +
      "," +
      (0.62 + 0.3 * z) +
      ")";
    track.style.opacity = String(z);
    paths.forEach((n) => {
      n.style.strokeDasharray = Math.max(0.01, k * 0.46) + " 1";
      n.style.strokeDashoffset = String(-k * 0.54);
    });
    if (gpu && src && ctx)
      try {
        gpu.draw(
          {
            t: 1.8 + a * 1.9,
            day: !night,
            gather: 0.27 * z,
            work: 0.2 * z,
            alert: 0,
            clock: 0,
            letter: 0,
            wind: 0.23,
            angle: 0,
            funnel: 1,
            rise: 1,
            hands: 6 * Math.PI,
            flight: 0,
            reach: [1, 0, 0.4 * z, 0.1],
            response: [z * 0.4, 0, 0, 0],
            skim: [0, 0, 0],
          },
          { x: 0, y: 0, h: 0, sx: 0, sy: 0, sh: 0, pulse: 0, turn: 0.7 * a, pitch: 0.4 * z },
        );
        ctx.clearRect(0, 0, 104, 104);
        ctx.drawImage(src, 0, 0, 104, 104);
        ball.classList.add("drawn");
      } catch {}
    if (a < 1) requestAnimationFrame(step);
    else {
      ball.style.opacity = "0";
      track.style.opacity = "0";
    }
  };
  row.querySelector(".ch-copy")?.animate(
    [
      { opacity: 0, filter: "blur(3px)", transform: "translateY(4px)" },
      { opacity: 1, filter: "none", transform: "none" },
    ],
    { duration: 360, delay: 210, fill: "backwards", easing: "cubic-bezier(.18,.77,.18,1)" },
  );
  end.parentElement?.animate(
    [
      { boxShadow: "0 0 0 0 transparent" },
      { boxShadow: "0 0 0 3px #89bcec4d,0 0 16px 1px #f2ae9026", offset: 0.26 },
      { boxShadow: "0 0 0 10px #edc7ea00,0 0 15px transparent" },
    ],
    { duration: 560, delay: 568, easing: "ease-out" },
  );
  end.animate(
    [
      { scale: ".76", opacity: 0, filter: "blur(5px)" },
      { scale: "1.085", opacity: 1, filter: "none", offset: 0.72 },
      { scale: "1", opacity: 1 },
    ],
    { duration: 420, delay: 365, fill: "backwards", easing: "cubic-bezier(.24,.8,.25,1)" },
  );
  requestAnimationFrame(step);
}
function Node({ n, index, chosen, select, edit }) {
  const home = n.uid === "home",
    unk = n.kind === "unknown",
    file = n.kind === "file";
  const { d, entry } = useFile();
  const sub = home
    ? "This sale"
    : file
      ? entry === "client"
        ? "Client file"
        : "Our file"
      : unk
        ? "Details to follow"
        : n.firm || "External agent";
  const agent = n.invite ? "Invite selected" : n.agent;
  return (
    <div
      className={"ch-node" + (home ? " ch-root" : "")}
      data-key={n.uid}
      data-side={n.side}
      data-selected={chosen || void 0}
    >
      {home && n.photo && !d.links?.length && (
        <div className="standalone-shot">
          <img alt="" src={n.photo} />
        </div>
      )}
      <button
        className="ch-place"
        type="button"
        aria-label={"Locate " + linkTitle(n)}
        onClick={() => select(n.uid)}
      >
        <HomeImage n={n} />
        <span>{index + 1}</span>
      </button>
      <button
        className="ch-copy"
        type="button"
        onClick={() => (home ? select(n.uid) : edit({ side: n.side, item: n }))}
      >
        <span className="ch-meta">
          {file && ico(LinkSimple, 14)}
          {sub}
          {n.invite && ico(EnvelopeSimple, 15)}
        </span>
        <strong>{linkTitle(n)}</strong>
        <small>
          {[n.street && locationText(n), n.invite ? "Invite selected" : !n.street || !n.town ? n.agent : ""]
            .filter(Boolean)
            .join(" · ") || (!home ? "Add details" : "")}
        </small>
      </button>
      {!home ? (
        <button
          className="ch-pencil"
          type="button"
          aria-label={"Edit " + linkTitle(n)}
          onClick={() => edit({ side: n.side, item: n })}
        >
          {ico(CaretRight, 17)}
        </button>
      ) : (
        <button className="ch-pencil" aria-label="Locate this sale" onClick={() => select(n.uid)}>
          {ico(Crosshair, 19)}
        </button>
      )}
    </div>
  );
}
export function ChainStudio({ start, close }) {
  const { d, fund, patch, scene } = useFile();
  const pop = useRef(null),
    stage = useRef(null),
    left = useRef(null),
    backTo = useRef("home"),
    last = useRef(null),
    baton = useRef(null);
  const context=useFile();
  const specimen=context.config.canonical && context.book.loading?.example?.chain;
  const [action, A] = useState(specimen?.edit ? {side:"down",item:d.links.find(n=>n.side==="down"),remove:specimen.remove} : start === "down" ? { side: specimen?.side || "down", initialPart: specimen?.part } : null),
    [picked, S] = useState("home"),
    [mode, M] = useState(start === "map" ? "map" : "list"),
    [undo, U] = useState(null),
    [announce, Z] = useState("");
  const list = ordered(d),
    links = d.links || [],
    chosen = list.find((n) => n.uid === picked) || list.find((n) => n.uid === "home");
  const wide = () => window.matchMedia("(min-width: 850px)").matches;
  const invites = invitees(d);
  const toNode = (id, smooth = false) => {
    const box = left.current,
      n = stage.current?.querySelector('[data-key="' + id + '"]');
    if (!n || !box) return;
    const a = n.getBoundingClientRect(),
      b = box.getBoundingClientRect();
    box.scrollTo({
      top: box.scrollTop + a.top - b.top - (b.height - a.height) / 2,
      behavior: smooth && activeMotion() ? "smooth" : "instant",
    });
  };
  const locate = (id, fromMap = false) => {
    S(id);
    if (!fromMap && !wide()) M("map");
    if (!action) toNode(id, true);
  };
  const edit = (a) => {
    menuSet(false);
    backTo.current = a.item?.uid || picked;
    A(a);
    U(null);
    M("list");
  };
  const reset = (id = backTo.current) => {
    A(null);
    M("list");
    S(id);
  };
  const say = (message) => {
    Z(message);
  };
  const change = (items, ends = d.ends) => patch({ links: items, ends });
  const commit = (n) => {
    const item = action.item;
    const data = item ? links.map((l) => (l.uid === item.uid ? n : l)) : links.concat(n);
    if (!item) baton.current = n.uid;
    change(data, { ...d.ends, [n.side]: false });
    reset(n.uid);
    say(linkTitle(n) + (item ? " updated" : " linked") + (n.invite ? " and selected for invitation" : ""));
  };
  const move = (n, k) => {
    const others = branch(d, n.side),
      i = others.findIndex((l) => l.uid === n.uid);
    if (!others[i + k]) return;
    [others[i], others[i + k]] = [others[i + k], others[i]];
    change([...others, ...links.filter((l) => l.side !== n.side)]);
    reset(n.uid);
    say("Moved " + linkTitle(n));
  };
  const clear = (n) => {
    U({ links, ends: d.ends, n });
    change(
      links.filter((l) => l.uid !== n.uid),
      { ...d.ends, [n.side]: false },
    );
    reset("home");
    say("Link removed");
  };
  const seal = (s, state = true) => {
    patch({ ends: { ...d.ends, [s]: state } });
    reset(branch(d, s).at(-1)?.uid || "home");
    say(state ? "End of chain recorded" : "Chain reopened");
  };
  const leave = () => {
    if (menu) {
      menuSet(false);
      return;
    }
    if (action) {
      reset();
      return;
    }
    if (!activeMotion()) {
      close();
      return;
    }
    const dial = pop.current;
    if (dial.hasAttribute("data-leave")) return;
    dial.setAttribute("data-leave", "");
    setTimeout(close, 180);
  };
  useLayoutEffect(() => {
    const n = pop.current,
      origin = document.activeElement;
    n.showModal();
    n.querySelector("#chain-title").focus({ preventScroll: true });
    return () => {
      n.close();
      if (origin instanceof HTMLElement && origin.isConnected) origin.focus({ preventScroll: true });
    };
  }, []);
  useLayoutEffect(() => {
    const side = left.current;
    if (action) {
      side.scrollTop = 0;
      side.querySelector("h3")?.setAttribute("tabindex", "-1");
      side.querySelector("h3")?.focus({ preventScroll: true });
      return;
    }
    if (mode === "map") return;
    toNode(picked);
    const id = baton.current;
    baton.current = null;
    if (last.current && document.activeElement === pop.current)
      stage.current.querySelector('[data-key="' + picked + '"] .ch-copy')?.focus({ preventScroll: true });
    last.current = true;
    if (id) {
      const root = stage.current;
      const frame = requestAnimationFrame(() => {
        if (root?.isConnected) thread(root, id, scene);
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [action, mode]);
  useEffect(() => {
    if (mode !== "list" || action) return;
    const target = left.current;
    const fade = () => {
      target.dataset.fade =
        target.scrollHeight <= target.clientHeight + 4
          ? ""
          : target.scrollTop < 3
            ? "bottom"
            : target.scrollTop + target.clientHeight >= target.scrollHeight - 4
              ? "top"
              : "both";
    };
    const ob = new ResizeObserver(fade);
    ob.observe(target);
    ob.observe(stage.current);
    fade();
    target.addEventListener("scroll", fade, { passive: true });
    return () => {
      target.removeEventListener("scroll", fade);
      ob.disconnect();
      delete target.dataset.fade;
    };
  }, [mode, action, list.length]);
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => U(null), 7500);
    return () => clearTimeout(timer);
  }, [undo]);
  const warning =
    d.ends?.down && !branch(d, "down").length && fund === "Cash from a sale"
      ? "Your buyer is using proceeds from a sale. Reopen the link below or check the funding choice."
      : d.onward && d.ends?.up && !branch(d, "up").length
        ? "Check the seller’s onward mortgage or reopen the link above."
        : "";
  const meta = links.length ? countLabel(list) : d.ends?.up && d.ends?.down ? "Chain free" : linkTitle(d);
  const [menu, menuSet] = useState(!!specimen?.menu);
  const shortcut = (side) => {
    menuSet(false);
    edit({ side });
  };
  const controls = { add: edit, unseal: (s) => seal(s, false) };
  const standalone = !links.length && fund !== "Cash from a sale" && !d.onward;
  const complete = standalone && d.ends?.up && d.ends?.down;
  return (
    <dialog
      ref={pop}
      onCancel={(e) => {
        e.preventDefault();
        leave();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) leave();
      }}
      aria-labelledby="chain-title"
      className="ch-dialog"
    >
      <div className="studio" data-view={mode} data-edit={!!action}>
        <div className="ch-bar">
          <div>
            <h2 id="chain-title" tabIndex={-1}>
              Property chain
            </h2>
            <p>
              {meta}
              {!!invites.length && " · " + invites.length + " to invite"}
            </p>
          </div>
          {!action && (
            <div className="ch-toggle">
              <Segmented
                fullWidth
                label="Chain view"
                value={mode}
                options={[
                  { value: "list", label: "Chain" },
                  { value: "map", label: "Chain order" },
                ]}
                onValueChange={M}
              />
            </div>
          )}
          {links.length > 0 && !action && (
            <div className="quick-side">
              <button
                className="agent-icon-btn agent-icon-btn-md fgsh-tbx-refresh sale-icon"
                aria-label="Add to chain"
                aria-expanded={menu}
                onClick={() => menuSet(!menu)}
              >
                {ico(Plus, 19)}
              </button>
              {menu && (
                <>
                  <button
                    aria-label="Close options"
                    tabIndex={-1}
                    className="shut-side"
                    onClick={() => menuSet(false)}
                  />
                  <div className="choose-side">
                    {["up", "down"].map((s) => (
                      <button type="button" key={s} className="a-split" onClick={() => shortcut(s)}>
                        {ico(s === "up" ? CaretUp : CaretDown, 17)}
                        <span className="a-name">
                          <strong>Add {direction(s)}</strong>
                          <small>{linkTitle(branch(d, s).at(-1) || d)}</small>
                        </span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
          {action ? (
            <button className="agent-icon-btn agent-icon-btn-md fgsh-tbx-refresh sale-icon" aria-label="Cancel edit" onClick={leave}>
              {ico(X, 20)}
            </button>
          ) : (
            <Button type="button" onClick={leave}>
              Done
            </Button>
          )}
        </div>
        <div className="ch-body">
          <div className="ch-left" ref={left}>
            {action ? (
              <Editor
                key={action.item?.uid || action.side}
                {...{ action, commit, clear, move, list }}
                back={() => reset()}
                finish={seal}
              />
            ) : (
              <div className="ch-fit">
                <div
                  ref={stage}
                  className="ch-stack"
                  data-count={list.length}
                  data-cover={!!d.photo && list.length === 1}
                >
                  <Endpoint side="up" {...controls} />
                  {list.map((n, i) => (
                    <Node key={n.uid} n={n} index={i} select={locate} edit={edit} chosen={n.uid === picked} />
                  ))}
                  <Endpoint side="down" {...controls} />
                  <svg className="ch-filament" aria-hidden width="100%" height="100%">
                    {[6, 2].map((w, i) => (
                      <path
                        key={w}
                        fill="none"
                        stroke={i ? "#fff" : "#8ca2ff"}
                        strokeWidth={w}
                        pathLength="1"
                        strokeLinecap="round"
                      />
                    ))}
                  </svg>
                  <span className="ch-orbit">
                    <canvas width="104" height="104" />
                  </span>
                </div>
                {standalone && (
                  <button
                    type="button"
                    className="textact chain-free"
                    onClick={() => {
                      patch({ ends: complete ? {} : { up: true, down: true } });
                      say(complete ? "Ends reopened" : "Marked as chain free");
                    }}
                  >
                    {complete ? (
                      <>{ico(ArrowUUpLeft, 16)}Undo chain free</>
                    ) : (
                      <> {ico(Check, 16)}Mark as chain free</>
                    )}
                  </button>
                )}
              </div>
            )}
          </div>
          <Survey
            list={list}
            chosen={chosen}
            pick={(id) => locate(id, true)}
            edit={edit}
            locked={!!action}
            toList={() => M("list")}
          />
        </div>
        {!action && (
          <footer className="ch-foot" role="status">
            {undo ? (
              <>
                <span>Link removed</span>
                <button
                  className="textact"
                  onClick={() => {
                    change(undo.links, undo.ends);
                    S(undo.n.uid);
                    U(null);
                    say("Link restored");
                    requestAnimationFrame(() => toNode(undo.n.uid, true));
                  }}
                >
                  {ico(ArrowUUpLeft, 17)}Undo
                </button>
              </>
            ) : warning ? (
              <span className="a-warn">{warning}</span>
            ) : (
              <>
                <span className="sr">{announce}</span>
                {invites.length ? (
                  <>
                    {ico(EnvelopeSimple, 17)}
                    <span>
                      {invites.length} invitation{invites.length > 1 ? "s" : ""} for final review. Nothing sent.
                    </span>
                  </>
                ) : (
                  <>
                    {ico(LinkSimple, 17)}
                    <span>Linking properties won’t contact anyone.</span>
                  </>
                )}
              </>
            )}
          </footer>
        )}
      </div>
    </dialog>
  );
}
