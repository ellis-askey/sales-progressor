import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { hasSuperAdminPowers } from "@/lib/agent-session";
import { commandDb } from "@/lib/command/prisma";
import { formatGBPLong } from "@/lib/command/revenue";
import { ParamTabs, Section, TableShell, Tr, Td, CardEmpty } from "@/components/command/ui/primitives";
import { BillingAdjustmentDecision } from "@/components/command/money/BillingAdjustmentDecision";
import type { BillingAdjustmentStatus } from "@prisma/client";

// Money workspace → Billing adjustments tab (D-8). The TSP review queue for exchange-fee reversal
// requests: a superadmin approves (clear an uninvoiced charge / credit an issued invoice using its
// ACTUAL frozen line amounts), declines (charge stands), or requests more info. Mirrors the Quote
// inbox (QuotesTab) pattern + the Command shell primitives; the decision itself + its audit commit
// atomically in the canonical executor (lib/services/billing-adjustment). Read via commandDb.

const STATUS_TABS: { key: BillingAdjustmentStatus | "all"; label: string }[] = [
  { key: "pending", label: "Pending" },
  { key: "info_requested", label: "Info requested" },
  { key: "approved", label: "Approved" },
  { key: "declined", label: "Declined" },
  { key: "withdrawn", label: "Withdrawn" },
  { key: "all", label: "All" },
];
const ALL: BillingAdjustmentStatus[] = ["pending", "info_requested", "approved", "declined", "withdrawn"];
const isStatus = (s: string): s is BillingAdjustmentStatus => (ALL as string[]).includes(s);

