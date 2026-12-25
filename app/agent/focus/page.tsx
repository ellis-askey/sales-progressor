import {requireSession} from "@/lib/session";
import {userHasAnySale} from "@/lib/agent/has-sales";
import {businessHasClients, isBusinessOwnerViewer, isExternalProgressorViewer} from "@/lib/services/progression-clients";
import type {CareStart} from "@/components/focus/client-care/CareFirstLook";
import {BloomStage} from "@/components/agent/BloomStage";
import {Workspace} from "@/components/focus/client-care/ClientCare";
import {readCare} from "@/lib/services/client-care";
import "@/app/agent/styles/shell-futureglass.css";
import "@/components/futureglass/futureglass.css";
import "@/components/futureglass/hub.css";
import "@/components/hub/operational-checks.css";
import "@/components/focus/client-care/care.css";

export const metadata={title:"Client care"};
export const dynamic="force-dynamic";

// Only check sale history for an empty book. Completed files and filtered
// queues still belong to the normal workspace.
async function firstLook(): Promise<CareStart | undefined> {
  const session = await requireSession();
  const { role, progressionBusinessId, viewAsOperatorId } = session.user;
  if (viewAsOperatorId || await userHasAnySale(session)) return;
  if (role === "sales_progressor") {
    if (!progressionBusinessId || !await isExternalProgressorViewer(session)) return "assigned";
    if (await businessHasClients(progressionBusinessId)) return "sale";
    return await isBusinessOwnerViewer(session) ? "client" : "assigned";
  }
  return ["director","negotiator","admin"].includes(role) ? "sale" : "assigned";
}

export default async function ClientCarePage({searchParams}:{searchParams:Promise<{client?:string;view?:string}>}){
  const [book,{client,view}]=await Promise.all([readCare(),searchParams]);
  const start = book.rows.length ? undefined : await firstLook();
  return <BloomStage className="cc-page cc-live fgsh-root" >
    <div data-appearance="futureglass" data-fg-neutral="" className="cc-stage">
      <Workspace start={start} key={client??view} book={book} initialSide={client} initialView={view==="paused"?"Paused":view==="upcoming"?"Upcoming":undefined}/>
    </div>
  </BloomStage>;
}
