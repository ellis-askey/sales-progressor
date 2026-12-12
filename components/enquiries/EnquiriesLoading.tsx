import { RowSkeleton } from "@/app/dev/components/align/hub/states";
import "@/app/dev/components/align/hub/hub.css";
import "@/app/dev/futureglass/futureglass.css";
import "./future-glass.css";

export function EnquiriesLoading({ part }: { part?: "summary" | "queue" | "detail" } = {}) {
  return <div className="fge" aria-busy="true" aria-label="Loading enquiries">
    {(!part || part === "summary") && <div className="fg-surface fge-summary"><span className="hw-sk hw-sk-l1" /><span className="hw-sk hw-sk-l1" /></div>}
    {!part && <div className="fge-toolbar"><span className="hw-sk hw-sk-act" /></div>}
    {part !== "summary" && <div className="fg-surface"><RowSkeleton rows={6} /></div>}
  </div>;
}
