// lib/mcp/preview-disclosure.ts
//
// Pure response-wording derivations for the MCP PREVIEW responses (Phase 3 closure — response-accuracy
// follow-up). Extracted so the exact disclosure wording/payload shape is unit-testable WITHOUT a server
// runtime (the tool handlers import server-only), and so the MCP RESPONSE the model receives — not just
// the approval `display` payload rendered inside TSP — carries the full, accurate consequence. Every
// input is a CANONICAL fact already read by the handler (the rendered email, the link's invite/share
// state, the canonical sale-details delta, the caller's role); these helpers only PHRASE the
// already-determined outcome. They NEVER recompute a gate rule, invent a consequence, or hold a secret —
// the rendered body passed in is already redacted by the canonical render helpers (lib/services/mcp-invite.ts).

// ── Rendered-email preview exposed ON THE RESPONSE (issue: previews returned the body only inside the
// approval display, never in the MCP response). The body handed in is ALREADY redacted (the secure
// claim/portal link is replaced with a placeholder by preparePortalInvite / renderChainInvitePreview),
// so this never leaks a credential. Returns a payload fragment to spread into the tool's `out(...)` payload.
export type RenderedEmailPreview = {
  from: string;
  replyTo?: string | null;
  to?: string;
  subject: string;
  bodyPreview: string;
} | null | undefined;

export function emailPreviewPayload(rendered: RenderedEmailPreview, link: "chain" | "portal" = "chain"): {
  emailPreview?: { from: string; replyTo?: string; to?: string; subject: string; body: string; redaction: string };
} {
  if (!rendered) return {};
  return {
    emailPreview: {
      from: rendered.from,
      ...(rendered.replyTo ? { replyTo: rendered.replyTo } : {}),
      ...(rendered.to ? { to: rendered.to } : {}),
      subject: rendered.subject,
      body: rendered.bodyPreview,
      redaction: link === "portal"
        ? "The private portal link is redacted. Sending this invitation uses the existing link without resetting it."
        : "The secure link is redacted; the real one-time link is generated only when the invite is actually sent.",
    },
  };
}

// ── Portal invite: reuse-vs-replace of the secure credential (issue: resend never said whether the
// existing portal link is reused or a new one issued). Canonical fact: the portal path has NO token
// rotation — a resend re-sends the SAME portalToken. Returns the sentence to append to the consequence;
// empty for a first invite (there is no prior credential to reuse).
export function portalInviteReuseNote(action: "invite" | "resend"): string {
  return action === "resend"
    ? " This re-sends the SAME secure portal link issued before — the existing credential is reused, never replaced or rotated, so any link the client already holds keeps working."
    : "";
}

// ── Chain share-link / invite approval expiry (issue: the trailing "The link expires in N minutes"
// used the bare word "link", colliding with the share-link's own "does NOT expire" / the emailed
// invite's "60 days"). Name it the APPROVAL link and point back to the credential's own validity.
export function approvalExpiryNote(expiresInS: number): string {
  return `The approval link expires in ${Math.round(expiresInS / 60)} minutes — that is the one-time approval, NOT the share link or emailed invite (each credential's own validity is stated above).`;
}

// ── Chain removal: the full consequence (issue: the preview did not say what happens to BOTH credential
// kinds, the resulting positions, AND whether notifications fire). Canonical facts (lib/services/chains.ts
// removeChainLink): deleting the link row drops its inviteToken + shareToken (so both credentials stop
// working), repackPositions renumbers ONLY the removed node's branch, and NO neighbour notification is
// enqueued anywhere on the remove path.
export function chainRemovalConsequence(opts: {
  foreignClaimed: boolean;
  hasEmailInvite: boolean;
  hasShareToken: boolean;
}): string {
  const structure = opts.foreignClaimed
    ? "Removes this placeholder from a chain that includes another party's claimed sale, and repacks the remaining positions in that branch of the chain. Other participants' view of the chain changes."
    : "Removes this placeholder and repacks the remaining positions in that branch of the chain. This is a change to shared chain structure, so it needs your confirmation.";

  const creds = opts.hasEmailInvite || opts.hasShareToken
    ? ` Outstanding invitations are invalidated: ${[
        opts.hasEmailInvite ? "the emailed invite's claim link" : null,
        opts.hasShareToken ? "any share link" : null,
      ].filter(Boolean).join(" and ")} for this placeholder stops working once it's removed.`
    : " It has no outstanding emailed invite or share link, so no credential is affected.";

  const notifications =
    " No notification is sent to the other participants; the change simply shows in their chain view when they next look.";

  return structure + creds + notifications;
}

