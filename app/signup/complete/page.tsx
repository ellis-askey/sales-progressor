import { EntryHelp } from "@/components/feedback/EntryHelp";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { cookies } from "next/headers";
import { isRelay } from "@/lib/auth/apple";
import { WorkEmail } from "@/components/auth/WorkEmail";
import RegisterForm from "@/app/register/RegisterForm";
import { resolveSignupDestination } from "@/lib/auth/signup-destination";
import { createJoinRequest, getLatestJoinRequestForUser } from "@/lib/services/agency-join-requests";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";

export default async function CompleteSignupPage() {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    redirect("/login");
  }

  if (!session.user.needsSignupCompletion) {
    // Already complete — send to root which handles role-based routing
    redirect("/");
  }

  // Fix 8: route OAuth users into the request-to-join flow when appropriate.
  // OAuth has already proven mailbox ownership, so this is disclosure-safe.
  const latest = await getLatestJoinRequestForUser(session.user.id);
  if (latest?.status === "pending") {
    redirect("/signup/pending");
  }
  if (isRelay(session.user.email)) return <WorkEmail />;
  const progressor =
    progressionBusinessesEnabled() && (await cookies()).get("tsp-signup-choice")?.value === "progressor";
  if (!latest && !progressor) {
    // No prior request — if the email belongs to an agency with a verified
    // domain, create a request and wait for a director. A decided request
    // (rejected/expired) falls through so they can create their own agency.
    const destination = await resolveSignupDestination(session.user.email);
    if (destination.kind === "join_request") {
      await createJoinRequest({
        requesterUserId: session.user.id,
        requesterEmail: session.user.email,
        requesterName: session.user.name ?? session.user.email,
        agencyId: destination.agencyId,
        requestedRole: "negotiator", // director chooses the final role at approval
      });
      redirect("/signup/pending");
    }
  }

  return (
    <RegisterForm
      guidance={<EntryHelp id="help.w004" />} oauth={{
        defaultName: session.user.name ?? "",
        email: session.user.email,
        progressor,
      }}
      progressorEnabled={progressionBusinessesEnabled()}
    />
  );
}
