"use client";

// FgWorkspace — the workspace identity at the top of the expanded rail: the
// product name "Sales Progressor" with the authenticated agency / progression
// company name beneath. The brand mark links to the Hub. For users who can manage the workspace (agency director / business owner)
// it is a dropdown trigger (discreet caret) opening the canonical AnchoredPanel
// menu with real destinations — Workspace settings + Invite a teammate; everyone
// else sees the identity as static text (no management access). Distinct from the
// personal account menu (which manages the individual user).

import { useRef, useState } from "react";
import Link from "next/link";
import { BrandMark } from "@/components/brand/BrandMark";
import { useRouter } from "next/navigation";
import type { UserRole } from "@prisma/client";
import { CaretDown, GearSix, UserPlus } from "@phosphor-icons/react";
import { AnchoredPanel, PopoverMenuItem } from "@/components/ui/Popover";

export function FgWorkspace({
  firmName, role, isBusinessOwner = false, isBusinessMember = false,
}: {
  firmName?: string | null; role: UserRole; isBusinessOwner?: boolean; isBusinessMember?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);

  // Only an agency director or a business owner may manage the organisation.
  const canManage = role === "director" || isBusinessOwner;
  const settingsHref = isBusinessMember ? "/agent/settings/business" : "/agent/account/team";
  const inviteHref = isBusinessOwner ? "/agent/team" : "/agent/account/team";
  const go = (href: string) => { setOpen(false); router.push(href); };

  const identity = (
    <span className="fgsh-ws-text">
      <span className="fgsh-ws-name">Sales Progressor</span>
      {firmName && <span className="fgsh-ws-firm">{firmName}</span>}
    </span>
  );

  return (
    <div className="fgsh-ws-group">
      <Link href="/agent/hub" className="fgsh-ws-logo" aria-label="Sales Progressor home"><BrandMark size={24} /></Link>
      {canManage ? <button ref={ref} type="button" className="fgsh-ws" aria-haspopup="menu" aria-expanded={open} aria-label="Workspace menu" onClick={() => setOpen((o) => !o)}>
        {identity}
        <CaretDown size={13} className="fgsh-ws-caret" aria-hidden />
      </button> : <div className="fgsh-ws fgsh-ws-static">{identity}</div>}
      {canManage && <AnchoredPanel anchorRef={ref} open={open} onClose={() => setOpen(false)} placement="bottom-start" width={222} role="menu">
        <PopoverMenuItem icon={<GearSix />} onClick={() => go(settingsHref)}>Workspace settings</PopoverMenuItem>
        <PopoverMenuItem icon={<UserPlus />} onClick={() => go(inviteHref)}>Invite a teammate</PopoverMenuItem>
      </AnchoredPanel>}
    </div>
  );
}