// ── Sale-details amendment downstream (issue: expose the ACTUAL affected milestone dependencies +
// reminder/chase consequences, not a generic line). Names come straight from the canonical
// getSaleDetailsDelta (becomingNotRequired / becomingRequired); the cascade described is exactly what
// confirmSaleDetailsAction applies — reminders/chases on the now-not-required steps stand down, reactivated
// steps re-materialise theirs, and the exchange-readiness gate re-checks each affected side. Nothing invented.
export function amendDownstreamDisclosure(opts: {
  becomingNotRequired: string[];
  becomingRequired: string[];
  affectedSides: string[];
}): string {
  if (opts.becomingNotRequired.length === 0 && opts.becomingRequired.length === 0) {
    return "Downstream: no step changes required-status, so no reminder or chase is stood down or reactivated.";
  }
  const parts: string[] = [];
  if (opts.becomingNotRequired.length) {
    parts.push(`the active reminder/chase on each now-not-required step (${opts.becomingNotRequired.join("; ")}) is stood down`);
  }
  if (opts.becomingRequired.length) {
    parts.push(`the reactivated step${opts.becomingRequired.length === 1 ? "" : "s"} (${opts.becomingRequired.join("; ")}) re-materialise${opts.becomingRequired.length === 1 ? "s" : ""} its reminders`);
  }
  const sides = opts.affectedSides.length ? opts.affectedSides.join(" + ") : "affected";
  parts.push(`the exchange-readiness gate re-checks for the ${sides} side${opts.affectedSides.length === 1 ? "" : "s"}`);
  return `Downstream: ${parts.join(", ")}.`;
}

// ── Commercial-fee permission gate (issue: a READ of the referral was refused with wording that said
// "Amending commercial fee data…", which is wrong for a read). Role-neutral; the verb matches the purpose.
export function commercialFeeGateMessage(role: string | null, purpose: "amend" | "read"): string | null {
  if (role === "director" || role === "admin" || role === "superadmin") return null;
  const verb = purpose === "read" ? "Reading" : "Amending";
  return `${verb} commercial fee data requires director (or admin) permission, which this account doesn't have.`;
}

// ── Phase 4 Batch 4A — milestone REVERSAL consequence disclosure (reverse_milestone). PHRASES the
// canonical consequences reverseMilestoneWithCascade will apply, from facts the tool already read
// (the milestone, the currently-not-required NR_CASCADE steps it reinstates, and whether the code is
// an exchange or completion code). Reverse ≠ undo: reverseMilestoneWithCascade reverses the primary
// step + its NR_CASCADE only (no bilateral partner, no downstream unless the caller passes ids), so
// this disclosure deliberately does NOT claim a downstream or bilateral cascade. Returned on BOTH the
// MCP response payload and the approval display so the model and the human see identical facts.
export type ReverseMilestoneDisclosure = {
  milestone: string;
  side: "seller" | "buyer";
  reinstatedNotRequiredSteps: string[];
  remindersAndChasesCancelled: boolean;
  queuedEmailsCancelled: boolean;
  exchangeGateMayRelock: boolean;
  billing: string;
  referral: string;
  fileReopens: boolean;
  historyPreserved: string;
};

