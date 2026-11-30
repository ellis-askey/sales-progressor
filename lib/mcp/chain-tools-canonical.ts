// lib/mcp/chain-tools-canonical.ts
//
// C1, MCP tools for the authenticated agency's PRIVATE chain intelligence (read). Reuses the
// canonical chain read + trust gate via lib/mcp/repo/canonical-chain-intel.ts. Human-readable
// throughout: no internal step keys, node ids or milestone codes in the responses. The viewer is
// derived server-side from the authenticated actor; the only tool argument is the sale id.

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpActor } from "@/lib/mcp/audit";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { mcpChainCheckins, mcpChainAssessment, mcpChainActor, saleInScope } from "@/lib/mcp/repo/canonical-chain-intel";
import { CHECK_IN_STEPS, CHECK_IN_STEP_KEYS } from "@/lib/chain/check-in-steps";
import { recordPersistentAudit } from "@/lib/mcp/actions/persistence";
import { addChainEntrySvc, toggleChainStepSvc, setChainExchangeReadySvc, saveChainIntelSvc, setChainNodeSolicitorSvc, setChainCompleteSvc, markChainChasedSvc } from "@/lib/services/chain-intel";
import { loadEvidenceSource, recordChainEvidenceAtomic, attributionLine, checkEvidenceChronology, chronologyConflictLine, evidenceSourceName, type EvidenceSource } from "@/lib/mcp/repo/canonical-correspondence-action";
import type { Prisma } from "@prisma/client";

const STEP_LABELS = CHECK_IN_STEPS.map((s) => s.label).join(", ");
// Resolve a user/NL step reference to a canonical step key, by exact key OR human label
// (case-insensitive). Returns null for anything that doesn't match, so an unrecognised phrase is
// REJECTED (explicit-only: the assistant must name a real step, never infer unrelated ones).
const STEP_BY_LABEL = new Map(CHECK_IN_STEPS.map((s) => [s.label.toLowerCase(), s.key]));
function resolveStepKey(input: string): string | null {
  const t = input.trim();
  if (CHECK_IN_STEP_KEYS.has(t)) return t;
  return STEP_BY_LABEL.get(t.toLowerCase()) ?? null;
}

type ToolOutput = { content: Array<{ type: "text"; text: string }> };
function out(note: string, payload?: unknown): ToolOutput {
  return payload === undefined
    ? { content: [{ type: "text", text: note }] }
    : { content: [{ type: "text", text: note }, { type: "text", text: JSON.stringify(payload, null, 2) }] };
}

