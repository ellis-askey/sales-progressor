import type { Session } from "next-auth";
import { prisma } from "@/lib/prisma";
import { simulations } from "@/lib/services/appointments/test-boundary";
import { connections } from "@/lib/services/appointments/calendar";
import { settingsAccess } from "@/lib/services/appointments/settings";
import { AppointmentConnections } from "./Connections";
export async function AppointmentConnectionsSection({ session }: { session: Session }) {
  if (!simulations() || !settingsAccess(session)?.personal) return null;
  return <AppointmentConnections initial={await connections(prisma, session)} />;
}
