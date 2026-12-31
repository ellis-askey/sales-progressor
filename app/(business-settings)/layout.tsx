// app/(business-settings)/layout.tsx
//
// Layout for an external progression-business owner's settings area. Separate
// route group (own layout branch) so it does NOT inherit the agency account
// layout (app/(account)/layout.tsx) or the main agent shell — the agency's
// settings code is never touched, honouring "nothing changes for agencies".
//
// Reuses AccountShell in its "business" variant (business nav + "Owner" caption).
// Owner-gated here once for the whole area: flag + resolveBusinessOwner, the same
// gate the Clients and Team pages use. Pages below also resolve the owner for
// their businessId (defence in depth).
//
// File-tree: pages live at app/(business-settings)/agent/settings/<tab>/page.tsx.
// URLs: /agent/settings/<tab>.

import { ExperimentalAppearanceSwitch } from "@/components/agent/ExperimentalAppearanceSwitch";
import { FloatingDock } from "@/components/agent/FloatingDock";
import { BusinessFeedback } from "@/components/progression/ClientFeedback";
import {getExperimentalAppearanceState} from "@/lib/agent/experimental-appearance";
import "@/components/futureglass/futureglass.css";
import "@/components/progression/client-settings.css";
import { notFound } from "next/navigation";
import { resolveAgentSession } from "@/lib/agent-session";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import { resolveBusinessMember } from "@/lib/services/progression-clients";
import { prisma } from "@/lib/prisma";
import { AccountShell } from "@/components/account/chrome/AccountShell";
import { settingsAccess, settingsEnabled } from "@/lib/services/appointments/settings";
import { brandThemeCss } from "@/lib/agent/brand-theme";
import { IconModeProvider } from "@/components/icons/shim-core";
import { ICON_MIGRATION_ENABLED } from "@/components/icons/flag";
import "@/app/agent/styles/themes.css";
import "@/app/agent/styles/agent-system.css";
import "@/app/agent/styles/shell-futureglass.css";

export default async function BusinessSettingsLayout({ children }: { children: React.ReactNode }) {
  if (!progressionBusinessesEnabled()) notFound();

  const { role, brandColor, session } = await resolveAgentSession();
  // Admit team members too (not just the owner). Owner-only pages (Business,
  // Emails, Team, Billing) still 404 for a member via their own resolveBusinessOwner
  // guard, and the nav hides those tabs (isOwner below).
  const member = await resolveBusinessMember(session);
  if (!member) notFound();

  const userRecord = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { image: true, name: true },
  });
  const appearance = await getExperimentalAppearanceState(session);
  const glass = appearance.enabled;
  const displayName = userRecord?.name ?? session.user.name ?? "You";

  return (
    <>
      {/* Brand colour → --agent-* palette, so the business settings match the app
          and recolour live when the owner changes it (see BrandColorPicker). */}
      <style dangerouslySetInnerHTML={{ __html: brandThemeCss(brandColor) }} />
      <IconModeProvider mode={ICON_MIGRATION_ENABLED ? "solar" : "current"}>
        <AccountShell
          appointmentAccess={settingsEnabled() ? settingsAccess(session) : null}
          role={role}
          agencyHasDirector={true}
          displayName={displayName}
          image={userRecord?.image ?? null}
          theme="custom"
          variant="business"
          businessGlass={glass}
          roleLabel={member.isOwner ? "Business owner" : "Team member"}
          isOwner={member.isOwner}
        >
          {appearance.authorized && <FloatingDock storageKey="clientsDevCtl.pos.v1" title="Dev" label="Clients developer controls">
            <div className="fdock-row"><span className="fdock-l">Appearance</span><ExperimentalAppearanceSwitch enabled={appearance.enabled}/></div>
          </FloatingDock>}
          {glass?<BusinessFeedback owner={member.isOwner}>{children}</BusinessFeedback>:children}
        </AccountShell>
      </IconModeProvider>
    </>
  );
}