// ── Phase 4 Batch 4A — milestone UNDO consequence disclosure (undo ≠ reverse). Undo reverses the
// target PLUS its bilateral partner (VM19↔PM26, VM20↔PM27) and offers two canonical modes from
// getUndoImpact: cascade (downstream completed steps also reverse) vs target_only (downstream stay
// complete but are flagged out-of-order). The percents and cascade list are the CANONICAL projections
// from getUndoImpact — never invented. Shown on BOTH the MCP response and the approval display.
export type UndoMilestoneDisclosure = {
  milestone: string;
  side: "seller" | "buyer";
  bilateralPartner: string | null;
  mode: "target_only" | "cascade";
  downstreamAffected: string[];
  progress: { currentPercent: number; projectedPercent: number };
  remindersAndChasesCancelled: boolean;
  queuedEmailsCancelled: boolean;
  exchangeGateMayRelock: boolean;
  billing: string;
  referral: string;
  fileReopens: boolean;
  historyPreserved: string;
};

export function undoMilestoneDisclosure(opts: {
  name: string;
  side: "vendor" | "purchaser";
  partnerName: string | null;
  // True when the bilateral partner is ALREADY incomplete: it is NOT reversed again (no new decision,
  // no new note after the 2026-12-13 correction) — it only re-locks via the dependency recalculation.
  partnerAlreadyIncomplete?: boolean;
  mode: "target_only" | "cascade";
  cascadeNames: string[];
  currentPercent: number;
  targetOnlyPercent: number;
  cascadePercent: number;
  isExchangeCode: boolean;
  isCompletionCode: boolean;
  // D-8: the ACTUAL permission-aware billing consequence for THIS sale, from describeExchangeReversalBilling
  // (run on the restricted MCP read client by the caller). When present it replaces the generic exchange
  // billing sentence so an authorised director sees the real figure; null/absent falls back to generic.
  billingNote?: string | null;
}): { consequence: string; disclosure: UndoMilestoneDisclosure } {
  const sideLabel = opts.side === "vendor" ? "seller" : "buyer";
  const projected = opts.mode === "cascade" ? opts.cascadePercent : opts.targetOnlyPercent;
  const parts: string[] = [`Undoes "${opts.name}" (${sideLabel} side) back to incomplete.`];
  if (opts.partnerName && opts.partnerAlreadyIncomplete) {
    parts.push(`Its bilateral counterpart "${opts.partnerName}" is ALREADY incomplete — it is not reversed again (no new reversal is recorded against it); it simply stays incomplete and may re-lock while its prerequisite is outstanding.`);
  } else if (opts.partnerName) {
    parts.push(`Its bilateral counterpart "${opts.partnerName}" is undone with it (the two sides move together).`);
  }
  if (opts.mode === "cascade" && opts.cascadeNames.length) {
    parts.push(`CASCADE mode: ${opts.cascadeNames.length} downstream completed step${opts.cascadeNames.length === 1 ? "" : "s"} also reverse (${opts.cascadeNames.join("; ")}).`);
  } else if (opts.mode === "target_only" && opts.cascadeNames.length) {
    parts.push(`TARGET-ONLY mode: ${opts.cascadeNames.length} downstream completed step${opts.cascadeNames.length === 1 ? "" : "s"} stay complete but are flagged as completed out of order (${opts.cascadeNames.join("; ")}).`);
  }
  parts.push(`Progress ${opts.currentPercent}% -> ${projected}%.`);
  parts.push("Reminders/chases on the undone steps are cancelled (history kept); queued-but-unsent client/chain emails for them are cancelled; dependent steps whose prerequisites no longer hold re-lock; the exchange-readiness gate re-locks if a blocker was undone.");
  parts.push("After the change commits, the reminder engine re-evaluates the whole file: reminders and chases on the affected steps stand down (history kept), and reminders/chases for OTHER outstanding steps may be created or reactivated as part of that recalculation — the exact items are determined at execution and reported back, not guessed here.");
  const billing = opts.isExchangeCode
    ? (opts.billingNote && opts.billingNote.trim()
        ? opts.billingNote
        : "corrects the sale position (un-stamps exchange) but does NOT automatically reverse billing: where an agency exchange fee was charged, a billing adjustment request is submitted to TSP for review (approve credits/removes it, decline leaves it); the external business's £5-at-add charge is never affected")
    : "no billing effect";
  const referral = opts.isExchangeCode || opts.isCompletionCode
    ? "any referral commission earned on these steps is un-earned; a fee already marked received is never touched"
    : "no referral effect";
  if (opts.isExchangeCode) parts.push(`Financial: ${billing}; ${referral}.`);
  if (opts.isCompletionCode) parts.push("The file reopens from completed to active.");
  parts.push("Every prior confirmation stays in the append-only history; this records new 'reversed' decisions at higher sequences — nothing is erased.");
  return {
    consequence: parts.join(" "),
    disclosure: {
      milestone: opts.name,
      side: sideLabel,
      bilateralPartner: opts.partnerName,
      mode: opts.mode,
      downstreamAffected: opts.cascadeNames,
      progress: { currentPercent: opts.currentPercent, projectedPercent: projected },
      remindersAndChasesCancelled: true,
      queuedEmailsCancelled: true,
      exchangeGateMayRelock: true,
      billing,
      referral,
      fileReopens: opts.isCompletionCode,
      historyPreserved: "append-only decisions recorded; prior confirmations kept",
    },
  };
}

