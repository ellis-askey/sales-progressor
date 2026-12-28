"use client";
import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/arc/button/button";
import { ArrowLeft, ArrowClockwise, Moon, Sun } from "@phosphor-icons/react";
import SaleEntry from "@/components/add-sale/SaleEntry";

function fixture(mode, dark, leave, complete, rows) {
  const business = mode === "client";
  const agency = { id: "demo-office", agency: "Rose & Vale", rate: { type: "flat", pence: 30000 } };
  const person = { id: "demo-agent", name: "Sam Morgan" };
  const files = new Map();
  const mail = { mask: 31, design: {}, agentAdd: true, ownAdd: true };
  return {
    actor: person.name,
    canonical: true,
    entry: business ? "client" : mode === "first" ? "welcome" : "new",
    clients: [agency],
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
          <Button variant="ghost" onClick={() => toggle(!dark)}>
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
      </section>
      {session && <SaleEntry config={session} />}
    </main>
  );
}
