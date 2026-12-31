"use client";

import { useState } from "react";
import { BusinessInvoicesLedger } from "@/components/progression/BusinessInvoicesLedger";
import { BusinessFeedback } from "@/components/progression/ClientFeedback";
import type { LedgerInvoice, LedgerStatus } from "@/lib/progression/client-invoice-list";

function example(status: LedgerStatus, index: number): LedgerInvoice {
  return {
    id: "sample-" + index, number: "INV-00" + index, agencyId: "agency-" + index,
    agencyName: ["North office", "East office", "West office", "South office"][index - 1],
    status, periodLabel: "December 2026", totalPence: 10000 * index,
    issuedAt: "2027-01-01T10:00:00Z", recipientEmail: null,
    dueAt: status === "overdue" ? "2027-01-02T10:00:00Z" : "2027-01-31T10:00:00Z",
    paidAt: status === "paid" ? "2027-01-03T10:00:00Z" : null,
  };
}

export function BusinessInvoicesSpecimen({ state }: { state: string }) {
  const [notice, setNotice] = useState("");
  const [invoices, setInvoices] = useState<LedgerInvoice[]>(() => {
    const rows = (["void", "sent", "paid", "overdue"] as const).map((status, i) => example(status, i + 1));
    return state === "Empty" ? [] : state === "Void only" ? rows.slice(0, 1) : rows;
  });
  const open = invoices.filter(i => i.status === "sent" || i.status === "overdue");
  const late = open.filter(i => i.status === "overdue");
  const total = (rows: LedgerInvoice[]) => rows.reduce((sum, i) => sum + i.totalPence, 0);
  return <BusinessFeedback owner={false}>
    <BusinessInvoicesLedger invoices={invoices} stats={{
      outstandingCount: open.length, outstandingPence: total(open),
      overdueCount: late.length, overduePence: total(late),
      paidThisMonthPence: total(invoices.filter(i => i.status === "paid")),
    }} preview={{
      download: id => setNotice("Example PDF for " + invoices.find(i => i.id === id)?.number),
      setPaid: async (id, paid) => {
        const row = invoices.find(i => i.id === id);
        if (!row || row.status === "void" || state === "Change refused") {
          return { ok: false, error: "This invoice can’t be changed. Refresh Invoices and check its status." };
        }
        setInvoices(current => current.map(i => i.id !== id ? i : {
          ...i, status: paid ? "paid" : i.dueAt === "2027-01-02T10:00:00Z" ? "overdue" : "sent",
          paidAt: paid ? "2027-01-03T10:00:00Z" : null,
        }));
        return { ok: true };
      },
    }}/>
    {notice && <p role="status">{notice}</p>}
  </BusinessFeedback>;
}
