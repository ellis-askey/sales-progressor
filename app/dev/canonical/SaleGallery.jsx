"use client";
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { revealTheme } from "@/components/ui/theme-reveal";
import Link from "next/link";
import { Button } from "@/components/arc/button/button";
import { ArrowLeft, ArrowClockwise, Moon, Sun } from "@phosphor-icons/react";
import SaleEntry from "@/components/add-sale/SaleEntry";

export function fixture(mode, dark, leave, complete, rows) {
  const business = mode === "client";
  const agency = { id: "demo-office", agency: "Rose & Vale", rate: { type: "flat", pence: 30000 } };
  const person = { id: "demo-agent", name: "Sam Morgan" };
  const files = new Map();
  const mail = { mask: 31, design: {}, agentAdd: true, ownAdd: true };
  return {
    actor: person.name,
    canonical: true,
    entry: business ? "client" : mode === "first" ? "welcome" : "new",
    clients: business ? [agency, { ...agency, id: "second-office", agency: "Park Lane", rate: null }] : [agency],
    agencyId: agency.id,
    canDesign: true,
    isDirector: !business,
    profile: business ? "owner" : "director",
    dark,
    agents: [person],
    team: [person],
    initialDrafts: [],
    allowance: mode === "first",
    firms: [{ id: "partner", agency: "Willow Progression", rate: { type: "flat", pence: 25000 }, mail }],
    defaultProgressedBy: mode === "out" ? "progressor" : "agent",
    pricingVersion: "2027-01_flat_fifty",
    brokers: [],
    solicitors: [],
    mail,
    leave,
    complete,
    open: leave,
    openBilling: leave,
    publishableKey: "",
    upload: async (f) => {
      const path = URL.createObjectURL(f);
      files.set(path, f);
      return { path, type: f.type, name: f.name, size: f.size };
    },
    request: async (op, body = {}) => {
      if (op === "list") return { rows: Array.from(rows.values()).sort((a, b) => b.at - a.at) };
      if (op === "read") return { url: body.path };
      if (op === "save") {
        const revision = body.revision + 1;
        rows.set(body.id, { ...body.payload, id: body.id, revision, at: Date.now(), agencyId: agency.id, agency });
        return { revision };
      }
      if (op === "chain")
        return {
          files: [
            {
              uid: "related",
              kind: "file",
              street: "6 The Crescent",
              town: "Maldon",
              pc: "CM9 5HA",
              agent: person.name,
              stage: "Active",
            },
          ],
        };
      if (op === "status") return { result: { id: "example" } };
      if (op === "discard") {
        rows.delete(body.id);
        return {};
      }
      if (op === "create") {
        await new Promise((resolve) => setTimeout(resolve, mode === "slow" ? 6100 : 680));
        if (mode === "error") return { result: { error: "We couldn’t confirm the save. Your draft is safe." } };
        rows.delete(body.id);
        return {
          result: {
            id: "example",
            chainFailed: mode === "chain",
            failed: mode === "invite" ? ["alex@example.com"] : [],
          },
        };
      }
      return {};
    },
  };
}
const scenes = [
  ["first", "First sale from Welcome"],
  ["standard", "New sale"],
  ["out", "Outsourced handover"],
  ["client", "Progression business"],
  ["slow", "Slow creation"],
  ["error", "Save failure"],
  ["chain", "Chain needs attention"],
  ["invite", "Invitation failure"],
];
export function SaleGallery() {
  const [session, start] = useState(null),
    [dark, toggle] = useState(false),
    [end, finish] = useState(""),
    [drafts] = useState(() => new Map());
  async function show(mode, memo = false) {
    if (!drafts.has(mode)) drafts.set(mode, new Map());
    const cfg = fixture(
      mode,
      dark,
      () => start(null),
      () => {
        start(null);
        finish(mode);
      },
      drafts.get(mode),
    );
    if (memo) {
      const blob = await fetch("/welcome/rose-lane.pdf").then((r) => r.blob());
      cfg.handoff = { file: new File([blob], "Rose Lane.pdf", { type: "application/pdf" }) };
    }
    start(cfg);
  }
  return (
    <main
      data-theme={dark ? "dark" : "light"}
      className="agent-shell-root min-h-screen p-5 sm:p-10"
      style={{ background: "var(--agent-bg-base)", color: "var(--agent-text-primary)" }}
    >
      <section className="mx-auto max-w-4xl">
        <div className="flex items-center justify-between">
          <Link className="inline-flex items-center gap-2" href="/dev/canonical">
            <ArrowLeft />
            Canonical
          </Link>
          <Button
            variant="ghost"
            onClick={(e) => revealTheme(e.currentTarget, () => flushSync(() => toggle((v) => !v)))}
          >
            {dark ? <Sun /> : <Moon />}
            {dark ? "Light" : "Dark"}
          </Button>
        </div>
        <h1 className="mt-10 text-3xl font-medium tracking-tight">Add a sale</h1>
        <p className="mt-3 mb-7">These examples stay in this tab. No sale is created and no email is sent.</p>
        {end && (
          <section className="glass-card mb-5 flex items-center justify-between gap-3 p-4" role="status">
            <span>
              {end === "first" ? "First sale added · Continue to the Hub" : "Sale added · Open the property file"}
            </span>
            <Button onClick={() => show(end)}>
              <ArrowClockwise />
              Replay
            </Button>
          </section>
        )}
        <div className="grid sm:grid-cols-2 gap-4">
          {scenes.map(([k, label]) => (
            <section key={k} className="glass-card p-5">
              <h2 className="mb-4 font-medium text-lg">{label}</h2>
              <div className="flex gap-2 flex-wrap">
                <Button onClick={() => show(k)}>Open</Button>
                <Button variant="ghost" onClick={() => show(k, true)}>
                  Use sample memo
                </Button>
              </div>
            </section>
          ))}
        </div>
        <SaleOverlays dark={dark} />
      </section>
      {session && <SaleEntry config={session} />}
    </main>
  );
}

