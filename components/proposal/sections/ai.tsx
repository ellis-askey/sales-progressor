"use client";

import { useState } from "react";
import { Chapter } from "./_section";
import { Eyebrow, Pull, Chip, Reveal } from "../ui";
import { useBeacon } from "../analytics-client";

const DOMAINS = ["Transactions", "Chains", "Forms", "Tasks", "Documents", "Communications", "Reporting", "Contacts", "Workflows"];

interface Demo { id: string; prompt: string; response: string; trace: string; write: boolean }
const DEMOS: Demo[] = [
  { id: "attention", prompt: "Review every active sale and tell me which ones need attention.", response: "4 of 23 active sales need attention: two stalled on enquiries for over 14 days, one awaiting a mortgage offer past its target date, and one with no update in 10 days. Everything else is on track.", trace: "Reads active transactions and applies the risk rules. Read-only — nothing changes.", write: false },
  { id: "drafts", prompt: "Draft an update for every buyer waiting on searches.", response: "Drafted 6 buyer updates for sales awaiting search results. Each is personalised to its file and queued for your review — nothing is sent until you approve it.", trace: "Reads the 6 relevant files, drafts copy, and holds each for human approval before any send.", write: false },
  { id: "forecast", prompt: "Which chains are likely to exchange this month?", response: "3 chains look likely to exchange this month, 2 are borderline pending replies to enquiries, and 1 is at risk. Based on milestone progress and historical timings.", trace: "Reads chain and milestone data and runs the forecast. Read-only.", write: false },
  { id: "tasks", prompt: "Create tasks for outstanding enquiries that haven't been chased.", response: "Found 5 enquiries with no chase in 7+ days and created a task for each, assigned to the file owner and due tomorrow.", trace: "Reads enquiries, then writes 5 tasks — a sensitive action, so it's permissioned, logged and reversible.", write: true },
  { id: "delays", prompt: "Show me the most common causes of delays across our transactions.", response: "Across 142 completed sales, the top delay causes were management packs (28%), enquiry turnaround (24%) and mortgage offers (19%).", trace: "Aggregates historical data, effectively anonymised where needed. Read-only.", write: false },
];