export function registerCanonicalChainTools(server: McpServer, scope: AccessScope, actor: McpActor, mcp: McpPrisma): void {
  const saleRef = { saleRef: z.string().min(1).describe("The sale id (one of your own sales)") };
  const nodeRef = { nodeRef: z.string().min(1).describe("The chain node handle (nodeRef) from get_chain_checkins") };
  const agencyId = scope.kind === "agency" ? scope.agencyIds[0] : scope.kind === "business" ? scope.businessId : actor.agency;

  // Shared write wrapper: verify the sale is in scope, derive the ChainActor server-side, audit, and
  // delegate to the canonical service (which applies its OWN node access check + side-key). These are
  // internal, agency-private, reversible writes that send NOTHING externally, so they are
  // approval-free (verified: no email/notification/billing/cross-agency effect), like add_sale_note.
  // `fn` receives the correlationId so an evidence-backed action can tie its ledger row to this audit.
  async function runWrite(saleRefVal: string, action: string, fn: (correlationId: string) => Promise<{ note: string; payload?: unknown }>): Promise<ToolOutput> {
    if (!(await saleInScope(mcp, scope, saleRefVal))) return out(`No sale found for "${saleRefVal}" within your permitted scope.`);
    const correlationId = `${action}:${saleRefVal}:${Date.now()}`;
    await recordPersistentAudit(mcp, { correlationId, actorUserId: actor.userId, agencyId, tool: action, action, saleId: saleRefVal, outcome: "attempted" }).catch(() => {});
    try {
      const r = await fn(correlationId);
      await recordPersistentAudit(mcp, { correlationId, actorUserId: actor.userId, agencyId, tool: action, action, saleId: saleRefVal, outcome: "completed", resultSummary: r.note.slice(0, 80) }).catch(() => {});
      return out(r.note, r.payload);
    } catch (err) {
      await recordPersistentAudit(mcp, { correlationId, actorUserId: actor.userId, agencyId, tool: action, action, saleId: saleRefVal, outcome: "failed", resultSummary: (err as Error).message }).catch(() => {});
      return out(`Couldn't do that: ${(err as Error).message}`);
    }
  }
  const chainActor = () => mcpChainActor(mcp, scope, actor.userId);

  // D3 — record a CHAIN action as evidence-backed, GENUINELY ATOMIC: re-validate the source email is
  // in the actor's scope (loadEvidenceSource, restricted role), then run the canonical chain write AND
  // the attribution ledger INSERT in ONE app transaction (recordChainEvidenceAtomic). `run(tx)` MUST
  // perform the canonical write through the injected tx client and return the created record id for
  // resultRef. A unique conflict (the identical email already drove this exact action) rolls the whole
  // transaction back — the action is not re-applied — and is reported as a duplicate no-op. Returns a
  // discriminated outcome; never leaves a half-done write or an orphan ledger row.
  async function withChainEvidence(
    correspondenceRef: string,
    nodeRef: string,
    actionKey: string,
    correlationId: string,
    run: (tx: Prisma.TransactionClient) => Promise<{ resultRef: string | null }>,
  ): Promise<{ kind: "no_evidence" } | { kind: "duplicate"; source: EvidenceSource } | { kind: "done"; source: EvidenceSource }> {
    const source = await loadEvidenceSource(mcp, scope, correspondenceRef);
    if (!source) return { kind: "no_evidence" };
    const res = await recordChainEvidenceAtomic(
      { source, agencyId: agencyId ?? "", actorUserId: actor.userId, targetId: nodeRef, actionKey, auditCorrelationId: correlationId },
      async (tx) => ({ result: undefined, resultRef: (await run(tx)).resultRef }),
    );
    return "duplicate" in res ? { kind: "duplicate", source } : { kind: "done", source };
  }
  const noEvidenceNote = "I won't attribute an update to evidence I can't see: that correspondenceRef isn't an inbound email on one of your sales. Nothing was recorded. Open it with get_correspondence first, or omit correspondenceRef to record without a source.";

  server.registerTool(
    "get_chain_checkins",
    {
      title: "Get your private chain check-ins",
      description:
        "Your agency's OWN private chain intelligence for the chain this sale sits in: every neighbour's plain-English direction (top of chain / above our sale / below our sale / bottom of chain), the nine conveyancing steps you've confirmed vs not-yet-confirmed on each, your private chase-log notes, when you last updated vs last chased each neighbour (these are distinct), break-chain intelligence and noted solicitors where you may see them, and which neighbours are ready to exchange. This is YOUR recorded view, never another agency's private records and never their underlying file. An unconfirmed step means you haven't recorded it, NOT that it hasn't happened. Returns not-found if the sale is out of your scope.",
      inputSchema: { ...saleRef },
    },
    async (a) => {
      const res = await mcpChainCheckins(mcp, scope, actor.userId, String(a.saleRef), Date.now());
      if (res === null) return out(`No sale found for "${a.saleRef}" within your permitted scope.`);
      if (!res.inChain) return out(res.note);
      return out(res.note, res.chain);
    },
  );

  server.registerTool(
    "get_chain_assessment",
    {
      title: "Assess the whole chain",
      description:
        "A chain-wide read from your agency's entitled data: chain size, your position (counting from the bottom), combined chain value, how many links are connected as TSP files, how many neighbours you've recorded ready to exchange, any sale at risk (withdrawn / on hold / fallen through), and the neighbours that need attention (stale or never-checked check-ins, or a conflict between a sale's status and your recorded progress). Readiness and progress reflect what YOU have recorded; a gap means 'not recorded', not 'not done'. Returns not-found if the sale is out of your scope.",
      inputSchema: { ...saleRef },
    },
    async (a) => {
      const res = await mcpChainAssessment(mcp, scope, actor.userId, String(a.saleRef), Date.now());
      if (res === null) return out(`No sale found for "${a.saleRef}" within your permitted scope.`);
      if (!res.inChain) return out(res.note);
      return out(res.note, res.assessment);
    },
  );

  // ── WRITE tools (private, reversible, internal, no external comms; approval-free) ──

  server.registerTool(
    "log_chain_update",
    {
      title: "Log a chain check-in note",
      description:
        "Record a dated, PRIVATE chase-log note on a chain node (e.g. after a phone call with the other agent), exactly like the native 'Log update' button. It is yours alone (the neighbour never sees it), mirrors to your file's activity, and refreshes this node's 'last updated'. This is NOT the same as recording that you chased the agent (use mark_chain_chased for that). Give the nodeRef from get_chain_checkins. Optionally pass correspondenceRef (from search_inbound_correspondence) to attribute the note to the inbound email it came from, so the update is linked to its source evidence and the same email can't log the same note twice.",
      inputSchema: { ...saleRef, ...nodeRef, note: z.string().min(1).describe("What you want to record, in your own words"), correspondenceRef: z.string().optional().describe("The source inbound email this note is based on (from search_inbound_correspondence)") },
    },
    async (a) =>
      runWrite(String(a.saleRef), "log_chain_update", async (correlationId) => {
        const act = await chainActor();
        if (!act) throw new Error("Could not resolve your identity.");
        if (a.correspondenceRef) {
          const r = await withChainEvidence(String(a.correspondenceRef), String(a.nodeRef), "chain_entry", correlationId, async (tx) => {
            const e = await addChainEntrySvc(act, String(a.nodeRef), String(a.note), String(a.saleRef), tx);
            return { resultRef: e.id };
          });
          if (r.kind === "no_evidence") return { note: noEvidenceNote };
          if (r.kind === "duplicate") return { note: `A note from this email was already logged on this node — nothing changed. ${attributionLine(r.source)}` };
          return { note: `Logged a private chain update, recorded on your side only and shown on your file's activity. ${attributionLine(r.source)}` };
        }
        const e = await addChainEntrySvc(act, String(a.nodeRef), String(a.note), String(a.saleRef));
        return { note: `Logged a private chain update (dated ${e.createdAt.slice(0, 10)}). It's recorded on your side only and shows on your file's activity.`, payload: { entryId: e.id } };
      }),
  );

  server.registerTool(
    "set_chain_progress",
    {
      title: "Confirm (or un-confirm) chain progress steps",
      description:
        `Record which conveyancing steps you've confirmed on a chain neighbour's sale (private to you; drives the 'ready to exchange' signal when all nine are in). EXPLICIT ONLY: pass exactly the steps the agent told you about, never infer that unrelated steps are also done. Valid steps: ${STEP_LABELS}. done:true confirms them, done:false un-confirms. Each change logs a dated line. Give the nodeRef from get_chain_checkins. Optionally pass correspondenceRef (from search_inbound_correspondence) to attribute these step confirmations to the inbound email that evidenced them — each step is linked to its source and the same email can't re-confirm the same step twice.`,
      inputSchema: { ...saleRef, ...nodeRef, steps: z.array(z.string()).min(1).describe("The exact steps to (un)confirm, by their names"), done: z.boolean().describe("true = confirm these steps; false = un-confirm them"), correspondenceRef: z.string().optional().describe("The source inbound email these steps are based on (from search_inbound_correspondence)") },
    },
    async (a) =>
      runWrite(String(a.saleRef), "set_chain_progress", async (correlationId) => {
        const act = await chainActor();
        if (!act) throw new Error("Could not resolve your identity.");
        const keys = (a.steps as string[]).map((s) => ({ raw: s, key: resolveStepKey(s) }));
        const bad = keys.filter((k) => !k.key);
        if (bad.length) throw new Error(`Not a recognised step: ${bad.map((b) => `"${b.raw}"`).join(", ")}. Use one of: ${STEP_LABELS}.`);

        // Evidence-backed path: attribute EACH step independently (one email can drive many step
        // confirmations; each (email, node, step, state) is recorded + applied at most once).
        if (a.correspondenceRef) {
          const stateTag = a.done ? "done" : "undone";
          // Load the source ONCE up front — for the chronology guard's received-time and to fail fast
          // if it isn't an inbound email in scope (withChainEvidence re-validates per step too).
          const guardSource = await loadEvidenceSource(mcp, scope, String(a.correspondenceRef));
          if (!guardSource) return { note: noEvidenceNote };
          let newly = 0, duplicates = 0, steps: string[] = [];
          const conflicts: string[] = [];
          let source: EvidenceSource = guardSource;
          for (const k of keys) {
            // Chronology guard (no-schema): refuse to let this email silently overwrite a DIFFERENT
            // position a NEWER email already set on this step. Surfaces the conflict instead of guessing;
            // leaves durable dedup + append-only audit intact.
            const conflict = await checkEvidenceChronology(mcp, scope, {
              targetKind: "chain_link", targetId: String(a.nodeRef), family: `chain_step:${k.key}`,
              incomingState: stateTag, incomingReceivedAt: guardSource.receivedAt, incomingKey: guardSource.correspondenceKey,
            });
            if (conflict) { conflicts.push(chronologyConflictLine(conflict, k.raw)); continue; }
            // toggledSteps is captured inside the tx; only trust it when the tx COMMITS (kind "done"),
            // since a duplicate rolls the toggle back along with the ledger insert.
            let toggledSteps: string[] | null = null;
            const r = await withChainEvidence(String(a.correspondenceRef), String(a.nodeRef), `chain_step:${k.key}:${stateTag}`, correlationId, async (tx) => {
              // Attribute the logged confirmation to the EVIDENCE source (the solicitor/sender who emailed),
              // not the claiming estate agency (item 3). Manual toggles still attribute to the agency.
              const res = await toggleChainStepSvc(act, String(a.nodeRef), k.key!, Boolean(a.done), String(a.saleRef), tx, evidenceSourceName(guardSource));
              toggledSteps = res.steps;
              return { resultRef: null };
            });
            if (r.kind === "no_evidence") return { note: noEvidenceNote };
            source = r.source;
            if (r.kind === "duplicate") duplicates++;
            else { newly++; if (toggledSteps) steps = toggledSteps; }
          }
          const readyNote = steps.length === CHECK_IN_STEPS.length ? " All nine steps are now confirmed, this node reads as ready to exchange." : "";
          const dupNote = duplicates ? ` ${duplicates} step${duplicates === 1 ? " was" : "s were"} already recorded from this email and left unchanged.` : "";
          const conflictNote = conflicts.length ? ` ${conflicts.length} step${conflicts.length === 1 ? "" : "s"} left unchanged due to an evidence-ordering conflict: ${conflicts.join(" ")}` : "";
          return { note: `${a.done ? "Confirmed" : "Un-confirmed"} ${newly} step${newly === 1 ? "" : "s"} on your side.${dupNote}${conflictNote}${readyNote} ${attributionLine(source)}`.trim(), payload: { newlyRecorded: newly, duplicates, conflicts: conflicts.length } };
        }

        let steps: string[] = [];
        for (const k of keys) { const r = await toggleChainStepSvc(act, String(a.nodeRef), k.key!, Boolean(a.done), String(a.saleRef)); steps = r.steps; }
        const readyNote = steps.length === CHECK_IN_STEPS.length ? " All nine steps are now confirmed, this node reads as ready to exchange." : "";
        return { note: `${a.done ? "Confirmed" : "Un-confirmed"} ${keys.length} step${keys.length === 1 ? "" : "s"} on your side.${readyNote}`, payload: { confirmedCount: steps.length } };
      }),
  );

  server.registerTool(
    "confirm_chain_ready",
    {
      title: "Confirm a chain node ready to exchange",
      description:
        "Mark a chain neighbour's sale as ready to exchange on your side (confirms all nine steps and stamps readiness), or reverse it. ready:false clears your recorded steps + readiness for this node. Private to you; drives the push-to-exchange view. Give the nodeRef from get_chain_checkins. Optionally pass correspondenceRef (from search_inbound_correspondence) to attribute the readiness change to the inbound email that evidenced it.",
      inputSchema: { ...saleRef, ...nodeRef, ready: z.boolean().describe("true = confirm ready (all nine); false = clear readiness + steps"), correspondenceRef: z.string().optional().describe("The source inbound email this readiness change is based on (from search_inbound_correspondence)") },
    },
    async (a) =>
      runWrite(String(a.saleRef), "confirm_chain_ready", async (correlationId) => {
        const act = await chainActor();
        if (!act) throw new Error("Could not resolve your identity.");
        if (a.correspondenceRef) {
          // Pre-load the source so the readiness line attributes to the evidence source (item 3).
          const readySource = await loadEvidenceSource(mcp, scope, String(a.correspondenceRef));
          if (!readySource) return { note: noEvidenceNote };
          const r = await withChainEvidence(String(a.correspondenceRef), String(a.nodeRef), `chain_ready:${a.ready ? "on" : "off"}`, correlationId, async (tx) => {
            const res = await setChainExchangeReadySvc(act, String(a.nodeRef), Boolean(a.ready), null, String(a.saleRef), tx, evidenceSourceName(readySource));
            return { resultRef: res.entry?.id ?? null };
          });
          if (r.kind === "no_evidence") return { note: noEvidenceNote };
          if (r.kind === "duplicate") return { note: `That readiness change from this email was already recorded on this node — nothing changed. ${attributionLine(r.source)}` };
          return { note: `${a.ready ? "Marked ready to exchange on your side (all nine steps confirmed)." : "Cleared readiness and recorded steps for this node on your side."} ${attributionLine(r.source)}` };
        }
        await setChainExchangeReadySvc(act, String(a.nodeRef), Boolean(a.ready), null, String(a.saleRef));
        return { note: a.ready ? "Marked ready to exchange on your side (all nine steps confirmed)." : "Cleared readiness and recorded steps for this node on your side." };
      }),
  );

  server.registerTool(
    "save_chain_intel",
    {
      title: "Save private break-chain intelligence",
      description:
        "Record your PRIVATE operational intel on a chain node you own: whether the seller is prepared to break the chain, any conditions, and the expected timescale. Highly sensitive and never shown to another agency or the client. Only works on a node your agency owns. Give the nodeRef from get_chain_checkins.",
      inputSchema: {
        ...saleRef,
        ...nodeRef,
        breakChainStance: z.enum(["prepared", "if_required", "unwilling", "none"]).optional().describe("Prepared to break / only if required / unwilling / none"),
        breakChainConditions: z.string().optional(),
        expectedTimescale: z.string().optional(),
      },
    },
    async (a) =>
      runWrite(String(a.saleRef), "save_chain_intel", async () => {
        const act = await chainActor();
        if (!act) throw new Error("Could not resolve your identity.");
        const stanceMap: Record<string, "PREPARED" | "IF_REQUIRED" | "UNWILLING" | null> = { prepared: "PREPARED", if_required: "IF_REQUIRED", unwilling: "UNWILLING", none: null };
        await saveChainIntelSvc(act, String(a.nodeRef), {
          breakChainStance: a.breakChainStance ? stanceMap[String(a.breakChainStance)] : null,
          breakChainConditions: a.breakChainConditions != null ? String(a.breakChainConditions) : null,
          expectedTimescale: a.expectedTimescale != null ? String(a.expectedTimescale) : null,
          chainNotes: null, // superseded by the chase log; the service doesn't write it
        });
        return { note: "Saved your private chain intel for this node." };
      }),
  );

  server.registerTool(
    "set_chain_solicitor",
    {
      title: "Note a chain node's solicitor",
      description: "Record your PRIVATE note of who's acting for the buyer or seller on a chain neighbour's sale (info only, never touches their real file). Give the nodeRef from get_chain_checkins.",
      inputSchema: { ...saleRef, ...nodeRef, side: z.enum(["buyer", "seller"]), firm: z.string().min(1), handler: z.string().optional(), phone: z.string().optional(), email: z.string().optional() },
    },
    async (a) =>
      runWrite(String(a.saleRef), "set_chain_solicitor", async () => {
        const act = await chainActor();
        if (!act) throw new Error("Could not resolve your identity.");
        await setChainNodeSolicitorSvc(act, String(a.nodeRef), a.side as "buyer" | "seller", { firm: String(a.firm), handler: a.handler != null ? String(a.handler) : null, phone: a.phone != null ? String(a.phone) : null, email: a.email != null ? String(a.email) : null }, String(a.saleRef));
        return { note: `Noted the ${a.side}'s solicitor for this node (private to you).` };
      }),
  );

  server.registerTool(
    "mark_chain_complete",
    {
      title: "Mark this chain complete (your records)",
      description: "Record, for YOUR records only, that this sale's chain is complete (the top property is the top of the chain), or undo it. Per-side and private, the other side never sees your mark.",
      inputSchema: { ...saleRef, complete: z.boolean() },
    },
    async (a) =>
      runWrite(String(a.saleRef), "mark_chain_complete", async () => {
        const act = await chainActor();
        if (!act) throw new Error("Could not resolve your identity.");
        const r = await setChainCompleteSvc(act, String(a.saleRef), Boolean(a.complete));
        if (!r.ok) throw new Error(r.error);
        return { note: a.complete ? "Marked this chain complete on your side." : "Cleared the complete mark on your side." };
      }),
  );

  server.registerTool(
    "mark_chain_chased",
    {
      title: "Record that you chased a chain agent",
      description: "Record that you've chased the agent handling a chain neighbour's sale (stamps 'chased today', dropping it down your check-ins list). This is DISTINCT from logging an update, it does not add a note, and logging a note does not mark a chase. Give the nodeRef from get_chain_checkins.",
      inputSchema: { ...saleRef, ...nodeRef },
    },
    async (a) =>
      runWrite(String(a.saleRef), "mark_chain_chased", async () => {
        const act = await chainActor();
        if (!act) throw new Error("Could not resolve your identity.");
        const r = await markChainChasedSvc(act, String(a.nodeRef));
        if (!r.ok) throw new Error(r.error);
        return { note: "Recorded that you chased this agent (now shows 'chased today')." };
      }),
  );
}