// Both Canonical entry points pass only local state into the application's renderers.
// No click-through script and no second implementation of any overlay.
const existing = {
  duplicateId: "related",
  assignedTo: "Sam Morgan",
  inChain: true,
  previousPurchasePrice: 61000000,
  fileTenure: "freehold",
  fileVendorName: "Alex Taylor",
};
const paper = {
  name: "Rose Lane memorandum.pdf",
  path: "/welcome/rose-lane.pdf",
  type: "application/pdf",
  size: 70164,
};
const demoLinks = [
  {
    uid: "related",
    side: "up",
    kind: "file",
    street: "6 The Crescent",
    town: "Maldon",
    pc: "CM9 5HA",
    agent: "Sam Morgan",
  },
  {
    uid: "outside",
    side: "down",
    kind: "external",
    street: "8 Maple Court",
    town: "Pinner",
    pc: "HA5 3LP",
    agent: "Chris Jones",
    firm: "Oak & Co",
    email: "agent@example.com",
    invite: true,
  },
  { uid: "unknown", side: "down", kind: "unknown", street: "", pc: "", firm: "", agent: "", email: "", invite: false },
];
const form = {
  street: "14 Rose Lane",
  town: "Pinner",
  pc: "HA5 3QP",
  price: "625000",
  tenure: "Freehold",
  buyer: "Alex Taylor",
  buyerEmail: "alex@example.com",
  buyerInvite: true,
  seller: "Sam Morgan",
  sellerEmail: "sam@example.com",
  sellerInvite: true,
  links: demoLinks,
  provider: "partner",
  buyerReceived: true,
  sellerReceived: true,
  vat: "plus",
  basis: "fixed",
  _started: true,
};
const sections = [
  [
    "Property and memorandum",
    [
      ["search", "Find the property", { home: "post" }],
      ["manual", "Enter manually", { home: "manual" }],
      ["property", "Property details", { modal: "property", source: true }],
      ["original", "Original memorandum", { modal: "original", source: true }],
      ["verify", "Check against the memo", { modal: "verify", source: true }],
      ["read", "Unable to read memo", { home: "error" }],
      ["paper", "Supporting document", { paper: true, panel: "extra" }],
      ...[["multi", "Multi-page PDF"], ["image", "Image attachment"], ["loading", "Opening attachment"],
        ["error", "Preview unavailable · retry"], ["expanded", "Expanded document"]].map(([key, label]) =>
          ["paper-" + key, label, { paper: key, panel: "extra" }]),
    ],
  ],
  [
    "Client and chain",
    [
      ["agency", "Client agency", { mode: "client", home: "agency" }],
      ["switch", "Change agency with linked sales", { mode: "client", swap: true, panel: "team" }],
      ["chain", "Property chain", { studio: "list" }, "drawer"],
      ["order", "Chain order", { studio: "map" }, "drawer"],
      ["side", "Add above or below", { studio: "list", chain: { menu: true } }, "menu"],
      ["link", "Link an existing sale", { studio: "down" }, "drawer"],
      ["edit-link", "Edit or move a property", { studio: "list", chain: { edit: true } }, "drawer"],
      ["remove-link", "Remove a chain property", { studio: "list", chain: { edit: true, remove: true } }, "drawer"],
    ],
  ],
  [
    "Emails and invitations",
    [
      ["proof", "Portal invitation", { letter: { kind: "portal" } }],
      ["proof-limited", "Invitation without branding permissions", { limited: true, letter: { kind: "portal" } }],
      ["address", "Change recipient", { letter: { kind: "portal", tab: "address" } }],
      ["once", "Edit this email", { letter: { kind: "portal", tab: "words" } }],
      ["template", "Edit shared template", { letter: { kind: "portal", tab: "words", shared: true } }],
      ["design", "Email design", { letter: { kind: "portal", tab: "style" } }],
      ["discard", "Discard email edits", { letter: { kind: "portal", tab: "words", discard: true } }],
      ["intro", "Handover introduction", { mode: "out", letter: { kind: "intro" } }],
      ["agent", "Chain invitation", { letter: { kind: "chain" } }],
      ["chase", "Client chase", { letter: { kind: "chase" } }],
      ["solicitor", "Solicitor chase", { letter: { kind: "solicitor" } }],
      ["enquiry", "Enquiry chase", { letter: { kind: "enquiry" } }],
      ["weekly", "Weekly update", { letter: { kind: "weekly" } }],
      ["updates", "Chain update", { letter: { kind: "updates" } }],
    ],
  ],
  [
    "Drafts, fees and review",
    [
      ["drafts", "Your drafts", { library: "drafts" }],
      ["remove", "Remove draft", { library: "remove" }],
      ["leave", "Finish later", { sheet: "leave" }],
      ["receipt", "Memo receipt", { sheet: "memo" }],
      ["cost", "First exchange free", { mode: "first", sheet: "cost" }],
      ["exchange", "Exchange fee", { sheet: "cost" }],
      ["terms", "Progression fee", { mode: "out", sheet: "cost" }],
      ["rate", "Client fee", { mode: "client", sheet: "cost" }],
      ["duplicate", "Duplicate address", { sheet: "duplicate", existing }],
      ["relist", "New buyer for existing sale", { sheet: "duplicate", existing: { ...existing, relistable: true } }],
      ["transfer", "Add new buyer and transfer documents", { transfer: true }],
      ["transfer-check", "Buyer added with outstanding checks", { transfer: true, followUp: true }],
      ["separate", "Create a separate sale", { sheet: "separate", existing }],
      ["billing", "Add a payment card", { sheet: "billing" }],
      ["director", "Ask the director to add a card", { sheet: "billing", limited: true }],
      ["card", "Business card requirement", { mode: "client", gate: true }],
      ["paused", "Paused plan", { mode: "client", gate: true, paused: true }],
    ],
  ],
  [
    "Confirmations",
    [
      ["recipient-saved", "One-off email saved", { notification: "Email saved" }, "notification"],
      ["design-saved", "Email design saved", { notification: "Email design saved" }, "notification"],
      ["shared-saved", "Shared template saved", { notification: "Template saved" }, "notification"],
      ["updated", "Review updated", { notification: "Review updated" }, "notification"],
      ["image-error", "Photo upload problem", { snack: "Choose a JPG, PNG or WebP under 10 MB." }, "notification"],
    ],
  ],
  [
    "Saving and recovery",
    [
      ["changed", "Review changed settings", { sheet: "changed" }],
      ["uncertain", "Check sale status", { sheet: "uncertain" }],
      ["incomplete", "Saved with outstanding steps", { outcome: { incomplete: true } }],
      ["hold", "Handover on hold", { mode: "out", outcome: { held: true } }],
      ["intro-failed", "Introduction not queued", { outcome: { introductionFailed: true } }],
      ["invite-failed", "Portal invitation failure", { outcome: { failed: ["alex@example.com"] } }],
      ["chain-failed", "Chain needs attention", { outcome: { chainFailed: true } }],
      ["agent-failed", "Chain invitation failure", { outcome: { chainInvitesFailed: ["agent@example.com"] } }],
    ],
  ],
];
export const saleOverlays = sections.flatMap(([section, items]) =>
  items.map(([id, name, params, type = "modal"]) => ({ section, id, name, params, type })),
);