// ── Phase 4 Batch 4A — mark-NOT-REQUIRED consequence disclosure (applicability change, not a
// reversal). NR is server-allow-listed (PM9/PM24 + PM8 on cash — markNotRequiredWithCascade throws
// NOT_REQUIRED_NOT_ALLOWED otherwise); NR counts as SATISFIED for prerequisites, so it can unlock
// dependents and may OPEN the exchange gate — the opposite risk direction from a reversal. Shown on
// BOTH the MCP response payload and the approval display.
export type NotRequiredDisclosure = {
  milestone: string;
  side: "seller" | "buyer";
  cascadedNotRequired: string[];
  purchaseTypeChange: string | null;
  dependentsMayUnlock: boolean;
  exchangeGateMayOpen: boolean;
  remindersStoodDown: boolean;
  portal: string;
  historyPreserved: string;
};

export function notRequiredDisclosure(opts: {
  name: string;
  side: "vendor" | "purchaser";
  cascadedNames: string[];
  newPurchaseType: string | null;
  wasComplete: boolean;
}): { consequence: string; disclosure: NotRequiredDisclosure } {
  const sideLabel = opts.side === "vendor" ? "seller" : "buyer";
  const parts: string[] = [
    `Marks "${opts.name}" (${sideLabel} side) as not required${opts.wasComplete ? " — it is currently COMPLETE, so this also removes its completion" : ""}.`,
  ];
  if (opts.cascadedNames.length) {
    parts.push(`Its dependent steps are marked not required with it (${opts.cascadedNames.join("; ")}).`);
  }
  if (opts.newPurchaseType) parts.push(`The sale's purchase method changes to ${opts.newPurchaseType.replace(/_/g, " ")}.`);
  parts.push("Not-required counts as satisfied: steps waiting on it unlock, and the exchange-readiness gate may OPEN if this was the last outstanding blocker on its side.");
  parts.push("The step disappears from the progress bar and the client portal.");
  parts.push("After the change commits, the reminder engine re-evaluates the whole file: reminders and chases on the affected steps stand down (history kept), and reminders/chases for OTHER outstanding steps may be created or reactivated as part of that recalculation — the exact items are determined at execution and reported back, not guessed here.");
  parts.push("The prior position is preserved in the append-only history; this records a new 'not required' decision with who/when/why — nothing is erased, and it can be reversed later.");
  return {
    consequence: parts.join(" "),
    disclosure: {
      milestone: opts.name,
      side: sideLabel,
      cascadedNotRequired: opts.cascadedNames,
      purchaseTypeChange: opts.newPurchaseType,
      dependentsMayUnlock: true,
      exchangeGateMayOpen: true,
      remindersStoodDown: true,
      portal: "step no longer shown",
      historyPreserved: "append-only decision recorded; prior position kept; reversible",
    },
  };
}

