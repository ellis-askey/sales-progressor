"use client";

import Link from "next/link";
import { useState } from "react";
import { SectionDisclosure } from "@/components/ui/SectionDisclosure";
import { House } from "@phosphor-icons/react";
import { NeutralEmpty } from "@/app/dev/components/align/hub/states";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { StatusDot } from "@/components/ui/StatusDot";
import { EmailPropertyHeading, ScheduledEmailRow } from "./OutboxView";
import type { Cockpit } from "@/lib/services/automated-emails-cockpit";
import type { EmailRow } from "@/lib/services/automated-emails-list";

export function FutureGlassSales({ cockpit, estimates, paused, selected, onOpen }: {
  cockpit: Cockpit; estimates: EmailRow[]; paused?: boolean; selected: EmailRow | null; onOpen: (row: EmailRow) => void;
}) {
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const properties = new Map<string, { id: string; address: string; photo: string | null; emails: EmailRow[] }>();
  for (const row of cockpit.chasing) {
    if (!properties.has(row.txId)) properties.set(row.txId, { id: row.txId, address: row.address, photo: row.photoUrl, emails: [] });
  }
  for (const row of estimates) {
    const file = properties.get(row.transactionId);
    if (file) file.emails.push(row);
  }
  return <div className="fgae-main">
    <section className="fg-surface fgae-panel">
      <header className="fgae-section-head"><h2>Estimated follow-ups by property</h2><span><AnimatedNumber value={properties.size} /></span></header>
      {paused && <p>Estimated client follow-ups depend on chasing resuming.</p>}
      {properties.size === 0 && <NeutralEmpty heading="No property follow-ups to show" text="" icon={<House size={18} />} />}
      {[...properties.values()].map(file => <div className="fgae-file" key={file.id}>
        <EmailPropertyHeading id={file.id} address={file.address} photo={file.photo} />
        {file.emails.map(row => <ScheduledEmailRow key={row.id} row={row} onOpen={onOpen}
          selected={selected ? selected.id === row.id : undefined} conditional={paused && row.emailType === "CLIENT_CHASE"} />)}
      </div>)}
    </section>
    {cockpit.needsYou.length > 0 && <section className="fg-surface fgae-panel">
      <header className="fgae-section-head"><h2>Properties needing intervention</h2><span>{cockpit.needsYou.length}</span></header>
      {cockpit.needsYou.map(row => <div className="fgae-file" key={row.txId}>
        <EmailPropertyHeading id={row.txId} address={row.address} photo={row.photoUrl} />
        <div className="fgae-sale-issue"><StatusDot tone="warning" label={row.pillLabel} /><p>{row.headline}</p>
          <Link className="hw-quiet" data-t="coral" href={`/agent/transactions/${row.txId}`}>{row.actionLabel}</Link></div>
      </div>)}
    </section>}
    {[{ label: "Covered properties", rows: cockpit.allSet }, { label: "Paused properties", rows: cockpit.paused }].map(group => group.rows.length > 0 && (
      <SectionDisclosure key={group.label} label={group.label} count={group.rows.length} contained
        open={!!openGroups[group.label]} onToggle={() => setOpenGroups(current => ({ ...current, [group.label]: !current[group.label] }))}>
        {group.rows.map(row => <EmailPropertyHeading key={row.txId} id={row.txId} address={row.address} photo={row.photoUrl} />)}
      </SectionDisclosure>
    ))}
  </div>;
}