export function exampleConfig({ id, params: p }, dark, leave) {
  const rows = new Map();
  const cfg = fixture(p.mode || "standard", dark, leave, leave, rows);
  const memo = { ...paper, name: "Rose Lane.pdf" };
  const attachment = p.paper === "image"
    ? { name: "14 Rose Lane.jpg", path: "/welcome/rose-lane.jpg", size: 245560, type: "image/jpeg" }
    : ["expanded", "multi"].includes(p.paper)
      ? { ...paper, name: "Rose Lane pack.pdf", path: "/welcome/rose-lane-pack.pdf", size: 70887 }
      : paper;
  if (["loading", "error"].includes(p.paper)) {
    const request = cfg.request;
    let failed = false;
    cfg.request = async (op, body) => {
      if (op === "read" && p.paper === "loading") await new Promise(resolve => setTimeout(resolve, 6000));
      if (op === "read" && p.paper === "error" && !failed) {
        failed = true;
        throw new Error("Sample attachment unavailable");
      }
      return request(op, body);
    };
  }
  const d = {
    ...form,
    ...p.fields,
    ...(p.letter
      ? { buyerLaw: { name: "Maple Law", handler: "Robin Shaw", email: "legal@example.com", phone: "", matched: true } }
      : {}),
    ...(p.paper || p.transfer ? { papers: [attachment] } : {}),
    ...(p.source || p.transfer ? { file: memo.name, memo } : {}),
    ...(p.transfer ? { buyer2: "Jamie Taylor", buyer2Email: "jamie@example.com" } : {}),
    ...(p.modal === "verify" ? { checks: ["tenure"] } : {}),
    ...(p.modal === "property" ? { tenure: "Leasehold" } : {}),
  };
  const row = {
    id: "example-" + id,
    agencyId: cfg.agencyId,
    at: Date.now(),
    revision: 1,
    entry: cfg.entry,
    d,
    s: { ...d, tenure: "Freehold" },
    example: p,
    review: !!(p.review || p.sheet || p.notification || p.letter || p.outcome || p.transfer),
    fund: p.fund ?? "Cash",
    out: p.mode === "out",
    studio: p.studio,
    sections: p.sections,
    panel: p.panel,
  };
  if (p.limited) Object.assign(cfg, { isDirector: false, canDesign: false, profile: "negotiator" });
  if (p.library) rows.set(row.id, { ...row, example: undefined });
  if (p.gate) {
    cfg.cardGatePreview = { dueTodayPence: 3200, daysLeft: 16, monthLabel: "December", nextPaymentLabel: "1 January" };
    if (p.paused)
      cfg.salesNotice = {
        title: "Sales are on hold",
        body: "Ask your business owner to restart the plan before adding a sale.",
      };
  }
  cfg.specimen = { ...p, row: p.home || p.library || p.gate ? null : row };
  return cfg;
}

