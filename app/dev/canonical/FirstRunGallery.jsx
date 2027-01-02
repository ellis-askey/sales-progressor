"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowCounterClockwise,
  CaretLeft,
  CaretRight,
  CaretDown,
  Moon,
  Sun,
  DeviceMobile,
  Desktop,
} from "@phosphor-icons/react";
import { cards } from "./AuthGallery";
import { FullAuthPreview } from "@/components/auth/AuthFrame";
import { saleOverlays, exampleConfig, fixture } from "./SaleGallery";
import SaleEntry from "@/components/add-sale/SaleEntry";
import WelcomeFrame from "@/components/welcome/WelcomeFrame";
import {
  ContinueWelcome,
  WelcomeReceipt,
} from "@/components/welcome/WelcomeProvider";
import letters from "./welcome-samples.json";
import styles from "./WelcomeGallery.module.css";
import "./first-run.css";

import { reviewParts } from "./WelcomeFixtures";
const samples = [];
function add(group, id, label, options = {}) {
  samples.push({ group, id, label, ...options });
}
for (const card of cards.filter((c) =>
  [
    "Registration",
    "Social registration",
    "Apple · private email",
    "Agency approval",
  ].includes(c.title),
)) {
  for (const state of card.states)
    add(
      card.title,
      (card.title + "-" + state).toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      state,
      { auth: () => card.render(state) },
    );
}
const welcome = (group, id, label, start, props = {}) =>
  add(group, id, label, { start, ...props });
for (const [id, label] of [
  ["intro", "Agency"],
  ["company", "Progression business"],
  ["linked", "Managed by a progressor"],
  ["team", "Team member"],
  ["replay", "Help replay"],
])
  welcome("Welcome film", id, label, "intro", { org: id === "company" });
for (const [time, label] of [
  [9, "Greeting"],
  [12, "Reminders"],
  [15, "Chase due"],
  [20, "Email"],
  [22, "Sent"],
  [25, "Buyer portal"],
  [27, "Confirmation"],
  [31, "Deadline"],
  [35, "Overdue"],
  [38, "Hub alert"],
  [46.9, "Saving choices"],
  [48.9, "Choices saved"],
  [54, "Contracts"],
])
  welcome("Film stills", "frame-" + time, label, "review", {
    frame: time * 60,
  });
for (const [id, label, mask] of [
  ["choices", "All selected", 31],
  ["off", "All off", 0],
  ["some", "Partial selection", 9],
  ["updates", "Updates only", 24],
  ["company-choices", "Progression business", 31],
  ["failed", "Save failure", 31],
])
  welcome("Email choices", id, label, "choices", {
    mask,
    org: id === "company-choices",
  });
const names = [
  "Buyer chase",
  "Seller chase",
  "Solicitor chase",
  "Raise enquiries · buyer",
  "Raise enquiries · solicitor",
  "Outstanding replies",
  "Weekly update · buyer",
  "Weekly update · seller",
  "Chain update",
];
for (const org of [false, true])
  Object.keys(letters[+org]).forEach((letter, i) =>
    welcome(
      org ? "Progressor emails" : "Agency emails",
      (org ? "company-" : "mail-") + letter,
      names[i],
      "choices",
      { letter, org },
    ),
  );
for (const [id, label] of [
  ["timing", "When is this sent?"],
  ["loading", "Loading email"],
  ["unavailable", "Preview unavailable"],
  ["sending", "Sending test"],
  ["sent", "Test sent"],
  ["test-error", "Test failed"],
])
  welcome("Email preview", id, label, "choices", { letter: "buyer" });
const addresses = [
  { street: "12 Rose Lane", town: "Pinner" },
  { street: "14 Rose Lane", town: "Pinner" },
];
for (const [id, label, options] of [
  ["exchange", "First exchange animation"],
  ["start", "First sale"],
  ["pricing", "How pricing works"],
  ["standard", "Without offer"],
  ["business", "Progression business", { org: true }],
  ["client", "First client needed", { org: true }],
  ["fee", "Client fee needed", { org: true }],
  ["postcode", "Postcode"],
  ["results", "Matching addresses", { results: addresses }],
  ["empty", "No matches", { results: [] }],
  ["offline", "Lookup unavailable", { results: [], offline: true }],
])
  welcome(
    "First sale",
    id,
    label,
    options?.results
      ? "postcode"
      : ["postcode", "exchange"].includes(id)
        ? id
        : "start",
    options,
  );
const sale = (id, label, params, group = "Sale file") =>
  add(group, "sale-" + id, label, {
    params: {
      mode: "first",
      focus: params.fields?._edit
        ? "slot-" + params.fields._edit
        : params.panel,
      ...params,
    },
  });
