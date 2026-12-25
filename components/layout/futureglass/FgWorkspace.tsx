"use client";

// FgWorkspace — the workspace identity at the top of the expanded rail: the
// product name "Sales Progressor" with the authenticated agency / progression
// company name beneath. The brand mark links to the Hub. For users who can manage the workspace (agency director / business owner)
// it is a dropdown trigger (discreet caret) opening the canonical Popover
// menu with real destinations — Workspace settings + Invite a teammate; everyone
// else sees the identity as static text (no management access). Distinct from the
// personal account menu (which manages the individual user).

import Link from "next/link";
import { BrandMark } from "@/components/brand/BrandMark";
import { useRouter } from "next/navigation";
import type { UserRole } from "@prisma/client";
import { CaretDown, GearSix, UserPlus } from "@phosphor-icons/react";
import { Popover, PopoverMenuItem } from "@/components/ui/Popover";

export function FgWorkspace({
  firmName, role, isBusinessOwner = false, isBusinessMember = false,
}: {
  firmName?: string | null; role: UserRole; isBusinessOwner?: boolean; isBusinessMember?: boolean;
}) {
  const router = useRouter();

  // Only an agency director or a business owner may manage the organisation.
  const canManage = role === "director" || isBusinessOwner;
  const settingsHref = isBusinessMember ? "/agent/settings/business" : "/agent/account/team";
  const inviteHref = isBusinessOwner ? "/agent/team" : "/agent/account/team";

  const identity = (
    <span className="fgsh-ws-text">
      <span className="fgsh-ws-name">Sales Progressor</span>
      {firmName && <span className="fgsh-ws-firm">{firmName}</span>}
    </span>
  );

  return (
    <div className="fgsh-ws-group">
      <Link href="/agent/hub" className="fgsh-ws-logo" aria-label="Sales Progressor home"><BrandMark size={24} /></Link>
      {canManage ? <Popover preset="menu" placement="bottom-start" width={222} zIndex={2020} focusFirstOnKeyboardOpen restoreTriggerFocus menuArrowNavigation
        trigger={open => (
          <button type="button" className="fgsh-ws fgsh-cup" aria-haspopup="menu" aria-expanded={open} aria-label="Workspace menu">
            {identity}
            <CaretDown size={13} className="fgsh-ws-caret" aria-hidden />
          </button>
        )}>
        {close => <>
          <PopoverMenuItem icon={<GearSix />} onClick={() => { close(); router.push(settingsHref); }}>Workspace settings</PopoverMenuItem>
          <PopoverMenuItem icon={<UserPlus />} onClick={() => { close(); router.push(inviteHref); }}>Invite a teammate</PopoverMenuItem>
        </>}
      </Popover> : <div className="fgsh-ws fgsh-ws-static">{identity}</div>}
    </div>
  );
}
