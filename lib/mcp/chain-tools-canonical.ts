// lib/mcp/chain-tools-canonical.ts
//
// C1, MCP tools for the authenticated agency's PRIVATE chain intelligence (read). Reuses the
// canonical chain read + trust gate via lib/mcp/repo/canonical-chain-intel.ts. Human-readable
// throughout: no internal step keys, node ids or milestone codes in the responses. The viewer is
// derived server-side from the authenticated actor; the only tool argument is the sale id.

import { z } from "zod";
import { matchPeople, personPair, readPeople, reviewPerson } from "@/lib/services/mcp-linked-people";
import { readReport, reportedSide, reportSchema, reviewReport } from "@/lib/services/mcp-linked-sales";
import { readChainSetup, reviewChainSetup } from "@/lib/services/mcp-chain-setup";
import { readChainDetails } from "@/lib/services/mcp-chain-details";
import { readChainNotices } from "@/lib/services/mcp-chain-responses";
import { agentInviteState } from "./actions/chain-agent-mail";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { scopeTransactionWhere, type AccessScope } from "@/lib/security/access-scope";
import type { McpActor } from "@/lib/mcp/audit";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { mcpChainCheckins, mcpChainAssessment, mcpChainActor, saleInScope } from "@/lib/mcp/repo/canonical-chain-intel";
import { CHECK_IN_STEPS, CHECK_IN_STEP_KEYS } from "@/lib/chain/check-in-steps";
import { recordPersistentAudit, createPersistentApproval, consumeApprovalOnTx, hashPayload } from "@/lib/mcp/actions/persistence";
import { addChainEntrySvc, toggleChainStepSvc, setChainExchangeReadySvc, saveChainIntelSvc, setChainNodeSolicitorSvc, setChainCompleteSvc, markChainChasedSvc, resolveChainNodeEditScope, resolveChainConflictSvc, resolveChainRetainSvc, requireActorStubManage, canActorManageChain } from "@/lib/services/chain-intel";
import { freshChainInviteToken } from "@/lib/chain/invite";
import { emailPreviewPayload, approvalExpiryNote, chainRemovalConsequence } from "@/lib/mcp/preview-disclosure";
import { loadEvidenceSource, recordChainEvidenceAtomic, attributionLine, evidenceSourceName, type EvidenceSource } from "@/lib/mcp/repo/canonical-correspondence-action";

// Canonical UK human-readable date for approval-page evidence (e.g. "6 December 2026"), not raw ISO.
const ukDate = (d: Date | null | undefined): string | null => (d ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(d) : null);
// Shared note so every chain resolution/retention preview states the chain-history + freshness consequence.
const CHAIN_FRESHNESS_NOTE = "A note is added to this node's chain history, and the full decision history is preserved. Your chain check-in and chase timers are not affected.";
import { readCurrentDecision, readLatestDecisionAny, positionKeyOf, type EvidenceTransition } from "@/lib/mcp/repo/evidence-decisions";
import { prisma } from "@/lib/prisma";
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