sale("entry", "Upload or enter address", { entry: true });
sale("extract", "Read memorandum", { extract: true });
const bare = {
  _started: false,
  buyer: "",
  seller: "",
  buyerEmail: "",
  sellerEmail: "",
  buyerInvite: false,
  sellerInvite: false,
  links: [],
  sellerReceived: false,
  buyerReceived: false,
};
sale("blank", "Property only", { fields: bare, fund: "" });
sale("tenure", "Choose tenure", { fields: { ...bare, tenure: "" }, fund: "" });
sale("mortgage", "Mortgage", { fund: "Mortgage" });
sale("cash-sale", "Cash from a sale", { fund: "Cash from a sale" });
sale("plan", "Sale plan", { plan: true, focus: "question" });
sale("lease", "Leasehold", { fields: { tenure: "Leasehold" } });
sale("shared", "Shared ownership", {
  fields: { tenure: "Leasehold", sharedOwnership: true },
});
sale("share", "Share of freehold", {
  fields: { tenure: "Leasehold", share: true },
});
sale("multiple", "Joint buyers and sellers", {
  fields: { buyer2: "Jamie Taylor", seller2: "Robin Morgan" },
});
sale("missing", "Missing contact details", {
  fields: { buyerEmail: "", sellerEmail: "" },
  mode: "out",
  review: true,
});
sale("details", "Extracted details", { source: true });
sale("checks", "Details to verify", {
  source: true,
  fields: { checks: ["price", "tenure"] },
});
for (const [edit, label] of [
  ["seller", "Seller"],
  ["buyer", "Buyer"],
  ["buyerLaw", "Buyer’s solicitor"],
  ["sellerLaw", "Seller’s solicitor"],
  ["buyerBroker", "Buyer’s broker"],
  ["sellerBroker", "Seller’s broker"],
])
  sale(
    edit,
    label,
    { fields: { _edit: edit, onward: true }, fund: "Mortgage" },
    "People",
  );
for (const [panel, label] of [
  ["team", "Team"],
  ["fees", "Fees"],
  ["extra", "Additional details"],
])
  sale(panel, label, { panel }, "Arrangements");
sale("handover", "Outsourcing", { panel: "team", mode: "out" }, "Arrangements");
sale(
  "external",
  "Another agent’s sale",
  { studio: "down", chain: { part: "external" } },
  "Client and chain",
);
sale(
  "unknown",
  "Address to follow",
  { studio: "down", chain: { part: "unknown" } },
  "Client and chain",
);
sale(
  "above",
  "Add above",
  { studio: "down", chain: { side: "up" } },
  "Client and chain",
);
sale("review", "Final review", { review: true, source: true }, "Review");
sale(
  "people",
  "People and documents",
  { review: true, sections: { people: true } },
  "Review",
);
for (const [mail, label] of [
  ["now", "On creation"],
  ["next", "Managed automatically"],
  ["hold", "Not sending"],
])
  sale(mail, label, { review: true, sections: { mail } }, "Review");
for (const item of saleOverlays)
  add(item.section, "overlay-" + item.id, item.name, {
    params: {
      mode: "first",
      ...item.params,
      ...(item.id === "exchange" ? { mode: "standard" } : {}),
    },
  });
sale("create", "Create first sale", { review: true, create: true }, "Creation");
sale(
  "slow",
  "Slow creation",
  { review: true, create: true, delay: "slow" },
  "Creation",
);
sale(
  "failure",
  "Creation failure",
  { review: true, create: true, delay: "error" },
  "Creation",
);
for (const [id, label] of [
  ["later", "Continue welcome"],
  ["resume", "Continue first sale"],
  ["receipt", "Sale added"],
  ["chain-failed", "Chain needs attention"],
  ["receipt-error", "Open failed"],
])
  add("Hub", id, label, { hub: true });