/** @param {{query?:string, typeFilter?:string, dark?:boolean, verification?:ReturnType<typeof import("../sheets/_lib/useVerification").useVerification>}} props */
export function SaleOverlays({ query = "", typeFilter = "all", dark, verification }) {
  const [session, open] = useState(null);
  const show = (item) =>
    open(exampleConfig(item, dark ?? document.documentElement.dataset.theme === "dark", () => open(null)));
  useEffect(() => {
    const key = new URLSearchParams(location.search).get("overlay");
    const match = saleOverlays.find((x) => x.id === key);
    if (match) show(match);
  }, []);
  useEffect(() => {
    if (!session) return;
    let seen = false,
      timer;
    const watch = () => {
      if (
        document.querySelector(
          ".sale-intake dialog[open], [role=dialog][aria-modal=true], .sale-intake .p4-island, .sale-intake .snack",
        )
      ) {
        seen = true;
        clearTimeout(timer);
        timer = null;
      } else if (seen && !timer) timer = setTimeout(() => open(null), 180);
    };
    watch();
    const observer = new MutationObserver(watch);
    observer.observe(document.body, { subtree: true, childList: true, attributeFilter: ["open"] });
    const esc = (e) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open],[role=dialog][aria-modal=true]")) open(null);
    };
    document.addEventListener("keydown", esc);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
      document.removeEventListener("keydown", esc);
    };
  }, [session]);
  const matches = filterSaleOverlays(query, typeFilter);
  if (!matches.length && !session) return null;
  return (
    <section className="mt-7 space-y-4" aria-label="Add Sale overlays">
      <div className="flex gap-3 items-center">
        <h2 className="text-lg font-medium">Add Sale overlays</h2>
        <span className="text-sm text-[var(--agent-text-muted)]">{matches.length}</span>
      </div>
      {sections.map(([section]) => {
        const items = matches.filter((x) => x.section === section);
        if (!items.length) return null;
        return (
          <div key={section} className="space-y-2">
            <h3 className="text-sm text-[var(--agent-text-secondary)]">{section}</h3>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((item) => (
                <div className="glass-card flex items-center gap-1 px-2 py-1" key={item.id}>
                  <Button
                    variant="ghost"
                    className="min-w-0 flex-1 !justify-start"
                    data-sale-example={item.id}
                    onClick={() => show(item)}
                  >
                    {item.name}
                  </Button>
                  <span className="rounded-full bg-[var(--agent-success-soft)] px-2 py-1 text-xs text-[var(--agent-success)]">
                    New
                  </span>
                  {verification && (
                    <button
                      type="button"
                      aria-label={"Verify " + item.name}
                      aria-pressed={verification.isVerified("sale-" + item.id)}
                      onClick={() => verification.toggle("sale-" + item.id)}
                      className="h-9 w-9 shrink-0 rounded-full text-sm"
                      style={{ color: "var(--agent-success)" }}
                    >
                      {verification.isVerified("sale-" + item.id) ? "✓" : "○"}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })}
      {session && <SaleEntry config={session} />}
    </section>
  );
}
export function filterSaleOverlays(query, type) {
  return saleOverlays.filter(
    (x) =>
      (type === "all" || type === x.type) &&
      ("Add Sale " + x.section + " " + x.name + " " + x.type).toLowerCase().includes(query.toLowerCase().trim()),
  );
}
