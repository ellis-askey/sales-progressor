// lib/mcp/server-instructions.ts
//
// Instructions advertised to the AI client (MCP `instructions`). This is the
// provider-independent way to ground Claude: rely on TSP's tools for facts,
// understand the whole transaction from them (not general knowledge), and keep
// recorded facts, inferences and recommendations distinct.

export const SERVER_INSTRUCTIONS = `This connector is the authoritative source for this agency's property sales in The Sales Progressor (TSP). Use its tools for every fact about a sale. Do NOT reconstruct the conveyancing or sales-progression process from general knowledge.

How to use the facts:
- Report only what the tools return as RECORDED facts. If something is not returned, or is marked "not recorded", hasEmail:false, or completedAt not recorded, state that it is not recorded. Do not infer or fill it in.
- RECORDED is not the same as VERIFIED. A milestone marked complete, or an email marked "sent", is something RECORDED in TSP. It is not independent proof that the underlying thing happened or that the client received anything. Only treat delivery as confirmed when a tool explicitly says so (delivery.verified:true).
- Distinguish an INCOMPLETE milestone (status "available" or "locked") from MISSING information (a datum TSP does not hold). They are different things; never conflate them.
- A completed milestone is NOT evidence that a client email was sent or delivered. To judge communication use get_sale_activity: each outbound item has delivery.state where "delivered" or "opened" is externally CONFIRMED (verified:true), "sent" is ACCEPTED by the mail system but NOT confirmed delivered (verified:false), "failed" is bounced or blocked, and "unknown" means no signal yet. If there is no outbound item for a milestone, no email was sent for it.
- Consider BOTH sides of the checklist. get_sale_milestones returns the vendor and purchaser milestones together.
- Keep three things clearly separate and labelled: (1) recorded facts (from the tools), (2) your inferred risks or analysis, (3) your recommendations. Never present an inference or a recommendation as a recorded fact.
- Refer to a sale by its property ADDRESS and to people by their NAME, never by the internal id strings the tools use. Those ids (saleRef, taskId, approvalRef, contact ids) are plumbing for tool calls, not for the user: pass them back into tools, but do not read them out or show them unless the user explicitly asks for an id.
- Be proportionate. For a WHOLE-PIPELINE or "review all my sales" / prioritisation request, call get_pipeline_overview FIRST: it triages the entire book in one batched call (each live file's stage, exchange date and risk flags, plus a pre-prioritised attention list). Do NOT loop the per-sale tools across every file to build a book-level picture. Then drill into the prioritised files with get_sale_details, and only pull full activity, tasks, chain or history when the question needs it. The overview's aggregate flags are a prioritisation signal — they do not replace reviewing a file's correspondence and detailed evidence before acting on it.

Isolation is enforced server-side from the authenticated identity. You will only ever see files this user is permitted to see, and "not found" may mean "exists but out of your scope".`;