const groups = Array.from(new Set(samples.map((x) => x.group)));
samples.sort((a, b) => groups.indexOf(a.group) - groups.indexOf(b.group));
const find = (id) => samples.find((x) => x.id === id) || samples[0];
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function Sample({ item, dark, go, reset }) {
  const {
    id,
    auth,
    hub,
    params: p,
    start,
    mask = 31,
    org = false,
    letter,
    frame,
  } = item;
  const [error, fail] = useState(false);
  const [config, setConfig] = useState(null);
  useEffect(() => {
    if (!p) return;
    let disposed = false;
    const leave = () => go("start");
    const cfg =
      p.entry || p.extract
        ? fixture("first", dark, leave, () => go("receipt"), new Map())
        : exampleConfig({ id, params: p }, dark, leave);
    cfg.complete = () => go("receipt");
    if (p.delay)
      cfg.request = fixture(p.delay, dark, leave, leave, new Map()).request;
    if (p.extract) {
      fetch("/welcome/rose-lane.pdf")
        .then((r) => {
          if (!r.ok) throw Error();
          return r.blob();
        })
        .then((blob) => {
          if (!disposed)
            setConfig({
              ...cfg,
              handoff: {
                file: new File([blob], "Rose Lane.pdf", {
                  type: "application/pdf",
                }),
              },
            });
        })
        .catch(() => {
          if (!disposed) fail(true);
        });
    } else setConfig(cfg);
    return () => {
      disposed = true;
    };
  }, [p, dark, go, id]);
  if (error)
    return <button onClick={reset}>Couldn’t load this state. Retry</button>;
  if (auth)
    return <FullAuthPreview.Provider value>{auth()}</FullAuthPreview.Provider>;
  if (p) return config ? <SaleEntry config={config} /> : null;
  if (hub)
    return (
      <section className={styles.ending}>
        {id === "later" || id === "resume" ? (
          <ContinueWelcome
            account={{
              step: id === "later" ? "choices" : "client",
              kind: "agency",
            }}
            resume={() => go(id === "later" ? "choices" : "start")}
          />
        ) : (
          <WelcomeReceipt
            receipt={{
              address: "14 Rose Lane",
              id: "preview",
              chainFailed: id === "chain-failed",
              mos: true,
            }}
            notice={
              id === "receipt-error"
                ? "Couldn’t open the sale. Try again."
                : undefined
            }
            close={() => go("start")}
            open={() => go("sale-details")}
          />
        )}
      </section>
    );
  const short = ["linked", "team", "replay"].includes(id);
  const company = org ? "Orchard Progression" : "Rose & Vale";
  const actions = {
    identity: {
      first: "Ellis",
      name: "Ellis Askey",
      role: org ? "owner" : "director",
      org,
      company,
      logoUrl: org
        ? "/welcome/orchard-progression.svg"
        : "/welcome/rose-vale.svg",
    },
    mask,
    offer: id !== "standard",
    manage: !short,
    firstClient: id === "client",
    needsClientFee: id === "fee",
    replay: id === "replay",
    greeting:
      id === "linked"
        ? "Your progressor manages the follow-ups. Here’s how to keep track."
        : id === "replay"
          ? "See how reminders, replies and your Hub work together."
          : short
            ? "See how your team keeps sales moving, from reminders to replies."
            : undefined,
    outro: short ? "Your team’s settings stay as they are." : undefined,
    accountEmail: "ellis@example.com",
    restart: reset,
    draft: () => {},
    confirm: async () => {
      await wait(480);
      return id !== "failed";
    },
    test: async () => {
      await wait(800);
      return id === "test-error"
        ? "The connection dropped. Check your inbox before retrying."
        : null;
    },
    lookup: async () => {
      await wait(260);
      return addresses;
    },
    preview: async (key) => {
      await wait(id === "loading" ? 6000 : 120);
      if (id === "unavailable") throw Error();
      return {
        ...letters[+org][key],
        from: "Ellis at " + company + " <updates@thesalesprogressor.co.uk>",
      };
    },
    leave: (intent) =>
      go(
        {
          later: "later",
          manual: intent.street ? "sale-details" : "overlay-manual",
          memo: "sale-extract",
          client: "overlay-agency",
          hub: "later",
        }[intent.kind] || "start",
      ),
    inspection: {
      letter,
      saveFailed: id === "failed",
      timing: id === "timing",
      pricing: id === "pricing",
      postcode: item.results ? "HA5 3QP" : "",
      results: item.results,
      offline: item.offline,
      test:
        id === "test-error"
          ? "failed"
          : id === "sending"
            ? "posting"
            : id === "sent"
              ? id
              : null,
    },
    fixture: !!frame,
    fixtures: frame ? reviewParts : undefined,
    letters,
  };
  return (
    <WelcomeFrame
      actions={actions}
      start={"#" + start}
      dark={dark}
      review={frame ? "still=1&f=" + frame : undefined}
      onError={() => fail(true)}
    />
  );
}