export function reverseMilestoneDisclosure(opts: {
  name: string;
  side: "vendor" | "purchaser";
  reinstatedNotRequiredNames: string[];
  isExchangeCode: boolean;
  isCompletionCode: boolean;
  // True when the step is currently NOT REQUIRED (not complete): the same canonical reversal
  // REINSTATES it as a required step (clears the not-required marking), rather than un-completing.
  reinstateFromNotRequired?: boolean;
  // D-8: actual permission-aware billing consequence for THIS sale (describeExchangeReversalBilling).
  billingNote?: string | null;
}): { consequence: string; disclosure: ReverseMilestoneDisclosure } {
  const sideLabel = opts.side === "vendor" ? "seller" : "buyer";
  const parts: string[] = [
    opts.reinstateFromNotRequired
      ? `Makes "${opts.name}" (${sideLabel} side) REQUIRED AGAIN (it is currently marked not required): the not-required marking is cleared and the step returns to the checklist, the progress bar and the client portal as an outstanding step.`
      : `Reverses "${opts.name}" (${sideLabel} side) back to incomplete.`,
  ];
  if (opts.reinstatedNotRequiredNames.length) {
    parts.push(`Also reinstates ${opts.reinstatedNotRequiredNames.length} dependent step${opts.reinstatedNotRequiredNames.length === 1 ? "" : "s"} currently marked not-required (${opts.reinstatedNotRequiredNames.join("; ")}).`);
  }
  parts.push("Any active reminder or chase on the reversed step(s) is cancelled (history kept), and queued-but-unsent client/chain emails for them are cancelled.");
  parts.push("After the change commits, the reminder engine re-evaluates the whole file: reminders and chases on the affected steps stand down (history kept), and reminders/chases for OTHER outstanding steps may be created or reactivated as part of that recalculation — the exact items are determined at execution and reported back, not guessed here.");
  parts.push(`The exchange-readiness gate re-locks for the ${sideLabel} side if this step was a blocker.`);
  const billing = opts.isExchangeCode
    ? (opts.billingNote && opts.billingNote.trim()
        ? opts.billingNote
        : "corrects the sale position (un-stamps exchange) but does NOT automatically reverse billing: where an agency exchange fee was charged, a billing adjustment request is submitted to TSP for review (approve credits/removes it, decline leaves it); the external business's £5-at-add charge is never affected")
    : "no billing effect";
  const referral = opts.isExchangeCode || opts.isCompletionCode
    ? "any referral commission earned on this step is un-earned; a fee already marked received is never touched"
    : "no referral effect";
  if (opts.isExchangeCode) parts.push(`Financial: ${billing}; ${referral}.`);
  if (opts.isCompletionCode) parts.push("The file reopens from completed to active.");
  parts.push("The prior confirmation is preserved in the append-only history (who/when/basis); this records a new 'reversed' decision at a higher sequence — nothing is erased.");
  return {
    consequence: parts.join(" "),
    disclosure: {
      milestone: opts.name,
      side: sideLabel,
      reinstatedNotRequiredSteps: opts.reinstatedNotRequiredNames,
      remindersAndChasesCancelled: true,
      queuedEmailsCancelled: true,
      exchangeGateMayRelock: true,
      billing,
      referral,
      fileReopens: opts.isCompletionCode,
      historyPreserved: "append-only decision recorded; prior confirmation kept",
    },
  };
}

