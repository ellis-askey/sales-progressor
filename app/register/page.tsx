import { EntryHelp } from "@/components/feedback/EntryHelp";
import { getSession } from "@/lib/session";
import { redirect } from "next/navigation";
import { appleEnabled } from "@/lib/auth/apple";
import RegisterForm from "./RegisterForm";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";

// Server wrapper: reads the server-only progression flag and passes it to the
// client form. When the flag is off, RegisterForm renders exactly the existing
// agent signup (no account-type chooser). See
// docs/active/progression-businesses/10-signup-team-billing-spec.md, Arc S1.
export default async function RegisterPage() {
  const session = await getSession();
  if (session?.user?.id) redirect("/");
  return <RegisterForm guidance={<EntryHelp id="help.w001" />} apple={appleEnabled} progressorEnabled={progressionBusinessesEnabled()} />;
}
