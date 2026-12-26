import { HelpPanel } from "@/components/feedback/HelpPanel";
import { requireSession } from "@/lib/session";
import { notFound } from "next/navigation";
import { resolveBusinessMember } from "@/lib/services/progression-clients";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import styles from "@/components/feedback/HelpPanel.module.css";
export const metadata={title:"Help Centre"};
export default async function HelpCentre(){
  const session=await requireSession();
  if(session.user.demoSandboxTransactionIds?.length ||
    !(["director","negotiator"].includes(session.user.role)&&session.user.agencyId ||
      progressionBusinessesEnabled()&&await resolveBusinessMember(session)))notFound();
  return <section className={styles.page}><h1>Help Centre</h1><HelpPanel full/></section>;
}