function StatusBadge({ status }: { status: BillingAdjustmentStatus }) {
  const map: Record<BillingAdjustmentStatus, string> = {
    pending: "bg-amber-500/15 text-amber-300 ring-amber-500/30",
    info_requested: "bg-sky-500/15 text-sky-300 ring-sky-500/30",
    approved: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30",
    declined: "bg-neutral-500/15 text-neutral-300 ring-neutral-500/30",
    withdrawn: "bg-neutral-700/30 text-neutral-400 ring-neutral-600/30",
  };
  const label: Record<BillingAdjustmentStatus, string> = {
    pending: "Pending", info_requested: "Info requested", approved: "Approved", declined: "Declined", withdrawn: "Withdrawn",
  };
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs ring-1 ${map[status]}`}>{label[status]}</span>;
}

export async function BillingAdjustmentsTab({ status }: { status?: string }) {
  const session = await getServerSession(authOptions);
  if (!session?.user || !hasSuperAdminPowers(session)) redirect("/dashboard");

  const active = status && (isStatus(status) || status === "all") ? status : "pending";
  const where = active !== "all" && isStatus(active) ? { status: active } : {};

  const [rows, counts] = await Promise.all([
    commandDb.billingAdjustmentRequest.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 200,
      include: {
        agency: { select: { name: true, vatRegisteredAt: true, vatRateBps: true } },
        transaction: {
          select: {
            propertyAddress: true, exchangedAt: true, billedAtExchange: true, priceAtExchange: true,
            invoiceLines: { where: { kind: { in: ["in_house_fee", "outsourced_fee"] } }, select: { invoiceId: true, totalPence: true, vatPence: true, description: true } },
          },
        },
      },
    }),
    commandDb.billingAdjustmentRequest.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);

  // Resolve requester NAMES (requestedByUserId is a plain String, not a relation) and the ACTUAL
  // credited AMOUNTS (resultCreditNoteId → CreditNote.amountPence) for display. Both are small id-keyed
  // lookups; the maps fall back to a short id / "—" so a missing row never shows a raw DB id alone.
  const requesterIds = [...new Set(rows.map((r) => r.requestedByUserId).filter(Boolean))];
  const creditIds = [...new Set(rows.map((r) => r.resultCreditNoteId).filter((x): x is string => !!x))];
  const [requesters, credits] = await Promise.all([
    requesterIds.length ? commandDb.user.findMany({ where: { id: { in: requesterIds } }, select: { id: true, name: true, email: true } }) : Promise.resolve([]),
    creditIds.length ? commandDb.creditNote.findMany({ where: { id: { in: creditIds } }, select: { id: true, amountPence: true } }) : Promise.resolve([]),
  ]);
  const requesterName = new Map(requesters.map((u) => [u.id, u.name || u.email || null] as const));
  const creditAmount = new Map(credits.map((c) => [c.id, c.amountPence] as const));

  const countFor = (k: BillingAdjustmentStatus | "all") => k === "all" ? counts.reduce((n, c) => n + c._count._all, 0) : (counts.find((c) => c.status === k)?._count._all ?? 0);
  const hrefFor = (k: string) => `/command/money?tab=adjustments&status=${k}`;
  const pence = (n: number | null | undefined) => (n == null ? "—" : formatGBPLong(n)); // 2dp incl VAT
  const fmtRequester = (id: string) => requesterName.get(id) ?? `user ${id.slice(0, 8)}`;

  return (
    <Section title="Billing adjustments" subtitle="Exchange-fee reversal requests awaiting TSP review. Approving clears an uninvoiced charge or credits an issued invoice using its actual line amount; declining leaves the charge.">
      <ParamTabs options={STATUS_TABS.map((t) => ({ key: t.key, label: `${t.label}${countFor(t.key) ? ` (${countFor(t.key)})` : ""}` }))} active={active} hrefFor={hrefFor} />
      {rows.length === 0 ? (
        <CardEmpty>No {active === "all" ? "" : active.replace("_", " ")} billing adjustment requests.</CardEmpty>
      ) : (
        <TableShell head={["Property / agency", "Original charge", "Invoice", "Requested by / reason", "Exchange history", "Status", "Decision"]}>
          {rows.map((r) => {
            const line = r.transaction?.invoiceLines?.[0];
            const vatReg = !!r.agency?.vatRegisteredAt;
            return (
              <Tr key={r.id}>
                <Td first>
                  <div className="text-neutral-100">{r.transaction?.propertyAddress?.split(",")[0] ?? "(sale)"}</div>
                  <div className="text-xs text-neutral-500">{r.agency?.name ?? r.agencyId}</div>
                </Td>
                <Td>
                  <div className="tabular-nums text-neutral-200">{pence(r.snapshotFeeAmountPence)}</div>
                  <div className="text-xs text-neutral-500">{line ? `invoiced ${pence(line.totalPence)} incl ${pence(line.vatPence)} VAT` : vatReg ? "gross, incl VAT (VAT-registered)" : "no VAT (not registered)"}</div>
                </Td>
                <Td muted>{r.snapshotInvoiceStatus ? `${r.snapshotInvoiceStatus}${line?.invoiceId ? "" : ""}` : "none at request"}</Td>
                <Td>
                  <div className="text-xs text-neutral-400">by {fmtRequester(r.requestedByUserId)}</div>
                  <div className="text-neutral-200">{r.reason}</div>
                  {r.decisionReason && <div className="text-xs text-neutral-500 mt-1">decision: {r.decisionReason}</div>}
                </Td>
                <Td muted>
                  <div className="text-xs">charged {r.chargedAt.toISOString().slice(0, 10)}</div>
                  <div className="text-xs">{r.transaction?.exchangedAt ? `exchanged ${r.transaction.exchangedAt.toISOString().slice(0, 10)}` : "reversed (not exchanged)"}</div>
                  {r.resultCreditNoteId && <div className="text-xs text-emerald-400">credit {pence(creditAmount.get(r.resultCreditNoteId))} · ref {r.resultCreditNoteId.slice(0, 8)}</div>}
                </Td>
                <Td><StatusBadge status={r.status} /></Td>
                <Td>
                  {(r.status === "pending" || r.status === "info_requested") ? (
                    <BillingAdjustmentDecision id={r.id} canRequestInfo={r.status === "pending"} feeLabel={pence(line?.totalPence ?? r.snapshotFeeAmountPence)} invoiced={!!line} />
                  ) : (
                    <span className="text-xs text-neutral-500">{r.statusChangedAt ? r.statusChangedAt.toISOString().slice(0, 10) : "—"}</span>
                  )}
                </Td>
              </Tr>
            );
          })}
        </TableShell>
      )}
    </Section>
  );
}