// ─── Phase 4 Batch 4B — exchange / completion consequence disclosure ───────────────────────────────
// Pure phrasing of the canonical confirm-exchange/completion consequences, surfaced on BOTH the raw
// MCP response payload AND the human approval display. The exact reconciliation list, billing outcome
// and chain membership are computed from canonical services by the caller and passed in; this helper
// only turns them into honest prose (distinguishing guaranteed effects from dynamic post-commit ones).
export type ExchangeCompletionDisclosure = {
  kind: "exchange" | "completion";
  primaryName: string;
  partnerName: string | null;
  reconcileNames: string[];      // outstanding steps that WILL be swept to complete
  alreadyDoneCount: number;      // steps already complete/not-required (NOT re-touched)
  billingNote: string;           // from describeExchangeBilling
  willBillAgency: boolean;
  amountPence: number;
  inChain: boolean;
  irreversibleNote: string;
};

export function exchangeCompletionDisclosure(opts: {
  kind: "exchange" | "completion";
  primaryName: string;
  partnerName: string | null;
  reconcileNames: string[];
  alreadyDoneCount: number;
  eventDateKnown: boolean;
  billingNote: string;
  willBillAgency: boolean;
  amountPence: number;
  inChain: boolean;
}): { consequence: string; disclosure: ExchangeCompletionDisclosure } {
  const parts: string[] = [];
  const verb = opts.kind === "exchange" ? "Records exchange of contracts" : "Records completion";
  parts.push(`${verb} by confirming "${opts.primaryName}"${opts.partnerName ? ` and its matching step "${opts.partnerName}" on the other side (both sides move together)` : ""}.`);

  if (opts.reconcileNames.length) {
    parts.push(`${opts.reconcileNames.length} outstanding step${opts.reconcileNames.length === 1 ? "" : "s"} will be reconciled (marked complete) so the file is consistent at ${opts.kind}: ${opts.reconcileNames.join("; ")}. These are recorded as reconciled-at-exchange, distinct from steps independently confirmed earlier.`);
  } else {
    parts.push("No outstanding steps need reconciling — everything earlier is already complete or not required.");
  }
  if (opts.alreadyDoneCount) parts.push(`${opts.alreadyDoneCount} earlier step${opts.alreadyDoneCount === 1 ? " is" : "s are"} already complete or not required and ${opts.alreadyDoneCount === 1 ? "is" : "are"} left untouched.`);

  if (opts.kind === "exchange") {
    parts.push("The exchange-readiness gate is satisfied and the exchange date is set" + (opts.eventDateKnown ? "." : " (none supplied, so it is left unset)."));
  } else {
    parts.push("Once both sides' completion is recorded the file moves to completed and drops out of the active list.");
  }

  // Billing — the exact canonical outcome for THIS file.
  parts.push(opts.billingNote);

  // Chain + comms + reversibility — honest about what is dynamic post-commit.
  if (opts.inChain) parts.push("This sale is part of a chain, so the neighbouring transactions are notified of the change after it commits.");
  parts.push("After it commits, reminders and chases on the reconciled steps stand down, any client or solicitor notifications the file's settings trigger are raised, and the whole file is re-evaluated. Which parties are notified depends on the file's configuration; whether those notifications are sent depends on the platform's delivery mode (outside production they are intercepted and not sent), and being sent is not a confirmation of delivery.");
  const irreversibleNote = opts.kind === "exchange"
    ? "Exchange is a legal event: reverse it only with undo_milestone, which corrects the sale position but does NOT auto-reverse billing — a billing adjustment request goes to TSP for review (the external £5-at-add is never affected). Completion must be reversed before exchange. Treat this as final."
    : "Completion is the end state: reverse it only with undo_milestone. Treat this as final.";
  parts.push(irreversibleNote);

  return {
    consequence: parts.join(" "),
    disclosure: {
      kind: opts.kind,
      primaryName: opts.primaryName,
      partnerName: opts.partnerName,
      reconcileNames: opts.reconcileNames,
      alreadyDoneCount: opts.alreadyDoneCount,
      billingNote: opts.billingNote,
      willBillAgency: opts.willBillAgency,
      amountPence: opts.amountPence,
      inChain: opts.inChain,
      irreversibleNote,
    },
  };
}
