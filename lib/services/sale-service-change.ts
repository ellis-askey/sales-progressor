// Persist an authorised change and its history together. Callers check access,
// readiness, the selected destination and billing before opening this write.
import type { Prisma, ServiceType } from "@prisma/client";
import type { buildChaseRuleSnapshot } from "./transactions";

export async function saveServiceChange(db: Prisma.TransactionClient, args: {
  transactionId: string; previous: ServiceType; target: ServiceType; handoverBusinessId: string | null;
  newChaseRuleSnapshot: Awaited<ReturnType<typeof buildChaseRuleSnapshot>>; actorId: string; actorRole: string;
}) {
  const {transactionId, previous, target, handoverBusinessId, newChaseRuleSnapshot} = args;
  const SERVICE_LABEL = { self_managed: "Self-managed", outsourced: "Outsourced" } as const;
  const prevLabel = SERVICE_LABEL[previous];
  const nextLabel = SERVICE_LABEL[target];
  const nextProgressedBy = target === "outsourced" ? "progressor" : "agent";

  await db.propertyTransaction.update({
    where: { id: transactionId },
    data: {
      serviceType: target,
      progressedBy: nextProgressedBy,
      chaseRuleSnapshot: newChaseRuleSnapshot,
      // Outsourced → self_managed: drop any SP assignment, since no SP is
      // managing the file anymore. Outsourced files keep their existing
      // assignment (or null, which routes them to "Needs SP assigning").
      // Switching TO outsourced (re)starts the SP waiting clock from now.
      ...(target === "self_managed"
        // Taking a file back: drop the SP assignment AND clear the external
        // progression-business tag + outsourced stamp, so the company that was
        // progressing it loses access (business access keys on
        // progressionBusinessId). businessPerSaleChargedAt is left as-is — the
        // company still earned its per-sale charge for the work it did.
        ? { assignedUserId: null, assignedAt: null, progressionBusinessId: null, outsourcedAt: null }
        // Routing to a progression business = a billable sale for them: tag it and
        // stamp the £5 (businessPerSaleChargedAt), same as a newly-created sale. The
        // daily cron collects it onto their next invoice. Reset businessPerSaleInvoicedAt
        // so that if this sale was previously invoiced by a DIFFERENT company (handed
        // back then re-handed over), the new company's cron re-picks and charges it.
        : { outsourcedAt: new Date(), ...(handoverBusinessId ? { progressionBusinessId: handoverBusinessId, businessPerSaleChargedAt: new Date(), businessPerSaleInvoicedAt: null } : {}) }),
    },
  });

  // Audit trail: internal-note row on the activity timeline. isAutomated:false
  // because this was a deliberate admin action, not a system event.
  await db.outboundMessage.create({
    data: {
      transactionId,
      type: "internal_note",
      content: `Progression service changed from ${prevLabel} to ${nextLabel}.`,
      createdById: args.actorId,
      createdByRole: args.actorRole,
      isAutomated: false,
      isAuditNote: true,
    },
  });
}
