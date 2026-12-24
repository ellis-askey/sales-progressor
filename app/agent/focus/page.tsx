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

export default async function ClientCarePage(){
  const book=await readCare();
  return <BloomStage className="cc-page cc-live fgsh-root" >
    <div data-appearance="futureglass" data-fg-neutral="" className="cc-stage">
      <Workspace book={book}/>
    </div>
  </BloomStage>;
}