export function Ai() {
  const { track } = useBeacon();
  const [id, setId] = useState(DEMOS[0].id);
  const active = DEMOS.find((d) => d.id === id)!;
  const pick = (d: string) => { setId(d); track("section_expand", { sectionId: "ai", detail: `demo:${d}` }); };

  return (
    <Chapter id="ai" feature frame="wide">
      <header className="prop-head" style={{ maxWidth: "50rem" }}>
        <Eyebrow num="10">Source of truth</Eyebrow>
        <p className="prop-statement" style={{ marginTop: "1rem" }}>The operational source of truth.</p>
      </header>

      <Pull style={{ color: "var(--prop-coral-soft)", maxWidth: "24ch", margin: "0 0 clamp(2.5rem,5vw,3.5rem)", fontStyle: "normal", fontWeight: 460 }}>
        We&rsquo;re not trying to build a better AI assistant. We&rsquo;re building the infrastructure that makes AI useful within estate agency.
      </Pull>

      <div className="prop-ai-top">
        <div className="prop-flow" style={{ maxWidth: "36rem" }}>
          <p className="prop-body">Businesses are going to increasingly operate through AI assistants — Claude, ChatGPT and whatever follows — connected to the systems they already rely on. Competing with those assistants is the wrong race. The opportunity is for TSP to be the thing they connect to: the operational source of truth for an estate agency.</p>
          <p className="prop-body">The connection runs through the <strong>Model Context Protocol (MCP)</strong> — an emerging open standard that lets a compatible AI assistant securely discover and use the tools and data a system chooses to expose. TSP would expose its authorised actions through MCP, so that in time virtually every authorised action available through the TSP interface can also be carried out through an assistant: reviewing active sales, drafting client updates, managing tasks, producing reports, surfacing likely blockers.</p>
          <p className="prop-body">Crucially, TSP stays responsible for the things that matter in a regulated, sensitive business: the authoritative information, the business logic, the permissions, the auditability, the security, the workflows, and the human interface. The assistant is a way in; TSP enforces the rules.</p>
        </div>

        <Reveal className="prop-ai-arch">
          <div className="prop-ai-row">
            <div className="prop-ai-box">Claude</div>
            <div className="prop-ai-box">ChatGPT</div>
          </div>
          <Arrow />
          <div className="prop-ai-mcp"><strong style={{ color: "var(--prop-coral-soft)" }}>Secure MCP</strong> · authorised access · permissions · audit</div>
          <Arrow />
          <div className="prop-ai-core">
            <div className="prop-h3" style={{ color: "#fff", fontSize: "1.25rem" }}>TSP</div>
            <div style={{ color: "rgba(255,255,255,0.85)", fontSize: "0.8rem", marginTop: 3 }}>Data · logic · permissions · audit</div>
          </div>
          <div className="prop-ai-domains">{DOMAINS.map((d) => <span key={d} className="prop-ai-domain">{d}</span>)}</div>
          <Arrow />
          <div className="prop-ai-row">
            <div className="prop-ai-box" style={{ display: "block", textAlign: "center", padding: "0.8rem" }}><strong style={{ color: "var(--prop-night-ink)", fontSize: "0.85rem" }}>Agency interface</strong><div className="prop-caption" style={{ fontSize: "0.72rem" }}>Directors, staff, progressors</div></div>
            <div className="prop-ai-box" style={{ display: "block", textAlign: "center", padding: "0.8rem" }}><strong style={{ color: "var(--prop-night-ink)", fontSize: "0.85rem" }}>Client & partner portals</strong><div className="prop-caption" style={{ fontSize: "0.72rem" }}>Buyers, sellers, professionals</div></div>
          </div>
        </Reveal>
      </div>

      {/* Demos */}
      <div style={{ marginTop: "clamp(3rem, 6vw, 5rem)" }}>
        <h3 className="prop-h2" style={{ color: "var(--prop-night-ink)", marginBottom: "1.4rem" }}>What that could feel like</h3>
        <div className="prop-ai-demo">
          <div className="prop-ai-prompts">
            {DEMOS.map((d) => (
              <button key={d.id} className="prop-ai-prompt" data-active={d.id === id} onClick={() => pick(d.id)}>
                <span style={{ color: "var(--prop-coral-soft)", flexShrink: 0 }}>›</span><span>{d.prompt}</span>
              </button>
            ))}
          </div>
          <div className="prop-card prop-card--pad prop-ai-response" aria-live="polite">
            <div className="prop-flex" style={{ gap: 10, alignItems: "flex-start", marginBottom: "1rem" }}>
              <span style={{ width: 26, height: 26, borderRadius: 7, background: "var(--prop-coral)", color: "#fff", display: "grid", placeItems: "center", fontWeight: 700, fontSize: 11, flexShrink: 0 }}>AI</span>
              <p className="prop-body" style={{ fontSize: "0.98rem", color: "var(--prop-night-ink)" }}>{active.prompt}</p>
            </div>
            <div className="prop-inset" style={{ padding: "1rem 1.1rem", marginBottom: "1rem" }}><p className="prop-body" style={{ fontSize: "0.98rem", color: "var(--prop-night-ink)" }}>{active.response}</p></div>
            <p className="prop-caption" style={{ marginBottom: "0.9rem" }}><strong style={{ color: "var(--prop-night-ink-2)" }}>How TSP handles it:</strong> {active.trace}</p>
            <div className="prop-wrap"><Chip>Authorised</Chip><Chip>Tenant-isolated</Chip><Chip>Audited</Chip>{active.write && <Chip tone="coral">Human approval</Chip>}</div>
          </div>
        </div>
        <p className="prop-fnote" style={{ marginTop: "1.25rem" }}>Deterministic demonstrations on fictional data — not live AI requests, and not evidence every capability exists today. Secure MCP connectivity is a future capability and a strategic ambition. All of it depends on tenant isolation, least-privilege permissions, approved data use, full auditability and human approval for anything sensitive.</p>
      </div>

      <style>{`
        .prop-ai-top { display: grid; grid-template-columns: 1fr minmax(0, 340px); gap: clamp(1.5rem, 4vw, 3.5rem); align-items: center; }
        .prop-ai-arch { display: flex; flex-direction: column; align-items: center; gap: 0.5rem; }
        .prop-ai-row { display: grid; grid-template-columns: 1fr 1fr; gap: 0.7rem; width: 100%; }
        .prop-ai-box { background: rgba(255,255,255,0.05); border: 1px solid var(--prop-night-line); border-radius: 10px; display: grid; place-items: center; min-height: 48px; font-weight: 600; color: var(--prop-night-ink); }
        .prop-ai-mcp { background: var(--prop-night-2); border: 1px solid var(--prop-night-line); border-radius: 10px; padding: 0.65rem 1rem; font-size: 0.78rem; text-align: center; width: 100%; color: var(--prop-night-ink-2); }
        .prop-ai-core { background: linear-gradient(135deg, var(--prop-coral-soft), var(--prop-coral-deep)); border-radius: 12px; padding: 1.1rem; text-align: center; width: 100%; }
        .prop-ai-domains { display: flex; flex-wrap: wrap; gap: 4px; justify-content: center; margin: 0.3rem 0; }
        .prop-ai-domain { font-size: 0.68rem; color: var(--prop-night-ink-2); background: rgba(255,255,255,0.04); border: 1px solid var(--prop-night-line); border-radius: 999px; padding: 0.22rem 0.55rem; }
        .prop-ai-demo { display: grid; grid-template-columns: 0.9fr 1.1fr; gap: clamp(1rem, 2.5vw, 1.5rem); align-items: start; }
        .prop-ai-prompts { display: flex; flex-direction: column; gap: 6px; }
        .prop-ai-prompt { display: flex; gap: 8px; text-align: left; font-family: inherit; font-size: 0.92rem; color: var(--prop-night-ink-2); background: rgba(255,255,255,0.03); border: 1px solid var(--prop-night-line); border-radius: 10px; padding: 0.75rem 0.9rem; cursor: pointer; transition: all 0.15s ease; }
        .prop-ai-prompt:hover { border-color: rgba(255,255,255,0.28); }
        .prop-ai-prompt[data-active="true"] { border-color: var(--prop-coral); color: var(--prop-night-ink); background: rgba(255,138,101,0.08); }
        @media (max-width: 880px) { .prop-ai-top { grid-template-columns: 1fr; } .prop-ai-arch { max-width: 420px; margin-inline: auto; } }
        @media (max-width: 760px) { .prop-ai-demo { grid-template-columns: 1fr; } }
      `}</style>
    </Chapter>
  );
}

function Arrow() {
  return <svg width="16" height="22" viewBox="0 0 16 22" fill="none" aria-hidden><path d="M8 0v16m0 0l-4-4m4 4l4-4" stroke="var(--prop-coral-soft)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
