"use client";

// FgAccount — the bespoke Future Glass account area for the rail foot. A
// purpose-built card (avatar + name + role/firm + caret) when the rail is
// expanded, or a single avatar button when collapsed. It opens the account menu
// via the canonical AnchoredPanel + PopoverMenuItem primitives, reusing the EXACT
// destinations and sign-out handler of the production UserDropdown — new
// presentation, same functionality/permissions.

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import type { UserRole } from "@prisma/client";

type FgAccountSession = { user: { firmName?: string | null } };
import { GearSix, CreditCard, SignOut } from "@phosphor-icons/react";
import { UserAvatar } from "@/components/ui/Avatar";
import { AnchoredPanel, PopoverMenuItem, PopoverDivider } from "@/components/ui/Popover";

const ROLE_LABEL: Record<string, string> = {
  director: "Director", negotiator: "Negotiator", admin: "Admin",
  sales_progressor: "Sales progressor", superadmin: "Superadmin", viewer: "Viewer",
};

export function FgAccount({
  session, role, userName, userImage, isBusinessOwner = false, isBusinessMember = false, expanded,
}: {
  session: FgAccountSession; role: UserRole; userName: string; userImage: string | null;
  isBusinessOwner?: boolean; isBusinessMember?: boolean; expanded: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement>(null);

  const accountHref = isBusinessMember ? "/agent/settings/profile" : "/agent/account/profile";
  const showBilling = role === "director" || isBusinessOwner;
  const billingHref = isBusinessOwner ? "/agent/settings/billing" : "/agent/account/billing";
  const firm = session.user.firmName;
  const go = (href: string) => { setOpen(false); router.push(href); };

  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        className={`fgsh-account${expanded ? "" : " fgsh-account-collapsed"}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        title={expanded ? undefined : userName}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="fgsh-account-avatar"><UserAvatar user={{ name: userName, image: userImage }} size={expanded ? 30 : 30} /></span>
        {expanded && (
          <span className="fgsh-account-text">
            <span className="fgsh-account-name">{userName}</span>
            <span className="fgsh-account-sub">{firm || ROLE_LABEL[role] || "Account"}</span>
          </span>
        )}
        {expanded && <span className="fgsh-account-caret" aria-hidden><GearSix size={15} /></span>}
      </button>

      <AnchoredPanel anchorRef={anchorRef} open={open} onClose={() => setOpen(false)} placement="top-start" width={232} role="menu">
        <div className="fgsh-account-menu-head">
          <span className="fgsh-account-menu-avatar"><UserAvatar user={{ name: userName, image: userImage }} size={36} /></span>
          <span className="fgsh-account-menu-identity">
            <span className="fgsh-account-menu-name">{userName}</span>
            <span className="fgsh-account-menu-role">{firm || ROLE_LABEL[role] || "Account"}</span>
          </span>
        </div>
        <PopoverDivider />
        <PopoverMenuItem icon={<GearSix />} onClick={() => go(accountHref)}>{isBusinessMember ? "Settings" : "Account"}</PopoverMenuItem>
        {showBilling && <PopoverMenuItem icon={<CreditCard />} onClick={() => go(billingHref)}>Billing</PopoverMenuItem>}
        <PopoverDivider />
        <PopoverMenuItem icon={<SignOut />} onClick={() => { setOpen(false); signOut({ callbackUrl: "/login" }); }}>Sign out</PopoverMenuItem>
      </AnchoredPanel>
    </>
  );
}
