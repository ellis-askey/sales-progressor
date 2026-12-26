"use client";

// FgAccount — the bespoke Future Glass account area for the rail foot. A
// purpose-built card (avatar + name + role/firm + caret) when the rail is
// expanded, or a single avatar button when collapsed. It opens the account menu
// via the canonical Popover + PopoverMenuItem primitives, reusing the EXACT
// destinations and sign-out handler of the production UserDropdown — new
// presentation, same functionality/permissions.

import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import type { UserRole } from "@prisma/client";

type FgAccountSession = { user: { firmName?: string | null } };
import { Cookie, GearSix, CreditCard, SignOut } from "@phosphor-icons/react";
import { useCookieDestination } from "@/components/analytics/CookieSettings";
import { ContactAvatar } from "@/components/ui/Avatar";
import { Popover, PopoverMenuItem, PopoverDivider } from "@/components/ui/Popover";

const ROLE_LABEL: Record<string, string> = {
  director: "Director", negotiator: "Negotiator", admin: "Admin",
  sales_progressor: "Sales progressor", superadmin: "Superadmin", viewer: "Viewer",
};

export function FgAccount({
  session, role, userName, userImage, isBusinessOwner = false, isBusinessMember = false, expanded, onDismissRail,
}: {
  session: FgAccountSession; role: UserRole; userName: string; userImage: string | null;
  isBusinessOwner?: boolean; isBusinessMember?: boolean; expanded: boolean; onDismissRail?: () => void;
}) {
  const router = useRouter();
  const openCookies = useCookieDestination();
  const avatar = (size: number) => (
    <ContactAvatar contact={{ name: userName, roleType: "agent" }} image={userImage}
      identityRole={isBusinessMember || role === "sales_progressor" ? "progressor" : "agent"}
      shimmer art={false} size={size} />
  );

  const accountHref = isBusinessMember ? "/agent/settings/profile" : "/agent/account/profile";
  const showBilling = role === "director" || isBusinessOwner;
  const billingHref = isBusinessOwner ? "/agent/settings/billing" : "/agent/account/billing";
  const firm = session.user.firmName;

  return (
    <>
      <Popover preset="menu" placement="top-start" width={232} zIndex={2020} focusFirstOnKeyboardOpen restoreTriggerFocus menuArrowNavigation
        trigger={open => (
          <button
            type="button"
            className={`fgsh-cup fgsh-account${expanded ? "" : " fgsh-account-collapsed"}`}
            aria-haspopup="menu"
            aria-expanded={open}
            aria-label="Account menu"
            title={expanded ? undefined : userName}
          >
            <span className="fgsh-account-avatar">{avatar(30)}</span>
            {expanded && (
              <span className="fgsh-account-text">
                <span className="fgsh-account-name">{userName}</span>
                <span className="fgsh-account-sub">{firm || ROLE_LABEL[role] || "Account"}</span>
              </span>
            )}
            {expanded && <span className="fgsh-account-caret" aria-hidden><GearSix size={15} /></span>}
          </button>
        )}>
        {close => <>
          <div className="fgsh-account-menu-head">
            <span className="fgsh-account-menu-avatar">{avatar(36)}</span>
            <span className="fgsh-account-menu-identity">
              <span className="fgsh-account-menu-name">{userName}</span>
              <span className="fgsh-account-menu-role">{firm || ROLE_LABEL[role] || "Account"}</span>
            </span>
          </div>
          <PopoverDivider />
          <PopoverMenuItem icon={<GearSix />} onClick={() => { close(); router.push(accountHref); }}>{isBusinessMember ? "Settings" : "Account"}</PopoverMenuItem>
          {showBilling && <PopoverMenuItem icon={<CreditCard />} onClick={() => { close(); router.push(billingHref); }}>Billing</PopoverMenuItem>}
          {openCookies && <PopoverMenuItem icon={<Cookie />} onClick={() => { close(); onDismissRail?.(); openCookies(); }}>Cookie settings</PopoverMenuItem>}
          <PopoverDivider />
          <PopoverMenuItem icon={<SignOut />} tone="danger" onClick={() => { close(); signOut({ callbackUrl: "/login" }); }}>Sign out</PopoverMenuItem>
        </>}
      </Popover>
    </>
  );
}
