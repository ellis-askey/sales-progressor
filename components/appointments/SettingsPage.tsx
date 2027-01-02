import { notFound } from "next/navigation";
import { requireSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { AccountPageHeader } from "@/components/account/chrome/AccountPageHeader";
import { AppointmentError } from "@/lib/services/appointments/access";
import {
  readSettings,
  settingsEnabled,
  settingsAccess,
  type Section,
} from "@/lib/services/appointments/settings";
import { AppointmentSettings } from "./AppointmentSettings";

export async function SettingsPage({ section, business }: { section: Section; business: boolean }) {
  if (!settingsEnabled()) notFound();
  const session = await requireSession();
  const access = settingsAccess(session);
  if (!access || access.business !== business) notFound();
  const data = await readSettings(prisma, session, section).catch((e) => {
    if (e instanceof AppointmentError && e.code === "denied") notFound();
    throw e;
  });
  return (
    <>
      <AccountPageHeader title={section === "appointments" ? "Appointments" : "Availability"} />
      <AppointmentSettings
        data={data}
        availabilityPath={
          access.personal ? (business ? "/agent/settings/availability" : "/agent/account/availability") : null
        }
        name={session.user.name || "Your host"}
      />
    </>
  );
}