function requestState(id) {
  parent.postMessage({ type: "first-run:go", id }, location.origin);
}
function Inspector() {
  const [state, set] = useState(null);
  useEffect(() => {
    function receive(e) {
      if (
        e.origin === location.origin &&
        e.source === parent &&
        e.data?.type === "first-run:show"
      )
        set(e.data);
    }
    addEventListener("message", receive);
    parent.postMessage({ type: "first-run:ready" }, location.origin);
    return () => removeEventListener("message", receive);
  }, []);
  if (!state) return null;
  return (
    <div
      className="agent-shell-root first-run-view"
      data-theme={state.dark ? "dark" : "light"}
    >
      <Sample
        key={state.revision}
        item={find(state.id)}
        dark={state.dark}
        go={requestState}
        reset={() => requestState(state.id)}
      />
    </div>
  );
}

// Keep native dialogs, keyboard focus and viewport breakpoints inside the specimen.
function Browser({ query }) {
  const [item, select] = useState(() =>
    find(query.get("state") || "registration-your-details"),
  );
  const [dark, toggle] = useState(query.get("night") === "1");
  const [phone, resize] = useState(query.get("width") === "phone");
  const [revision, refresh] = useState(0);
  const [ready, loaded] = useState(false);
  const target = useRef(null);
  const index = samples.indexOf(item);
  function go(next) {
    select(next);
    refresh((x) => x + 1);
  }
  useEffect(() => {
    const receive = (e) => {
      if (
        e.origin !== location.origin ||
        e.source !== target.current?.contentWindow
      )
        return;
      if (e.data?.type === "first-run:ready") loaded(true);
      if (e.data?.type === "first-run:go") go(find(e.data.id));
    };
    addEventListener("message", receive);
    return () => removeEventListener("message", receive);
  }, []);
  useEffect(() => {
    const url = new URL(location.href);
    url.searchParams.set("state", item.id);
    url.searchParams.set("night", dark ? "1" : "0");
    if (phone) url.searchParams.set("width", "phone");
    else url.searchParams.delete("width");
    history.replaceState(history.state, "", url);
  }, [item, dark, phone]);
  useEffect(() => {
    if (ready)
      target.current.contentWindow.postMessage(
        {
          type: "first-run:show",
          id: item.id,
          dark,
          revision: revision + "-" + dark,
        },
        location.origin,
      );
  }, [ready, item, dark, revision]);
  const move = (offset) =>
    go(samples[(index + offset + samples.length) % samples.length]);
  return (
    <main
      className={styles.studio + " first-run"}
      data-theme={dark ? "dark" : "light"}
    >
      <nav aria-label="First sale states">
        <a href="/dev/canonical" aria-label="Back to Canonical">
          <ArrowLeft />
        </a>
        <button aria-label="Previous state" onClick={() => move(-1)}>
          <CaretLeft />
        </button>
        <label>
          <select
            aria-label="Choose a state"
            value={item.id}
            onChange={(e) => go(find(e.target.value))}
          >
            {samples
              .filter((x) => x.group === item.group)
              .map((x) => (
                <option value={x.id} key={x.id}>
                  {x.label}
                </option>
              ))}
          </select>
          <CaretDown size={14} />
        </label>
        <button aria-label="Next state" onClick={() => move(1)}>
          <CaretRight />
        </button>
        <button aria-label="Replay state" onClick={() => go(item)}>
          <ArrowCounterClockwise />
        </button>
        <button
          className="phone-width"
          aria-label="Phone width"
          aria-pressed={phone}
          onClick={() => resize(!phone)}
        >
          {phone ? <Desktop /> : <DeviceMobile />}
        </button>
        <button aria-label="Change theme" onClick={() => toggle(!dark)}>
          {dark ? <Sun /> : <Moon />}
        </button>
        <a className="walk" href="/dev/canonical?view=welcome">
          Walkthrough
        </a>
        <div className="sample-status">
          <label>
            <select
              aria-label="Jump to section"
              value={item.group}
              onChange={(e) =>
                go(samples.find((x) => x.group === e.target.value))
              }
            >
              {groups.map((group) => (
                <option key={group}>{group}</option>
              ))}
            </select>
            <CaretDown size={12} />
          </label>
          <output>
            {index + 1} / {samples.length} · Sample data only
          </output>
        </div>
      </nav>
      <iframe
        ref={target}
        title="First sale preview"
        src="/dev/canonical?view=first-run&inspect=sample"
        style={{ width: phone ? "min(100%,390px)" : "100%" }}
      />
    </main>
  );
}
export function FirstRunGallery() {
  const [query, init] = useState(null);
  useEffect(() => init(new URLSearchParams(location.search)), []);
  if (!query) return null;
  return query.get("inspect") === "sample" ? (
    <Inspector />
  ) : (
    <Browser query={query} />
  );
}
