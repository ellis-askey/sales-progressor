import type { Session } from "next-auth";
import type { ReactNode } from "react";
import { prisma } from "@/lib/prisma";
import { getHubWeatherState } from "@/lib/weather/resolve";
import { resolveWeatherPostcode } from "@/lib/weather/location";
import { canUseClientCare, readCare } from "@/lib/services/client-care";
import { WelcomeCards } from "./WelcomeCards";

export async function HubWelcome({
  session,
  greeting,
  canCreateSale,
  owner,
  hasClients,
  agenda,
}: {
  session: Session;
  greeting: string;
  canCreateSale: boolean;
  owner: boolean;
  hasClients: boolean;
  agenda: ReactNode;
}) {
  const { id: userId, role, agencyId } = session.user;
  const agency = role === "director" || role === "negotiator";
  const [weather, postcode, care, user, connected] = await Promise.all([
    getHubWeatherState(userId).catch(() => ({ status: "error" }) as const),
    resolveWeatherPostcode(userId).catch(() => null),
    canUseClientCare(role)
      ? readCare({ summary: true })
          .then(({ day, interval }) => ({ day, interval }))
          .catch(() => null)
      : null,
    prisma.user
      .findUnique({ where: { id: userId }, select: { phone: true } })
      .catch(() => null),
    agency
      ? Promise.all([
          prisma.outlookConnection.count({ where: { userId } }),
          prisma.userVerifiedEmail.count({
            where: { userId, status: "verified" },
          }),
          agencyId
            ? prisma.verifiedDomain.count({
                where: { agencyId, status: "verified" },
              })
            : 0,
        ])
          .then((counts) => counts.some(Boolean))
          .catch(() => null)
      : null,
  ]);
  const needsAgency = owner && !hasClients;
  const action = needsAgency
    ? { title: "Add your first agency", href: "/agent/clients" }
    : canCreateSale
      ? { title: "Add your first sale", href: "/agent/transactions/new" }
      : null;
  const steps = [
    { title: "Account created", done: true },
    ...(user
      ? [
          {
            title: "Add your phone number",
            phone: true,
            done: !!user.phone,
          },
        ]
      : []),
    ...(connected !== null
      ? [
          {
            title: "Set up email",
            href: "/agent/account/connections",
            done: connected,
          },
        ]
      : []),
  ];
  return (
    <WelcomeCards
      key={userId}
      {...{ userId, greeting, action, steps, weather, postcode, care, agenda }}
      demo={agency}
    />
  );
}