export function registerCanonicalChainTools(server: McpServer, scope: AccessScope, actor: McpActor, mcp: McpPrisma, baseUrl?: string): void {
  const saleRef = { saleRef: z.string().min(1).describe("The sale id (one of your own sales)") };
  const nodeRef = { nodeRef: z.string().min(1).describe("The chain node handle (nodeRef) from get_chain_checkins") };
  const agencyId = scope.kind === "agency" ? scope.agencyIds[0] : scope.kind === "business" ? scope.businessId : actor.agency;
  const approvalUrl = (ref: string): string | null => {
    if (!baseUrl) return null;
    const u = new URL("/confirm-action", baseUrl);
    u.searchParams.set("ref", ref);
    return u.href;
  };

  // Shared write wrapper: verify the sale is in scope, derive the ChainActor server-side, audit, and
  // delegate to the canonical service (which applies its OWN node access check + side-key). These are
  // internal, agency-private, reversible writes that send NOTHING externally, so they are
  // approval-free (verified: no email/notification/billing/cross-agency effect), like add_sale_note.
  // `fn` receives the correlationId so an evidence-backed action can tie its ledger row to this audit.
  async function runWrite(input: Record<string, unknown>, action: string, fn: (correlationId: string) => Promise<{ note: string; payload?: unknown }>): Promise<ToolOutput> {
    const saleRefVal = String(input.saleRef);
    if (!(await saleInScope(mcp, scope, saleRefVal))) return out(`No sale found for "${saleRefVal}" within your permitted scope.`);
    const correlationId = `${action}:${saleRefVal}:${Date.now()}`;
    await recordPersistentAudit(mcp, { correlationId, actorUserId: actor.userId, agencyId, tool: action, action, saleId: saleRefVal, outcome: "attempted" }).catch(() => {});
    try {
      if (!(await matchesChain(input))) throw new Error(wrongChain);
      const r = await fn(correlationId);
      await recordPersistentAudit(mcp, { correlationId, actorUserId: actor.userId, agencyId, tool: action, action, saleId: saleRefVal, outcome: "completed", resultSummary: r.note.slice(0, 80) }).catch(() => {});
      return out(r.note, r.payload);
    } catch (err) {
      await recordPersistentAudit(mcp, { correlationId, actorUserId: actor.userId, agencyId, tool: action, action, saleId: saleRefVal, outcome: "failed", resultSummary: (err as Error).message }).catch(() => {});
      return out(`Couldn't do that: ${(err as Error).message}`);
    }
  }
  // Permission to open two sales is not authority to mix their nodes, history
  // or approval targets. Check previews AND writes after the restricted file
  // gate. Only self_link deliberately starts from a different sale. Its
  // destination must still be a chain the caller can open from a current file.
  const wrongChain = "Check this sale and its chain in TSP. Choose the link again before continuing.";
  async function matchesChain(input: Record<string, unknown>) {
    if (input.nodeRef === undefined) return true;
    if (input.action === "create" || typeof input.nodeRef !== "string" || !input.nodeRef) return false;
    const match = await prisma.propertyTransaction.findFirst({
      where: { AND: [
        scopeTransactionWhere(scope),
        { ...(input.action === "self_link" ? {} : { id: String(input.saleRef) }),
          chainLink: { chain: { links: { some: { id: input.nodeRef } } } } },
      ] },
      select: { id: true },
    });
    return !!match && (input.action !== "self_link" || await saleInScope(mcp, scope, match.id));
  }
  const setupContext = { mcp, scope, actor, baseUrl };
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
        "Use notices true alone with saleRef to see your personal chain warnings, any declined invitation and available responses. Supply a single nodeRef to read your side’s labels, solicitor notes and search stage. Use its version for preview_manage_sale_activity. For unresolved buyer and seller matches on two linked files you can access, set matchPeople to either or one direction. Never guess an identity. For an agent report about a linked sale, give tracker for exactly one of the four sides. This shows your own recorded position, prerequisites and undo choices. For the usual chain, omit tracker. Check whether a sale needs setup or was confirmed as No chain. For a linked sale, read your agency’s private chain intelligence: every neighbour's plain-English direction (top of chain / above our sale / below our sale / bottom of chain), the nine conveyancing steps you've confirmed vs not-yet-confirmed on each, your private chase-log notes, when you last updated vs last chased each neighbour (these are distinct), break-chain intelligence and noted solicitors where you may see them, and which neighbours are ready to exchange. This is YOUR recorded view, never another agency's private records and never their underlying file. An unconfirmed step means you haven't recorded it, NOT that it hasn't happened. Returns not-found if the sale is out of your scope.",
      inputSchema: { ...saleRef, notices: z.literal(true).optional(), nodeRef: nodeRef.nodeRef.optional(), tracker: reportedSide.optional(), matchPeople: matchPeople.optional() },
    },
    async (a) => {
      if (a.notices) {
        if (a.nodeRef || a.tracker || a.matchPeople) return out("Read your chain notices on their own.");
        return readChainNotices(setupContext, String(a.saleRef));
      }
      if (a.nodeRef) {
        if (a.tracker || a.matchPeople) return out("Choose the node details on their own.");
        return readChainDetails(setupContext, String(a.saleRef), a.nodeRef);
      }
      if (a.tracker && a.matchPeople) return out("Choose reported steps or people to match.");
      if (a.matchPeople) return readPeople(setupContext, String(a.saleRef), a.matchPeople);
      if (a.tracker) return readReport(setupContext, String(a.saleRef), a.tracker);
      const res = await mcpChainCheckins(mcp, scope, actor.userId, String(a.saleRef), Date.now());
      if (res === null) return out(`No sale found for "${a.saleRef}" within your permitted scope.`);
      if (!res.inChain) return await readChainSetup(setupContext, String(a.saleRef)) ?? out(res.note);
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
      if (!res.inChain) return await readChainSetup(setupContext, String(a.saleRef)) ?? out(res.note);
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
      runWrite(a, "log_chain_update", async (correlationId) => {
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
      inputSchema: { ...saleRef, ...nodeRef, steps: z.array(z.string()).min(1).describe("The exact steps to (un)confirm, by their names"), done: z.boolean().describe("true = confirm these steps; false = un-confirm them"), correspondenceRef: z.string().optional().describe("The source inbound email these steps are based on (from search_inbound_correspondence)"), supersedesRef: z.string().optional().describe("ONLY when this email EXPLICITLY corrects an earlier email from the SAME source on the same step: that earlier correspondenceRef. A contradiction without this is surfaced for you to resolve, not applied automatically.") },
    },
    async (a) =>
      runWrite(a, "set_chain_progress", async (correlationId) => {
        const act = await chainActor();
        if (!act) throw new Error("Could not resolve your identity.");
        const keys = (a.steps as string[]).map((s) => ({ raw: s, key: resolveStepKey(s) }));
        const bad = keys.filter((k) => !k.key);
        if (bad.length) throw new Error(`Not a recognised step: ${bad.map((b) => `"${b.raw}"`).join(", ")}. Use one of: ${STEP_LABELS}.`);

        // Evidence-backed path: attribute EACH step independently (one email can drive many step
        // confirmations; each (email, node, step, state) is recorded + applied at most once).
        if (a.correspondenceRef) {
          const stateTag = a.done ? "done" : "undone";
          const guardSource = await loadEvidenceSource(mcp, scope, String(a.correspondenceRef));
          if (!guardSource) return { note: noEvidenceNote };
          // Explicit correction (doc 31 v2): a supersedesRef is VALIDATED here — it must be a real inbound
          // email in scope, NOT this same email (no self-reference), and from the SAME source. Only then is
          // it treated as an explicit same-source correction that may supersede the current position; any
          // other contradiction is surfaced for a human, never auto-applied on chronology alone.
          let isExplicitCorrection = false;
          if (a.supersedesRef && String(a.supersedesRef) !== String(a.correspondenceRef)) {
            const sup = await loadEvidenceSource(mcp, scope, String(a.supersedesRef));
            isExplicitCorrection = !!sup && !!guardSource.sender && sup.sender === guardSource.sender;
          }
          let applied = 0, duplicates = 0, supporting = 0, steps: string[] = [];
          const conflicts: string[] = [], blocked: string[] = [];
          let source: EvidenceSource = guardSource;
          for (const k of keys) {
            let toggledSteps: string[] | null = null;
            let decision: EvidenceTransition | undefined;
            const r = await withChainEvidence(String(a.correspondenceRef), String(a.nodeRef), `chain_step:${k.key}:${stateTag}`, correlationId, async (tx) => {
              // Attribute to the evidence source (item 3) + run the authority DECISION (doc 31 v2):
              // forward progression applies; a contradiction without an explicit same-source correction
              // is surfaced; a human's manual decision is never silently overridden.
              const res = await toggleChainStepSvc(act, String(a.nodeRef), k.key!, Boolean(a.done), String(a.saleRef), tx, evidenceSourceName(guardSource), {
                basisCorrespondenceKey: guardSource.correspondenceKey, incomingSource: guardSource.sender, incomingReceivedAt: guardSource.receivedAt, isExplicitCorrection, auditCorrelationId: correlationId,
              });
              toggledSteps = res.steps; decision = res.decision;
              return { resultRef: null };
            });
            if (r.kind === "no_evidence") return { note: noEvidenceNote };
            source = r.source;
            if (r.kind === "duplicate") { duplicates++; continue; }
            if (decision?.outcome === "conflict") conflicts.push(`"${k.raw}": ${decision.message}`);
            else if (decision?.outcome === "blocked_manual") blocked.push(`"${k.raw}": ${decision.message}`);
            else if (decision?.outcome === "noop_supporting") supporting++;
            else { applied++; if (toggledSteps) steps = toggledSteps; }
          }
          const readyNote = steps.length === CHECK_IN_STEPS.length ? " All nine steps are now confirmed, this node reads as ready to exchange." : "";
          const supNote = supporting ? ` ${supporting} step${supporting === 1 ? " was" : "s were"} already in that state (recorded as supporting evidence).` : "";
          const dupNote = duplicates ? ` ${duplicates} already recorded from this email.` : "";
          const confNote = conflicts.length ? ` ${conflicts.length} left unchanged (conflicting evidence): ${conflicts.join(" ")}` : "";
          const blkNote = blocked.length ? ` ${blocked.length} left unchanged (a person's decision stands): ${blocked.join(" ")}` : "";
          return { note: `${a.done ? "Confirmed" : "Un-confirmed"} ${applied} step${applied === 1 ? "" : "s"} on your side.${supNote}${dupNote}${confNote}${blkNote}${readyNote} ${attributionLine(source)}`.trim(), payload: { applied, supporting, duplicates, conflicts: conflicts.length, blocked: blocked.length } };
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
      runWrite(a, "confirm_chain_ready", async (correlationId) => {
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
          return { note: `${a.ready ? "Marked ready to exchange on your side (all nine steps confirmed). This does not exchange your sale." : "Cleared readiness and recorded steps for this node on your side."} ${attributionLine(r.source)}` };
        }
        await setChainExchangeReadySvc(act, String(a.nodeRef), Boolean(a.ready), null, String(a.saleRef));
        return { note: a.ready ? "Marked ready to exchange on your side (all nine steps confirmed). This does not exchange your sale." : "Cleared readiness and recorded steps for this node on your side." };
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
      runWrite(a, "save_chain_intel", async () => {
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
      runWrite(a, "set_chain_solicitor", async () => {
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
      runWrite(a, "mark_chain_complete", async () => {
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
      description: "Record that you've chased the agent handling a chain neighbour's sale (stamps 'chased today', dropping it down your check-ins list). This does not send an email or add a note. Logging a note does not mark a chase. Give the nodeRef from get_chain_checkins.",
      inputSchema: { ...saleRef, ...nodeRef },
    },
    async (a) =>
      runWrite(a, "mark_chain_chased", async () => {
        const act = await chainActor();
        if (!act) throw new Error("Could not resolve your identity.");
        const r = await markChainChasedSvc(act, String(a.nodeRef));
        if (!r.ok) throw new Error(r.error);
        return { note: "Manual chase recorded. This agent now shows as 'chased today'. No email was sent." };
      }),
  );

  // ── Controlled reapplication (doc 31 v2 §5 / EC-15): resolve a HELD conflict, APPROVAL-gated ──
  server.registerTool(
    "preview_chain_resolution",
    {
      title: "Preview resolving a held chain conflict",
      description: "When a chain step is HOLDING a conflict (a correction email contradicted the recorded position and was held, not applied), preview resolving it with that correction, citing the earlier email from the SAME source it supersedes. Mints a one-time approval the user must confirm in TSP (you cannot approve it yourself); it binds the exact node, step, correction email, superseded email, and current + proposed position. After they approve, call confirm_chain_resolution. For a FRESH correction that was never held, use set_chain_progress with supersedesRef instead.",
      inputSchema: { ...saleRef, ...nodeRef, step: z.string().min(1).describe("The step to resolve, by name"), done: z.boolean().describe("The position the correction establishes: true = confirmed, false = not confirmed"), correspondenceRef: z.string().min(1).describe("The correction email (already recorded as a held conflict)"), supersedesRef: z.string().min(1).describe("The earlier email from the SAME source this correction supersedes") },
    },
    async (a) => {
      if (!(await saleInScope(mcp, scope, String(a.saleRef)))) return out(`No sale found for "${a.saleRef}" within your permitted scope.`);
      if (!(await matchesChain(a))) return out(wrongChain + " No approval issued.");
      const act = await chainActor();
      if (!act) return out("Could not resolve your identity.");
      const key = resolveStepKey(String(a.step));
      if (!key) return out(`Not a recognised step: "${a.step}". Use one of: ${STEP_LABELS}.`);
      let sideKey: string;
      try { ({ sideKey } = await resolveChainNodeEditScope(act, String(a.nodeRef), String(a.saleRef), prisma)); } catch (e) { return out(`Couldn't do that: ${(e as Error).message}`); }
      const corr = await loadEvidenceSource(mcp, scope, String(a.correspondenceRef));
      if (!corr) return out("That correction isn't an inbound email on one of your sales. No approval issued.");
      if (String(a.supersedesRef) === String(a.correspondenceRef)) return out("A correction cannot supersede itself. No approval issued.");
      const sup = await loadEvidenceSource(mcp, scope, String(a.supersedesRef));
      if (!sup) return out("The superseded reference isn't an inbound email on one of your sales. No approval issued.");
      if (!corr.sender || corr.sender !== sup.sender) return out("The correction must come from the SAME source as the email it supersedes. No approval issued.");
      const positionKey = positionKeyOf(sideKey, "chain_link", String(a.nodeRef), `chain_step:${key}`);
      const current = await readCurrentDecision(prisma, positionKey);
      const targetState = a.done ? "done" : "undone";
      if (!current) return out("There is no recorded position on this step to resolve. Use set_chain_progress.");
      if (current.decidedState === targetState) return out(`This step is already ${a.done ? "confirmed" : "not confirmed"}; nothing to resolve.`);
      if (current.basisKind === "manual") return out("A person set this position; an email cannot override a manual decision. Resolve it yourself if appropriate. No approval issued.");
      const payloadHash = hashPayload({ nodeRef: String(a.nodeRef), step: key, correctionKey: corr.correspondenceKey, supersedesKey: sup.correspondenceKey, targetState });
      const binding = { action: "resolve_chain_conflict", agencyId: agencyId ?? "", saleId: String(a.saleRef), payloadHash, stateVersion: current.id };
      // IMMUTABLE approval-page display. MUST match the canonical ApprovalDisplay shape the confirm page
      // renders ({ propertyAddress, heading, rows[] }) — a bespoke shape without `rows` 500s the page.
      const node = await prisma.chainLink.findUnique({ where: { id: String(a.nodeRef) }, select: { stubPropertyAddress: true, externalAddress: true, transaction: { select: { propertyAddress: true } } } });
      const nodeAddress = node?.transaction?.propertyAddress ?? node?.stubPropertyAddress ?? node?.externalAddress ?? "A chain node on this sale";
      const curLabel = current.decidedState === "done" ? "confirmed" : current.decidedState === "undone" ? "not confirmed" : current.decidedState;
      const proposedLabel = a.done ? "confirmed" : "not confirmed";
      const display = {
        kind: "chain_resolution" as const,
        propertyAddress: nodeAddress,
        heading: `Resolve a held conflict: ${a.step}`,
        rows: [
          { label: "Chain step", value: String(a.step) },
          { label: "Current position", value: curLabel },
          { label: "Proposed position", value: proposedLabel },
          { label: "Correction from", value: evidenceSourceName(corr) },
          { label: "Supersedes", value: sup.subject ?? "the earlier message from this source" },
        ],
        body: `This resolves the contradiction on the "${a.step}" step by applying the later correction from ${evidenceSourceName(corr)}, which supersedes the earlier message from the same source. The recorded position changes from ${curLabel} to ${proposedLabel}. Both emails are preserved. ${CHAIN_FRESHNESS_NOTE}`,
        bodyLabel: "What happens when executed",
        evidence: [
          { role: "Original (superseded)", from: evidenceSourceName(sup), subject: sup.subject, receivedAt: ukDate(sup.receivedAt) },
          { role: "Correction (applied)", from: evidenceSourceName(corr), subject: corr.subject, receivedAt: ukDate(corr.receivedAt) },
        ],
      };
      const { ref, expiresInS } = await createPersistentApproval(mcp, actor.userId, binding, display, undefined, actor.grantId);
      const url = approvalUrl(ref);
      return out(`This resolves a held conflict on "${a.step}" using the correction from ${evidenceSourceName(corr)}, superseding the earlier message. It is NOT applied yet. Give the user this approval link as a Markdown link labelled "Open for approval" (present the link, not the raw URL); they review and confirm it in TSP, you cannot approve it yourself:\n${url ? `[Open for approval](${url})` : "(approval link unavailable)"}\nAfter they approve, call confirm_chain_resolution with this approvalRef. The link expires in ${Math.round(expiresInS / 60)} minutes.`, { approvalRef: ref, approvalUrl: url });
    },
  );

  server.registerTool(
    "confirm_chain_resolution",
    {
      title: "Apply an approved chain-conflict resolution",
      description: "Apply a resolution previewed by preview_chain_resolution, using its approvalRef. Succeeds only if the user independently approved this exact resolution; refused if anything changed or the approval is stale/expired. It records the resolving decision and updates the step ATOMICALLY without duplicating the evidence record, and a replay cannot apply it twice.",
      inputSchema: { ...saleRef, ...nodeRef, step: z.string().min(1), done: z.boolean(), correspondenceRef: z.string().min(1), supersedesRef: z.string().min(1), approvalRef: z.string().min(1).describe("From preview_chain_resolution (must be user-approved)") },
    },
    async (a) =>
      runWrite(a, "confirm_chain_resolution", async (correlationId) => {
        const act = await chainActor();
        if (!act) throw new Error("Could not resolve your identity.");
        const key = resolveStepKey(String(a.step));
        if (!key) throw new Error(`Not a recognised step: "${a.step}".`);
        const { sideKey } = await resolveChainNodeEditScope(act, String(a.nodeRef), String(a.saleRef), prisma);
        const corr = await loadEvidenceSource(mcp, scope, String(a.correspondenceRef));
        if (!corr) throw new Error("That correction isn't an inbound email in your scope.");
        const sup = await loadEvidenceSource(mcp, scope, String(a.supersedesRef));
        if (!sup || String(a.supersedesRef) === String(a.correspondenceRef) || !corr.sender || corr.sender !== sup.sender) throw new Error("Invalid supersession reference.");
        const positionKey = positionKeyOf(sideKey, "chain_link", String(a.nodeRef), `chain_step:${key}`);
        const targetState = a.done ? "done" : "undone";
        const payloadHash = hashPayload({ nodeRef: String(a.nodeRef), step: key, correctionKey: corr.correspondenceKey, supersedesKey: sup.correspondenceKey, targetState });
        // Atomic on the app client: re-read the current authoritative decision INSIDE the tx (so a position
        // that moved since preview makes the approval stale), consume the approval, and apply the resolution.
        const res = await prisma.$transaction(async (tx) => {
          const current = await readCurrentDecision(tx, positionKey);
          const binding = { action: "resolve_chain_conflict", agencyId: agencyId ?? "", saleId: String(a.saleRef), payloadHash, stateVersion: current?.id ?? "none" };
          return consumeApprovalOnTx(tx, { ref: String(a.approvalRef), expected: binding, idempotencyKey: `resolve:${a.nodeRef}:${key}:${corr.correspondenceKey}:${String(a.approvalRef)}`, actorUserId: actor.userId, executingGrantId: actor.grantId }, async (t) =>
            resolveChainConflictSvc(act, { linkId: String(a.nodeRef), stepKey: key, done: Boolean(a.done), source: evidenceSourceName(corr), correctionKey: corr.correspondenceKey, prevDecisionId: current?.id ?? null, approvalRef: String(a.approvalRef), auditCorrelationId: correlationId, sideKey }, t));
        });
        // Consistent, self-describing current-state for BOTH outcomes (obs #8): position + how many of
        // the nine steps are now confirmed on this node, and whether this call applied it or it was
        // already applied. "steps" is spelled out so 0 is never ambiguous.
        const position = a.done ? "confirmed" : "not confirmed";
        const total = CHECK_IN_STEPS.length;
        if ("replay" in res) {
          const confirmedOnNode = await prisma.chainNodeStepMark.count({ where: { chainLinkId: String(a.nodeRef), sideKey } });
          return { note: `That resolution was already applied earlier, so nothing changed. The step "${a.step}" is ${position} on your side, and this node has ${confirmedOnNode} of ${total} steps confirmed. ${attributionLine(corr)}`, payload: { resolved: true, alreadyApplied: true, currentPosition: position, confirmedStepsOnNode: confirmedOnNode, stepsNote: `confirmedStepsOnNode = how many of the ${total} check-in steps are confirmed on this node` } };
        }
        const confirmedOnNode = res.result.steps.length;
        const readyNote = confirmedOnNode === total ? " All nine steps are now confirmed; this node reads as ready to exchange." : "";
        return { note: `Resolved the held conflict on "${a.step}": it is now ${position} on your side. This node now has ${confirmedOnNode} of ${total} steps confirmed.${readyNote} ${attributionLine(corr)}`, payload: { resolved: true, alreadyApplied: false, currentPosition: position, confirmedStepsOnNode: confirmedOnNode, stepsNote: `confirmedStepsOnNode = how many of the ${total} check-in steps are confirmed on this node` } };
      }),
  );

  // obs #4 — resolve a held contradiction by KEEPING the current position (the OTHER resolution, vs
  // applying the correction with preview/confirm_chain_resolution). Same approval architecture; NO
  // canonical mutation — it affirms the standing position and dismisses the contradicting email.
  server.registerTool(
    "preview_retain_position",
    {
      title: "Preview keeping the current position on a held chain conflict",
      description: "When a chain step is HOLDING a conflict and the user wants to KEEP the current recorded position (deciding the contradicting email does NOT take precedence), preview that resolution. It does NOT change the position; it affirms it and dismisses the contradiction so it stops showing as unresolved. Mints a one-time approval the user must confirm in TSP (you cannot approve it yourself); it binds the exact node, step, the dismissed email, and the position being kept. After they approve, call confirm_retain_position. To instead APPLY the correction (flip the position), use preview_chain_resolution.",
      inputSchema: { ...saleRef, ...nodeRef, step: z.string().min(1).describe("The step to resolve, by name"), correspondenceRef: z.string().min(1).describe("The contradicting email to dismiss (currently held as a conflict)") },
    },
    async (a) => {
      if (!(await saleInScope(mcp, scope, String(a.saleRef)))) return out(`No sale found for "${a.saleRef}" within your permitted scope.`);
      if (!(await matchesChain(a))) return out(wrongChain + " No approval issued.");
      const act = await chainActor();
      if (!act) return out("Could not resolve your identity.");
      const key = resolveStepKey(String(a.step));
      if (!key) return out(`Not a recognised step: "${a.step}". Use one of: ${STEP_LABELS}.`);
      let sideKey: string;
      try { ({ sideKey } = await resolveChainNodeEditScope(act, String(a.nodeRef), String(a.saleRef), prisma)); } catch (e) { return out(`Couldn't do that: ${(e as Error).message}`); }
      const corr = await loadEvidenceSource(mcp, scope, String(a.correspondenceRef));
      if (!corr) return out("That contradicting email isn't an inbound email on one of your sales. No approval issued.");
      const positionKey = positionKeyOf(sideKey, "chain_link", String(a.nodeRef), `chain_step:${key}`);
      // Only a genuinely HELD conflict citing THIS email can be dismissed-by-retention.
      const latest = await readLatestDecisionAny(prisma, positionKey);
      if (!latest || latest.basisKind !== "conflict_unresolved") return out("There is no held contradiction on this step to resolve. Nothing to keep or dismiss.");
      if (latest.basisCorrespondenceKey !== corr.correspondenceKey) return out("That email is not the contradiction currently held on this step. Check get_chain_checkins for the held conflict's correction reference.");
      const current = await readCurrentDecision(prisma, positionKey);
      if (!current) return out("There is no recorded position to retain on this step.");
      const nodeRetain = await prisma.chainLink.findUnique({ where: { id: String(a.nodeRef) }, select: { stubPropertyAddress: true, externalAddress: true, transaction: { select: { propertyAddress: true } } } });
      const addr = nodeRetain?.transaction?.propertyAddress ?? nodeRetain?.stubPropertyAddress ?? nodeRetain?.externalAddress ?? "A chain node on this sale";
      const curLabel = current.decidedState === "done" ? "confirmed" : current.decidedState === "undone" ? "not confirmed" : current.decidedState;
      // Load the SUPPORTING email that established the kept position, so the approver sees BOTH sides of the
      // contradiction (obs: Batch 3). It is the correspondence the current authoritative decision cites.
      const supporting = current.basisCorrespondenceKey ? await loadEvidenceSource(mcp, scope, current.basisCorrespondenceKey) : null;
      const payloadHash = hashPayload({ nodeRef: String(a.nodeRef), step: key, correctionKey: corr.correspondenceKey, mode: "retain", retainedState: current.decidedState });
      const binding = { action: "retain_chain_position", agencyId: agencyId ?? "", saleId: String(a.saleRef), payloadHash, stateVersion: current.id };
      const display = {
        kind: "chain_resolution" as const,
        propertyAddress: addr,
        heading: `Keep the current position: ${a.step}`,
        rows: [
          { label: "Chain step", value: String(a.step) },
          { label: "Current position", value: curLabel },
          { label: "Decision", value: "Keep this position and resolve the contradiction in its favour" },
        ],
        body: `This KEEPS the current recorded position ("${curLabel}") on the "${a.step}" step and resolves the contradiction in its favour, so it stops showing as an unresolved conflict. No position changes. Both emails are preserved. ${CHAIN_FRESHNESS_NOTE}`,
        bodyLabel: "What happens when executed",
        evidence: [
          ...(supporting ? [{ role: "Supporting (position kept)", from: evidenceSourceName(supporting), subject: supporting.subject, receivedAt: ukDate(supporting.receivedAt) }] : []),
          { role: "Contradiction (resolved, not deleted)", from: evidenceSourceName(corr), subject: corr.subject, receivedAt: ukDate(corr.receivedAt) },
        ],
      };
      const { ref, expiresInS } = await createPersistentApproval(mcp, actor.userId, binding, display, undefined, actor.grantId);
      const url = approvalUrl(ref);
      return out(`This KEEPS the current position on "${a.step}" (${curLabel}) and dismisses the contradicting email from ${evidenceSourceName(corr)}. It is NOT applied yet, and nothing about the position changes. Give the user this approval link as a Markdown link labelled "Open for approval" (present the link, not the raw URL); they review and confirm it in TSP, you cannot approve it yourself:\n${url ? `[Open for approval](${url})` : "(approval link unavailable)"}\nAfter they approve, call confirm_retain_position with this approvalRef. The link expires in ${Math.round(expiresInS / 60)} minutes.`, { approvalRef: ref, approvalUrl: url });
    },
  );

  server.registerTool(
    "confirm_retain_position",
    {
      title: "Apply an approved keep-the-current-position resolution",
      description: "Apply a retention previewed by preview_retain_position, using its approvalRef. Succeeds only if the user independently approved this exact resolution; refused if anything changed or the approval is stale/expired. It records the decision to keep the current position and dismiss the contradiction ATOMICALLY, changes NO position, and a replay cannot apply it twice.",
      inputSchema: { ...saleRef, ...nodeRef, step: z.string().min(1), correspondenceRef: z.string().min(1), approvalRef: z.string().min(1).describe("From preview_retain_position (must be user-approved)") },
    },
    async (a) =>
      runWrite(a, "confirm_retain_position", async (correlationId) => {
        const act = await chainActor();
        if (!act) throw new Error("Could not resolve your identity.");
        const key = resolveStepKey(String(a.step));
        if (!key) throw new Error(`Not a recognised step: "${a.step}".`);
        const { sideKey } = await resolveChainNodeEditScope(act, String(a.nodeRef), String(a.saleRef), prisma);
        const corr = await loadEvidenceSource(mcp, scope, String(a.correspondenceRef));
        if (!corr) throw new Error("That contradicting email isn't an inbound email in your scope.");
        const positionKey = positionKeyOf(sideKey, "chain_link", String(a.nodeRef), `chain_step:${key}`);
        const res = await prisma.$transaction(async (tx) => {
          const current = await readCurrentDecision(tx, positionKey);
          const retainedState = (current?.decidedState === "done" ? "done" : "undone") as "done" | "undone";
          const payloadHash = hashPayload({ nodeRef: String(a.nodeRef), step: key, correctionKey: corr.correspondenceKey, mode: "retain", retainedState });
          const binding = { action: "retain_chain_position", agencyId: agencyId ?? "", saleId: String(a.saleRef), payloadHash, stateVersion: current?.id ?? "none" };
          return consumeApprovalOnTx(tx, { ref: String(a.approvalRef), expected: binding, idempotencyKey: `retain:${a.nodeRef}:${key}:${corr.correspondenceKey}:${String(a.approvalRef)}`, actorUserId: actor.userId, executingGrantId: actor.grantId }, async (t) =>
            resolveChainRetainSvc(act, { linkId: String(a.nodeRef), stepKey: key, retainedState, source: evidenceSourceName(corr) ?? "the contradicting email", correctionKey: corr.correspondenceKey, prevDecisionId: current?.id ?? null, approvalRef: String(a.approvalRef), auditCorrelationId: correlationId, sideKey }, t));
        });
        if ("replay" in res) {
          const confirmedOnNode = await prisma.chainNodeStepMark.count({ where: { chainLinkId: String(a.nodeRef), sideKey } });
          const pos = (await readCurrentDecision(prisma, positionKey))?.decidedState === "done" ? "confirmed" : "not confirmed";
          return { note: `That resolution was already applied earlier, so nothing changed. The step "${a.step}" position was KEPT (${pos}) and the contradiction dismissed; this node has ${confirmedOnNode} of ${CHECK_IN_STEPS.length} steps confirmed. ${attributionLine(corr)}`, payload: { resolved: true, alreadyApplied: true, mutatedPosition: false, currentPosition: pos, confirmedStepsOnNode: confirmedOnNode } };
        }
        const position = res.result.retainedState === "done" ? "confirmed" : "not confirmed";
        const confirmedOnNode = res.result.steps.length;
        return { note: `Kept the current position on "${a.step}": it remains ${position} on your side, and the contradicting email from ${evidenceSourceName(corr)} has been dismissed. No position changed. This node has ${confirmedOnNode} of ${CHECK_IN_STEPS.length} steps confirmed. ${attributionLine(corr)}`, payload: { resolved: true, alreadyApplied: false, mutatedPosition: false, currentPosition: position, confirmedStepsOnNode: confirmedOnNode, stepsNote: `confirmedStepsOnNode = how many of the ${CHECK_IN_STEPS.length} check-in steps are confirmed on this node` } };
      }),
  );

  // ── Phase 3 Batch 3B: chain-neighbour invitations (class C) ──
  // email_invite / resend  -> brand + send the chain invite to an UNCLAIMED placeholder's agent
  //                           (mints the 60-day inviteToken + moves the link to SENT = a STATE
  //                           CHANGE that persists even when external delivery is intercepted).
  // share_link             -> mint a claimable manual share link (NO email). A claim-path grant.
  // revoke_share           -> revoke that share link.
  // All run on the app client (ChainLink is NOT granted to the restricted role) with the bound
  // approval re-checked in-tx AND the actor-built canManageStub gate (requireActorStubManage)
  // re-applied per write — never trusting a check a tool did earlier (plan §7). Share mint/revoke
  // are pure state changes (no email), so they are fully executed + verifiable under interception.
  const chainInviteAction = z.enum(["email_invite", "resend", "share_link", "revoke_share"]);
  const shareBase = () => process.env.NEXTAUTH_URL ?? "https://portal.thesalesprogressor.co.uk";
  const inviteStateVersion = (l: Awaited<ReturnType<typeof requireActorStubManage>>, action: string): string =>
    action === "share_link" || action === "revoke_share" ? `share:${l.shareToken ?? "none"}` : agentInviteState(l);

  server.registerTool(
    "preview_invite_chain_neighbour",
    {
      title: "Preview inviting a chain neighbour (or minting a share link) + mint an approval",
      description:
        "Preview a chain-placeholder invitation and mint a bound approval the user must confirm. Give the nodeRef of an UNCLAIMED placeholder (from get_chain_checkins/get_chain_workspace). " +
        "action:email_invite or resend brands + emails the other agent an invite to connect their sale (held on staging; the invite record still persists). " +
        "action:share_link mints a claimable link to copy to the other agent yourself (no email sent). action:revoke_share revokes that link. " +
        "Only an unclaimed placeholder your agency may manage can be invited. Nothing changes here.",
      inputSchema: { ...saleRef, ...nodeRef, action: chainInviteAction },
    },
    async (a) => {
      if (!(await saleInScope(mcp, scope, String(a.saleRef)))) return out(`No sale found for "${a.saleRef}" within your permitted scope. No approval issued.`);
      if (!(await matchesChain(a))) return out(wrongChain + " No approval issued.");
      const act = await chainActor();
      if (!act) return out("Could not resolve your identity. No approval issued.");
      const action = String(a.action) as "email_invite" | "resend" | "share_link" | "revoke_share";
      let link: Awaited<ReturnType<typeof requireActorStubManage>>;
      try { link = await requireActorStubManage(act, String(a.nodeRef), prisma); } catch (e) { return out(`${(e as Error).message} No approval issued.`); }
      if (action !== "revoke_share" && !link.stubPropertyAddress?.trim()) return out("Add a property and its agent before inviting anyone. A search contact is the client.");
      const addr = link.stubPropertyAddress ?? link.stubAgencyName ?? "this chain placeholder";
      if (action === "email_invite" || action === "resend") {
        if (!link.stubAgentEmail) return out("That placeholder has no agent email recorded, so an invite can't be emailed. Add the agent's email on the chain first (or use share_link to mint a link you send yourself). No approval issued.");
        if (action === "resend" && link.inviteResendCount >= 6) return out("This invite has already been re-sent the maximum number of times. No approval issued.");
      }
      if (action === "revoke_share" && !link.shareToken) return out("There's no share link on this placeholder to revoke. No approval issued.");
      const hasEmailInvite = link.inviteStatus === "SENT";
      // Render the ACTUAL branded email (sender, subject, body) for the approval on an email
      // action, redacting the secure claim link, so the user sees what would be sent.
      let rendered: { from: string; replyTo: string; to: string; subject: string; bodyPreview: string; originatorAgency: string } | null = null;
      if (action === "email_invite" || action === "resend") {
        const sentByName = (await mcp.readIdentity(actor.userId))?.name ?? "";
        const { renderChainInvitePreview } = await import("@/lib/services/mcp-invite");
        const r = await renderChainInvitePreview(String(a.nodeRef), sentByName).catch(() => null);
        if (r && !("error" in r)) rendered = r;
      }
      const consequence =
        action === "share_link"
          ? `Mints a claimable share link for ${addr} that you copy to the other agent yourself (no email is sent). The link does NOT expire; it stays valid until you revoke it.${link.shareToken ? " A share link already exists on this placeholder — minting again REUSES the exact same link; it is NEVER replaced or rotated, so any copy you already shared keeps working." : ""} REPLACEMENT: to issue a genuinely new link (invalidating the old one), you must revoke first and then mint again — there is no in-place rotation. Revoking is the ONLY way to disable a shared link. It is a SEPARATE credential from any emailed invite: minting, replacing or revoking the share link never affects an emailed invite, and vice versa.`
          : action === "revoke_share"
            ? `Revokes the share link for ${addr}: anyone still holding that link can no longer use it to connect.${hasEmailInvite ? " NOTE: this does NOT cancel the emailed invite already sent for this placeholder — that invite's own link stays valid (the two are separate credentials). The canonical app has no cancel for an emailed invite." : ""}`
            : `Emails ${link.stubAgentName ?? "the other agent"} (${link.stubAgentEmail}) a branded invite to connect their sale for ${addr}.${rendered ? ` Sender: ${rendered.from}. Subject: "${rendered.subject}".` : ""} The emailed invite link is valid for 60 days. On staging the email is HELD (not delivered); the invite is still recorded.`;
      const payloadHash = hashPayload({ nodeRef: String(a.nodeRef), action });
      const emailRows = (action === "email_invite" || action === "resend")
        ? [{ label: "From", value: rendered?.from ?? "the chain originator's authorised sender" }, ...(rendered?.replyTo ? [{ label: "Reply-to", value: rendered.replyTo }] : []), { label: "To", value: rendered?.to ?? `${link.stubAgentName ?? "agent"} <${link.stubAgentEmail}>` }, { label: "Subject", value: rendered?.subject ?? "An invitation to connect your sale" }, { label: "Validity", value: "60 days" }]
        : action === "share_link"
          ? [{ label: "Expiry", value: "none (revocable)" }, { label: "Existing link", value: link.shareToken ? "reused (not rotated)" : "new" }, { label: "Replacement", value: "revoke then re-mint (no in-place rotation)" }, { label: "Affects emailed invite", value: "no (separate credential)" }]
          : [{ label: "Affects emailed invite", value: "no — emailed invite stays valid" }];
      const display = { kind: (rendered ? "email" : "generic") as "email" | "generic", heading: action === "share_link" ? "Mint a chain share link" : action === "revoke_share" ? "Revoke a chain share link" : `${action === "resend" ? "Re-send" : "Send"} a chain invite`, rows: [{ label: "Placeholder", value: addr }, ...emailRows], body: rendered?.bodyPreview ?? consequence, bodyLabel: rendered ? "Email (secure link redacted)" : "Consequence" };
      const { ref, expiresInS } = await createPersistentApproval(mcp, actor.userId, { action: "invite_chain_neighbour", agencyId: agencyId ?? "", saleId: String(a.saleRef), payloadHash, stateVersion: inviteStateVersion(link, action) }, display, undefined, actor.grantId);
      const url = approvalUrl(ref);
      return out(`${consequence} Nothing is done yet. Give the user this approval link as a Markdown link labelled "Open for approval" (present the link, not the raw URL); you cannot approve it yourself:${url ? `\n[Open for approval](${url})` : ""}\nThen call invite_chain_neighbour with the same saleRef/nodeRef/action and this approvalRef. ${approvalExpiryNote(expiresInS)}`, { approvalRef: ref, approvalUrl: url, requiresUserConfirmation: true, ...emailPreviewPayload(rendered) });
    },
  );

  server.registerTool(
    "invite_chain_neighbour",
    {
      title: "Execute an approved chain-neighbour invitation / share-link action",
      description:
        "Carry out a chain-placeholder invitation using an approvalRef from preview_invite_chain_neighbour. email_invite/resend mint the invite credential + record the invite (email HELD on staging, never sent there); share_link returns a claimable URL; revoke_share removes it. Succeeds only if the user independently confirmed this exact action; refused if the placeholder changed since preview. Idempotent.",
      inputSchema: { ...saleRef, ...nodeRef, action: chainInviteAction, approvalRef: z.string().min(1).describe("From preview_invite_chain_neighbour (must be user-confirmed)") },
    },
    async (a) =>
      runWrite(a, "invite_chain_neighbour", async () => {
        const act = await chainActor();
        if (!act) throw new Error("Could not resolve your identity.");
        const action = String(a.action) as "email_invite" | "resend" | "share_link" | "revoke_share";
        const nodeRefVal = String(a.nodeRef);
        const approvalRef = String(a.approvalRef);
        // Load current state for the binding (must match preview's stateVersion) + the gate.
        let preLink: Awaited<ReturnType<typeof requireActorStubManage>>;
        try { preLink = await requireActorStubManage(act, nodeRefVal, prisma); } catch (e) { throw new Error((e as Error).message); }
        if (action !== "revoke_share" && !preLink.stubPropertyAddress?.trim()) throw new Error("Add a property and its agent before inviting anyone.");
        const payloadHash = hashPayload({ nodeRef: nodeRefVal, action });
        const binding = { action: "invite_chain_neighbour", agencyId: agencyId ?? "", saleId: String(a.saleRef), payloadHash, stateVersion: inviteStateVersion(preLink, action) };

        // Delivery mode (email actions only). Non-production is always intercept (held).
        const { getMcpDeliveryMode } = await import("@/lib/services/mcp-controls");
        const deliveryLive = (action === "email_invite" || action === "resend") ? (await getMcpDeliveryMode().catch(() => "intercept")) === "live" : false;
        const inviteToken = (action === "email_invite" || action === "resend") ? freshChainInviteToken() : null;

        // Atomic approval-consume + state change + (live-only) post-commit dispatch, on the app
        // client with the actor-built stub gate re-applied in-tx (lib/services/mcp-invite.ts).
        const { executeChainInviteWithApproval } = await import("@/lib/services/mcp-invite");
        const res = await executeChainInviteWithApproval({ ref: approvalRef, expected: binding, idempotencyKey: `invitechain:${approvalRef}`, actorUserId: actor.userId, grantId: actor.grantId, actor: act, nodeRef: nodeRefVal, action, inviteToken, deliveryLive, shareBaseUrl: shareBase() });
        if ("error" in res) throw new Error(res.error);
        if ("replay" in res) {
          if (action === "share_link") return { note: `That share link was already minted — nothing changed.`, payload: { shareUrl: res.shareUrl, duplicate: true } };
          return { note: `That action was already carried out — nothing changed.`, payload: { duplicate: true } };
        }
        if (action === "share_link") return { note: `Minted a claimable share link for this placeholder. Copy it to the other agent — anyone with it can connect their sale into your chain.`, payload: { shareUrl: res.shareUrl } };
        if (action === "revoke_share") return { note: `Revoked the share link for this placeholder. Anyone still holding it can no longer connect.`, payload: {} };
        return {
          note: res.held
            ? `Recorded the chain invite (the placeholder now shows "invited" and the claim link is live). Delivery is INTERCEPTED on this environment — the email is HELD and has NOT been sent. Never report it as sent/delivered.`
            : `Sent the chain invite and recorded it on the placeholder. This is acceptance, not confirmed delivery.`,
          payload: { recorded: true, delivery: res.held ? "intercepted_held" : "queued", delivered: false, sentExternally: !res.held },
        };
      }),
  );

  // ── Phase 3 Batch 3C: chain STRUCTURE management (edit_stub / move / remove) ──
  // Dynamic class split determined SERVER-SIDE from actual chain state (plan §2.6/§4):
  //   • remove  -> always class C (removing a node changes shared/claimed structure others rely on)
  //   • edit_stub -> class C when the chain holds a foreign claimed node, else class D
  //   • move    -> class D (the canonical service LOCKS it the moment any other party claims, so it
  //                can never touch shared structure; a shared/claimed chain returns "locked")
  // Human approval never overrides a canonical restriction: the gate (requireActorStubManage for
  // edit_stub/remove, canActorManageChain for move) is re-checked at preview AND inside the execute
  // transaction. Permissions, claim state and consequences are revalidated at execute (the approval's
  // stateVersion binds the shared flag + the node's claim/invite state, so a change makes it stale).
  // Private chain intel is untouched: these ops only move/remove/edit the actor's own placeholders;
  // side-key-walled intel (C1-C3) is never read or written here.
  //
  // Adding nodes (add_above/below/branch/insert), standalone chain create, and self-link/merge are a
  // bounded Phase-3 follow-up (doc 46): their canonical fns need transaction-injection (incl. the
  // large getChainV2 read-back and the selfLinkOwnSale merge) to keep a class-C approval atomic.
  const structureAction = z.enum(["edit_stub", "move", "remove"]);
  const stubShape = {
    stubPropertyAddress: z.string().optional(),
    stubAgencyName: z.string().optional(),
    stubAgentEmail: z.string().nullable().optional(),
    stubAgentName: z.string().nullable().optional(),
    stubAgentPhone: z.string().nullable().optional(),
    stubNotes: z.string().nullable().optional(),
  };
  // Load the node's chain + claim/invite state (app client) for class determination + stateVersion.
  async function loadStructureNode(nodeRefVal: string): Promise<{ chainId: string; transactionId: string | null; inviteStatus: string | null; hasShareToken: boolean } | null> {
    const l = await prisma.chainLink.findUnique({ where: { id: nodeRefVal }, select: { chainId: true, transactionId: true, inviteStatus: true, shareToken: true } });
    return l ? { chainId: l.chainId, transactionId: l.transactionId, inviteStatus: l.inviteStatus, hasShareToken: !!l.shareToken } : null;
  }
  // Class determination per the approved Phase-3 plan (doc 45 §2.6/§3): `remove` is ALWAYS class C
  // (removing a node and repacking positions is a change to shared/claimed chain structure — human
  // approval is always required, as originally approved); `move` is locked the moment a chain is
  // shared, so it can never touch shared structure (class D); `edit_stub` is class C only when the
  // chain actually holds another party's claimed sale, else class D. The earlier false-disclosure
  // defect was WORDING (asserting a foreign claimed sale when there was none), fixed at the
  // consequence copy below — NOT by dropping the approval requirement.
  async function structureIsClassC(act: NonNullable<Awaited<ReturnType<typeof chainActor>>>, action: "edit_stub" | "move" | "remove", chainId: string): Promise<boolean> {
    if (action === "remove") return true; // always class C (shared/claimed structure change)
    if (action === "move") return false; // locked when shared → never class C
    const { chainHasForeignClaimedNode } = await import("@/lib/services/chain-intel");
    return chainHasForeignClaimedNode(act, chainId, prisma);
  }
  const structureStateVersion = (shared: boolean, node: { transactionId: string | null; inviteStatus: string | null }): string =>
    `${shared ? "shared" : "private"}:${node.transactionId ?? "stub"}:${node.inviteStatus ?? ""}`;
  const structurePayloadHash = (action: string, nodeRefVal: string, stub: unknown, direction: unknown): string =>
    hashPayload({ action, nodeRef: nodeRefVal, stub: stub ?? null, direction: direction ?? null });

  server.registerTool(
    "preview_manage_chain_structure",
    {
      title: "Preview a class-C chain-structure change + mint an approval",
      description:
        "Preview a chain-structure change that AFFECTS SHARED/CLAIMED structure and mint a bound approval the user must confirm. Use this for action:remove (always), and for action:edit_stub when the chain contains a claimed sale owned by another party. For a change to a wholly-unclaimed structure (your own placeholders only), or action:move, NO approval is needed (call manage_chain_structure directly). Give the nodeRef (from get_chain_checkins/get_chain_workspace). Nothing changes here. Refused if you can't manage that node.",
      inputSchema: { ...saleRef, ...nodeRef, action: structureAction, direction: z.enum(["up", "down"]).optional(), ...stubShape },
    },
    async (a) => {
      if (!(await saleInScope(mcp, scope, String(a.saleRef)))) return out(`No sale found for "${a.saleRef}" within your permitted scope. No approval issued.`);
      if (!(await matchesChain(a))) return out(wrongChain + " No approval issued.");
      const act = await chainActor();
      if (!act) return out("Could not resolve your identity. No approval issued.");
      const action = String(a.action) as "edit_stub" | "move" | "remove";
      const nodeRefVal = String(a.nodeRef);
      const node = await loadStructureNode(nodeRefVal);
      if (!node) return out("That chain node was not found. No approval issued.");
      // Re-check the manage gate NOW (approval never granted for a node the actor can't manage).
      try {
        if (action === "move") { if (!(await canActorManageChain(act, node.chainId, prisma))) throw new Error("You don't have permission to reorder this chain."); }
        else { await requireActorStubManage(act, nodeRefVal, prisma); }
      } catch (e) { return out(`${(e as Error).message} No approval issued.`); }
      const shared = await structureIsClassC(act, action, node.chainId);
      if (!shared) return out(`This change doesn't affect shared/claimed structure (${action === "move" ? "reordering is only possible while the whole chain is your own unclaimed work" : "no other party has a claimed sale in this chain"}), so no approval is needed. Call manage_chain_structure directly with the same arguments.`);
      const stub = action === "edit_stub" ? { stubPropertyAddress: a.stubPropertyAddress, stubAgencyName: a.stubAgencyName, stubAgentEmail: a.stubAgentEmail, stubAgentName: a.stubAgentName, stubAgentPhone: a.stubAgentPhone, stubNotes: a.stubNotes } : undefined;
      // remove is ALWAYS class C, but only CALL it "another party's claimed sale" when that is
      // actually true (edit_stub reaches here only when shared, i.e. foreign-claimed).
      const { chainHasForeignClaimedNode } = await import("@/lib/services/chain-intel");
      const foreignClaimed = action === "remove" ? await chainHasForeignClaimedNode(act, node.chainId, prisma) : true;
      // §2d — on a REMOVE, the full canonical consequence (credentials on BOTH invite kinds, the
      // resulting positions, and whether a notification fires) is derived in the pure disclosure helper
      // from the node's actual invite/share state; see lib/mcp/preview-disclosure.ts + removeChainLink.
      const consequence = action === "remove"
        ? chainRemovalConsequence({ foreignClaimed, hasEmailInvite: node.inviteStatus === "SENT", hasShareToken: node.hasShareToken })
        : "Edits this placeholder's details in a chain that includes another party's claimed sale. Other participants see the updated placeholder.";
      const payloadHash = structurePayloadHash(action, nodeRefVal, stub, a.direction);
      const display = { kind: "generic" as const, heading: action === "remove" ? "Remove a chain placeholder" : "Edit a chain placeholder", rows: [{ label: "Action", value: action }, { label: "Node", value: nodeRefVal }], body: consequence, bodyLabel: "Consequence" };
      const { ref, expiresInS } = await createPersistentApproval(mcp, actor.userId, { action: "manage_chain_structure", agencyId: agencyId ?? "", saleId: String(a.saleRef), payloadHash, stateVersion: structureStateVersion(shared, node) }, display, undefined, actor.grantId);
      const url = approvalUrl(ref);
      return out(`${consequence} Nothing is changed yet. Give the user this approval link as a Markdown link labelled "Open for approval" (present the link, not the raw URL); you cannot approve it yourself:${url ? `\n[Open for approval](${url})` : ""}\nThen call manage_chain_structure with the same arguments and this approvalRef. The approval link expires in ${Math.round(expiresInS / 60)} minutes.`, { approvalRef: ref, approvalUrl: url, requiresUserConfirmation: true });
    },
  );

  server.registerTool(
    "manage_chain_structure",
    {
      title: "Edit, reorder or remove a chain placeholder",
      description:
        "Manage an existing chain placeholder: action:edit_stub (change its address/agency/agent details), action:move (reorder it one step up/down, only while the whole chain is your own unclaimed work), or action:remove (take it out). Give the nodeRef from get_chain_checkins/get_chain_workspace. A change to a wholly-unclaimed structure (and any move) runs immediately; a change that affects shared/claimed structure (remove always, or edit_stub when another party has a claimed sale in the chain) needs an approvalRef from preview_manage_chain_structure first. Only placeholders you may manage; a claimed sale is not a placeholder. To ADD a new placeholder, fork a branch, insert a middle node, start a brand-new chain, or link one of your own sales into a chain, use grow_chain (preview_grow_chain) instead.",
      inputSchema: { ...saleRef, ...nodeRef, action: structureAction, direction: z.enum(["up", "down"]).optional(), ...stubShape, approvalRef: z.string().optional().describe("Required for a class-C change (remove, or edit_stub on a shared chain); from preview_manage_chain_structure") },
    },
    async (a) =>
      runWrite(a, "manage_chain_structure", async () => {
        const act = await chainActor();
        if (!act) throw new Error("Could not resolve your identity.");
        const action = String(a.action) as "edit_stub" | "move" | "remove";
        const nodeRefVal = String(a.nodeRef);
        const node = await loadStructureNode(nodeRefVal);
        if (!node) throw new Error("That chain node was not found.");
        const shared = await structureIsClassC(act, action, node.chainId);
        const stub = action === "edit_stub" ? { stubPropertyAddress: a.stubPropertyAddress, stubAgencyName: a.stubAgencyName, stubAgentEmail: a.stubAgentEmail, stubAgentName: a.stubAgentName, stubAgentPhone: a.stubAgentPhone, stubNotes: a.stubNotes } : undefined;
        const direction = a.direction ? (String(a.direction) as "up" | "down") : undefined;
        const { executeChainStructureChange } = await import("@/lib/services/mcp-invite");

        let res;
        if (shared) {
          // Class C: an approvalRef is mandatory; execute atomically with the bound approval.
          if (!a.approvalRef) throw new Error("This change affects shared/claimed structure, so it needs approval. Call preview_manage_chain_structure first, then pass its approvalRef.");
          const payloadHash = structurePayloadHash(action, nodeRefVal, stub, direction);
          const binding = { action: "manage_chain_structure", agencyId: agencyId ?? "", saleId: String(a.saleRef), payloadHash, stateVersion: structureStateVersion(shared, node) };
          res = await executeChainStructureChange({ actor: act, nodeRef: nodeRefVal, action, stub, direction, approval: { ref: String(a.approvalRef), expected: binding, idempotencyKey: `chainstruct:${String(a.approvalRef)}`, grantId: actor.grantId } });
        } else {
          // Class D: approval-free internal write (the actor gate is applied inside the executor).
          res = await executeChainStructureChange({ actor: act, nodeRef: nodeRefVal, action, stub, direction });
        }
        if ("error" in res) throw new Error(res.error);
        if ("replay" in res) return { note: "That change was already applied; nothing changed.", payload: { duplicate: true } };
        if ("locked" in res) return { note: "That chain can't be reordered: it's locked because another party has claimed their sale (reordering is only possible while the whole chain is your own unclaimed work).", payload: { locked: true } };
        if ("noNeighbour" in res) return { note: "There's no adjacent placeholder to swap with in that direction.", payload: { noNeighbour: true } };
        return { note: res.note, payload: { action, shared } };
      }),
  );

  // ── Phase 3 Batch 3C (follow-up): chain GROWTH + self-link/merge + standalone create ──
  // Grows a chain (add a spine placeholder up/down, fork an onward branch, insert a middle node),
  // creates a brand-new chain around one of your OWN sales, or links/merges one of your own sales
  // into an existing chain. Same privileged chain bridge (lib/services/mcp-invite.ts → executeChainGrowth),
  // same actor-built gate (canActorManageChain) re-applied in-tx, same canonical fns (createChainV2 /
  // addChainLink / insertLinkAdjacent / addChainBranch / selfLinkOwnSale via their apply-core
  // extractions). Dynamic class split determined SERVER-SIDE from live state:
  //   • create     -> class D (a new chain around your own sale; nothing is shared yet)
  //   • add_node / add_branch / insert -> class D on a wholly-unclaimed / your-own chain; class C
  //     when the chain already holds another party's claimed sale (shared structure)
  //   • self_link  -> ALWAYS class C (joins/merges into an existing chain other parties may see)
  // direction/placement is up = above (toward the top of the chain) / down = below (toward the bottom).
  const growthAction = z.enum(["create", "add_node", "add_branch", "insert", "self_link", "confirm_no_chain", "reopen_setup", "track", "match_person"]);
  const upDown = z.enum(["up", "down"]);
  const toAboveBelow = (d: "up" | "down"): "above" | "below" => (d === "up" ? "above" : "below");

  // Resolve the target chain id + a lightweight fingerprint for the approval stateVersion (so a
  // material change to the chain between preview and execute makes a class-C approval stale).
  async function growthTargetChain(action: string, saleRefVal: string, nodeRefVal: string | undefined): Promise<{ chainId: string } | { error: string }> {
    if (action === "create") return { error: "create builds a new chain and has no target chain id." };
    if (!nodeRefVal) return { error: "Give the nodeRef of a node in the chain you're adding to (from get_chain_checkins/get_chain_workspace)." };
    const node = await prisma.chainLink.findUnique({ where: { id: nodeRefVal }, select: { chainId: true } });
    if (!node) return { error: "That chain node was not found." };
    return { chainId: node.chainId };
  }
  // Whether a self-link/merge actually touches ANOTHER party's CLAIMED sale — true if the TARGET
  // chain holds a foreign claimed node OR (a merge pulls the sale's current chain into the target)
  // the sale's existing chain holds one. self_link is ALWAYS class C regardless; this is used ONLY
  // for ACCURATE wording, so a wholly-own merge never gets the false "another party's claimed sale"
  // copy — but it still requires approval (per the approved plan, doc 45 §2.6/§3).
  async function selfLinkTouchesForeignClaim(act: NonNullable<Awaited<ReturnType<typeof chainActor>>>, targetChainId: string, saleId: string): Promise<boolean> {
    const { chainHasForeignClaimedNode } = await import("@/lib/services/chain-intel");
    if (await chainHasForeignClaimedNode(act, targetChainId, prisma)) return true;
    const srcLink = await prisma.chainLink.findFirst({ where: { transactionId: saleId }, select: { chainId: true } });
    if (srcLink && srcLink.chainId !== targetChainId) return chainHasForeignClaimedNode(act, srcLink.chainId, prisma);
    return false;
  }
  // Class per the approved plan (doc 45 §2.6/§3): create = D (a new chain around your own sale,
  // nothing shared yet); self_link = ALWAYS C (it joins/merges into an existing chain other parties
  // may see); add_node/add_branch/insert = C only when the chain holds another party's claimed sale.
  async function growthIsClassC(act: NonNullable<Awaited<ReturnType<typeof chainActor>>>, action: string, chainId: string | null): Promise<boolean> {
    if (action === "create") return false;
    if (action === "self_link") return true;
    if (!chainId) return false;
    const { chainHasForeignClaimedNode } = await import("@/lib/services/chain-intel");
    return chainHasForeignClaimedNode(act, chainId, prisma);
  }
  const growthStub = (a: Record<string, unknown>) => ({ stubPropertyAddress: a.stubPropertyAddress as string | undefined, stubAgencyName: a.stubAgencyName as string | undefined, stubAgentEmail: a.stubAgentEmail as string | null | undefined, stubAgentName: a.stubAgentName as string | null | undefined, stubAgentPhone: a.stubAgentPhone as string | null | undefined, stubNotes: a.stubNotes as string | null | undefined });
  const growthPayloadHash = (action: string, saleRefVal: string, nodeRefVal: string | undefined, direction: string | undefined, stub: unknown): string =>
    hashPayload({ action, saleRef: saleRefVal, nodeRef: nodeRefVal ?? null, direction: direction ?? null, stub: stub ?? null });
  // Build the executor op from the tool args (direction up/down → above/below).
  function buildGrowthOp(action: string, saleRefVal: string, chainId: string | null, nodeRefVal: string | undefined, direction: "up" | "down" | undefined, a: Record<string, unknown>): import("@/lib/services/mcp-invite").ChainGrowthOp | { error: string } {
    const stub = growthStub(a);
    if (action === "create") return { kind: "create", saleId: saleRefVal, ...(direction ? { stub: { direction: toAboveBelow(direction), ...stub } } : {}) };
    if (!chainId) return { error: "No target chain resolved." };
    if (action === "add_node") { if (!direction) return { error: "add_node needs direction: up (above) or down (below)." }; return { kind: "add_node", chainId, direction: toAboveBelow(direction), stub }; }
    if (action === "add_branch") { if (!nodeRefVal) return { error: "add_branch needs the nodeRef of the sale to fork the onward purchase above." }; return { kind: "add_branch", chainId, forkFromLinkId: nodeRefVal, stub }; }
    if (action === "insert") { if (!nodeRefVal || !direction) return { error: "insert needs the anchor nodeRef and direction (up = above it, down = below it)." }; return { kind: "insert", chainId, anchorLinkId: nodeRefVal, placement: toAboveBelow(direction), stub }; }
    // self_link
    if (!nodeRefVal || !direction) return { error: "self_link needs the anchor nodeRef in the target chain and direction (up = above it, down = below it)." };
    return { kind: "self_link", chainId, saleId: saleRefVal, anchorLinkId: nodeRefVal, placement: toAboveBelow(direction) };
  }

  server.registerTool(
    "preview_grow_chain",
    {
      title: "Review chain setup or linking a sale",
      description:
        "Use action match_person with one expressly identified buyer and seller from get_chain_checkins matchPeople. This can enable portal confirmations on both properties. Always review separately in TSP. Use action track and report to open, set address or facts, confirm or undo a step on a reported linked property. Get the tracker from get_chain_checkins first. Always obtain separate TSP approval. Never infer a step. Use confirm_no_chain for an explicitly chain-free sale or reopen_setup to undo that decision. Give only saleRef and action for the preview. Both require separate TSP approval. Preview adding to a chain and, when the change affects shared structure, mint a bound approval the user must confirm. action:create starts a new chain around one of your own sales (saleRef; add an optional first placeholder with direction+stub). action:add_node adds a placeholder to the spine (direction up=above/down=below) of the chain nodeRef belongs to. action:add_branch forks an onward purchase above the sale at nodeRef. action:insert slots a placeholder beside nodeRef (direction up=above/down=below). action:self_link links (or merges) one of your OWN sales (saleRef) into the chain containing nodeRef, beside it (direction up/down). create and an add to a wholly-unclaimed/your-own chain need NO approval (call grow_chain directly); self_link always, and any add to a chain that holds another party's claimed sale, need this approval first. Nothing changes here.",
      inputSchema: { ...saleRef, nodeRef: z.string().optional().describe("A node in the target chain (anchor/fork for add_branch/insert/self_link, or any node to identify the chain for add_node). Omit for create."), action: growthAction, report: reportSchema.optional(), match: personPair.optional(), direction: upDown.optional().describe("up = above (toward the top), down = below (toward the bottom)"), ...stubShape },
    },
    async (a) => {
      if (a.action === "match_person") return reviewPerson(setupContext, a, false);
      if (a.match) return out("Use match_person for one pair on two linked files.");
      if (a.action === "track") return reviewReport(setupContext, a, false);
      if (a.report) return out("Use action track for a linked property report. Check the sale and choose one change.");
      if (a.action === "confirm_no_chain" || a.action === "reopen_setup") {
        return reviewChainSetup(setupContext, a, a.action, false);
      }
      if (!(await saleInScope(mcp, scope, String(a.saleRef)))) return out(`No sale found for "${a.saleRef}" within your permitted scope. No approval issued.`);
      if (!(await matchesChain(a))) return out(wrongChain + " No approval issued.");
      const act = await chainActor();
      if (!act) return out("Could not resolve your identity. No approval issued.");
      const action = String(a.action);
      const nodeRefVal = a.nodeRef ? String(a.nodeRef) : undefined;
      const direction = a.direction ? (String(a.direction) as "up" | "down") : undefined;
      let chainId: string | null = null;
      if (action !== "create") {
        const tc = await growthTargetChain(action, String(a.saleRef), nodeRefVal);
        if ("error" in tc) return out(`${tc.error} No approval issued.`);
        chainId = tc.chainId;
        // Re-check the manage gate NOW (approval is never granted for a chain the actor can't manage).
        if (!(await canActorManageChain(act, chainId, prisma))) return out("You don't have permission to add to this chain. No approval issued.");
      }
      const classC = await growthIsClassC(act, action, chainId);
      const op = buildGrowthOp(action, String(a.saleRef), chainId, nodeRefVal, direction, a as Record<string, unknown>);
      if ("error" in op) return out(`${op.error} No approval issued.`);
      const { chainGrowthVersion } = await import("@/lib/services/mcp-invite");
      const stateVersion = classC && chainId ? await chainGrowthVersion(prisma, act, action, String(a.saleRef), chainId) : null;
      // self_link/merge: run the EXACT canonical merge as a rolled-back DRY-RUN so the preview
      // states the true resulting ladder (positions, displaced nodes, our new slot), refuses an
      // unsafe/ineligible merge via the canonical reason (never an ambiguous guess), and confirms
      // private chain intelligence is preserved. Computed for BOTH classes (the structure matters
      // whether or not approval is required); a refusal stops here before any approval/direct call.
      let mergeText = "";
      let mergeRows: Array<{ label: string; value: string }> = [];
      let mergeData: Record<string, unknown> | undefined;
      // Does this self-link actually touch another party's claimed sale? For WORDING only —
      // self_link is always class C regardless (the approval requirement never depends on it).
      let selfLinkForeign = false;
      if (action === "self_link" && chainId && nodeRefVal && direction) {
        selfLinkForeign = await selfLinkTouchesForeignClaim(act, chainId, String(a.saleRef));
        const { previewSelfLinkMerge } = await import("@/lib/services/chains");
        const { selfLinkReason } = await import("@/lib/services/mcp-invite");
        const mp = await previewSelfLinkMerge({ chainId, userId: act.userId, transactionId: String(a.saleRef), context: { kind: "between", anchorLinkId: nodeRefVal, placement: toAboveBelow(direction) }, scope: act.scope });
        if (!mp.ok) return out(`This self-link can't be done: ${selfLinkReason(mp.reason)} No approval issued, nothing changed.`, { refused: true, reason: mp.reason });
        if (!mp.intelPreserved) return out("This self-link can't be done safely: the merge would not preserve your private chain intelligence. Refusing rather than proceeding. No approval issued.", { refused: true, reason: "intel_at_risk" });
        const ladderStr = mp.ladder.map((n) => `  ${n.position}. ${n.address}${n.isOurSale ? "  <- your sale" : n.incoming ? "  (moved in)" : ""}${n.claimed ? "" : "  [unclaimed]"}`).join("\n");
        // §2e — flag BEFORE approval when the result doesn't satisfy the requested positioning: a
        // multi-link merge can place the sale a few rungs from the anchor (its whole chain came too).
        const placementFlag = !mp.placementSatisfied
          ? ` HEADS UP: you asked to place your sale directly ${toAboveBelow(direction)} the chosen node, but because your sale's whole chain merges in, your sale ends up ${mp.positionsFromAnchor} position${mp.positionsFromAnchor === 1 ? "" : "s"} from it (not directly beside it). Review the resulting chain below before approving.`
          : "";
        mergeText = `${mp.willMerge ? `Your sale already heads its own chain, so that whole chain (${mp.incomingSpineCount} spine link${mp.incomingSpineCount === 1 ? "" : "s"}) MERGES into this one.` : "Links your sale into this chain as a new node."} Your sale lands at position ${mp.ourNewPosition ?? "?"} of ${mp.resultingSize}.${placementFlag} ${mp.displaced.length ? `${mp.displaced.length} existing node${mp.displaced.length === 1 ? "" : "s"} shift down to make room.` : "No existing node changes position."} Your private chain intelligence (notes, break-chain stance, chase log, solicitor records) is PRESERVED — it rides with your links, which keep their identity. Resulting chain (top to bottom):\n${ladderStr}`;
        mergeRows = [{ label: "Your new position", value: `${mp.ourNewPosition ?? "?"} of ${mp.resultingSize}` }, { label: "Requested placement", value: mp.placementSatisfied ? `satisfied (directly ${toAboveBelow(direction)} the node)` : `NOT met — ${mp.positionsFromAnchor} rung(s) from the node` }, { label: mp.willMerge ? "Merge" : "Link", value: mp.willMerge ? `${mp.incomingSpineCount} spine link${mp.incomingSpineCount === 1 ? "" : "s"} moved in` : "single node" }, { label: "Displaced", value: mp.displaced.length ? `${mp.displaced.length} node${mp.displaced.length === 1 ? "" : "s"} shift down` : "none" }, { label: "Private intel", value: "preserved" }];
        mergeData = { willMerge: mp.willMerge, ourNewPosition: mp.ourNewPosition, resultingSize: mp.resultingSize, displaced: mp.displaced, ladder: mp.ladder, intelPreserved: mp.intelPreserved, mergedFromChainId: mp.mergedFromChainId };
      }

      if (!classC) {
        // Only create + add_node/add_branch/insert on a wholly-own chain reach here (self_link is
        // always class C). create = a brand-new chain; the adds = a chain with no foreign claimed sale.
        const why = action === "create"
          ? "creates a new chain for your sale"
          : "change is to a chain that has no other party's claimed sale (only your own sales and placeholders)";
        return out(`This ${why}, so no approval is needed. Call grow_chain directly with the same arguments.`);
      }
      const stub = growthStub(a as Record<string, unknown>);
      const consequence =
        action === "self_link"
          ? `${selfLinkForeign ? "Links your sale into a chain that includes another party's claimed sale." : "Links your sale into this chain. This is a change to shared chain structure, so it needs your confirmation."} ${mergeText || "Other participants' view of the chain changes."}`
          : `Adds a placeholder to a chain that includes another party's claimed sale. Other participants see the updated chain.`;
      const payloadHash = growthPayloadHash(action, String(a.saleRef), nodeRefVal, direction, stub);
      if (!chainId || !stateVersion || stateVersion !== await chainGrowthVersion(prisma, act, action, String(a.saleRef), chainId)) {
        return out("The chain changed during the preview. Check both sales and ask again. No approval issued.");
      }
      const display = { kind: "generic" as const, heading: action === "self_link" ? "Link your sale into a chain" : "Add to a shared chain", rows: [{ label: "Action", value: action }, ...(nodeRefVal ? [{ label: "Node", value: nodeRefVal }] : []), ...(direction ? [{ label: "Direction", value: toAboveBelow(direction) }] : []), ...mergeRows], body: consequence, bodyLabel: "Consequence" };
      const { ref, expiresInS } = await createPersistentApproval(mcp, actor.userId, { action: "grow_chain", agencyId: agencyId ?? "", saleId: String(a.saleRef), payloadHash, stateVersion }, display, undefined, actor.grantId);
      const url = approvalUrl(ref);
      return out(`${consequence} Nothing is changed yet. Give the user this approval link as a Markdown link labelled "Open for approval" (present the link, not the raw URL); you cannot approve it yourself:${url ? `\n[Open for approval](${url})` : ""}\nThen call grow_chain with the same arguments and this approvalRef. The link expires in ${Math.round(expiresInS / 60)} minutes.`, { approvalRef: ref, approvalUrl: url, requiresUserConfirmation: true });
    },
  );

  server.registerTool(
    "grow_chain",
    {
      title: "Set up a sale’s chain or link a sale",
      description:
        "For match_person use only the same pair, side and approvalRef from its separate signed-in review. Apply an approved track request with unchanged report and approvalRef. Use confirm_no_chain for an explicitly chain-free sale or reopen_setup to undo that decision. Give only saleRef and action for the preview. Both require separate TSP approval. Pass the resulting approvalRef with the same arguments. Grow a chain or link one of your own sales into it. action:create (new chain around saleRef, optional first placeholder via direction+stub), add_node (spine placeholder, direction up=above/down=below), add_branch (onward purchase forked above the sale at nodeRef), insert (placeholder beside nodeRef, direction up/down), self_link (link/merge your own sale saleRef beside nodeRef, direction up/down). create and an add to a wholly-unclaimed / your-own chain run immediately; self_link always, and an add to a chain holding another party's claimed sale, need an approvalRef from preview_grow_chain first. Idempotent. Only chains you may manage; a claimed sale is not a placeholder you can edit.",
      inputSchema: { ...saleRef, nodeRef: z.string().optional().describe("A node in the target chain. Omit for create."), action: growthAction, report: reportSchema.optional(), match: personPair.optional(), direction: upDown.optional().describe("up = above / down = below"), ...stubShape, approvalRef: z.string().optional().describe("Required for confirm_no_chain, reopen_setup, self_link or an add to a shared chain. Use preview_grow_chain.") },
    },
    async (a) => {
      if (a.action === "match_person") return reviewPerson(setupContext, a, true);
      if (a.match) return out("Use match_person for one pair on two linked files.");
      if (a.action === "track") return reviewReport(setupContext, a, true);
      if (a.report) return out("Use action track for a linked property report. Check the sale and choose one change.");
      if (a.action === "confirm_no_chain" || a.action === "reopen_setup") {
        return reviewChainSetup(setupContext, a, a.action, true);
      }
      return runWrite(a, "grow_chain", async () => {
        const act = await chainActor();
        if (!act) throw new Error("Could not resolve your identity.");
        const action = String(a.action);
        const nodeRefVal = a.nodeRef ? String(a.nodeRef) : undefined;
        const direction = a.direction ? (String(a.direction) as "up" | "down") : undefined;
        let chainId: string | null = null;
        if (action !== "create") {
          const tc = await growthTargetChain(action, String(a.saleRef), nodeRefVal);
          if ("error" in tc) throw new Error(tc.error);
          chainId = tc.chainId;
        }
        const classC = await growthIsClassC(act, action, chainId);
        const op = buildGrowthOp(action, String(a.saleRef), chainId, nodeRefVal, direction, a as Record<string, unknown>);
        if ("error" in op) throw new Error(op.error);
        const { executeChainGrowth, chainGrowthVersion } = await import("@/lib/services/mcp-invite");

        let res;
        if (classC) {
          if (!a.approvalRef) throw new Error("This change affects shared/claimed structure (or is a self-link), so it needs approval. Call preview_grow_chain first, then pass its approvalRef.");
          const stub = growthStub(a as Record<string, unknown>);
          const payloadHash = growthPayloadHash(action, String(a.saleRef), nodeRefVal, direction, stub);
          if (!chainId) throw new Error("Check the current chain in TSP.");
          const stateVersion = await chainGrowthVersion(prisma, act, action, String(a.saleRef), chainId);
          const binding = { action: "grow_chain", agencyId: agencyId ?? "", saleId: String(a.saleRef), payloadHash, stateVersion };
          res = await executeChainGrowth({ actor: act, op, approval: { ref: String(a.approvalRef), expected: binding, idempotencyKey: `growchain:${String(a.approvalRef)}`, grantId: actor.grantId } });
        } else {
          res = await executeChainGrowth({ actor: act, op });
        }
        if ("error" in res) throw new Error(res.error);
        if ("replay" in res) return { note: "That change was already applied; nothing changed.", payload: { duplicate: true } };
        return { note: res.note, payload: { action, classC } };
      });
    },
  );
}
