import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { getLatestJoinRequestForUser } from "@/lib/services/agency-join-requests";
import { Pending } from "@/components/auth/Pending";

// Fix 8: shown to someone whose signup was routed as a request to join an
// existing agency, while they wait for that agency's director to approve.
// Shares the /register visual language (register-bg + radial veil + card) so
// the pending state feels like the same signup flow, not a bare page.
export default async function SignupPendingPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user) redirect("/login");
  // Approved: their agency is set now — send them into the app.
  if (session.user.agencyId) redirect("/agent/hub");

  const latest = await getLatestJoinRequestForUser(session.user.id);
  // No open request (rejected / expired / none) — let them set up their own agency.
  if (!latest || latest.status !== "pending") redirect("/signup/complete");

  return <Pending agency={latest.agencyName} email={session.user.email}/>;
}
