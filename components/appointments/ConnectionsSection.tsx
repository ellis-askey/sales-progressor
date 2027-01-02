import { pilot } from "@/lib/services/appointments/pilot";
import type { Session } from "next-auth";
import { prisma } from "@/lib/prisma";
import { connectedFlow } from "@/lib/services/appointments/test-boundary";
import { connections } from "@/lib/services/appointments/calendar";
import { settingsAccess } from "@/lib/services/appointments/settings";
import { AppointmentConnections } from "./Connections";
export async function AppointmentConnectionsSection({ session }: { session: Session }) {
  if (!connectedFlow() || !settingsAccess(session)?.personal) return null;
  return <AppointmentConnections live={pilot()} initial={await connections(prisma, session)} />;
}
