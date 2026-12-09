import { RowSkeleton } from "@/app/dev/components/align/hub/states";
import "@/app/dev/components/align/hub/hub.css";
import "@/app/dev/futureglass/futureglass.css";
import "./future-glass.css";

export function EnquiriesLoading() {
  return <div className="fge" aria-busy="true" aria-label="Loading enquiries">
    <div className="fg-surface fge-summary"><span className="hw-sk hw-sk-l1" /><span className="hw-sk hw-sk-l1" /></div>
    <div className="fge-toolbar"><span className="hw-sk hw-sk-act" /></div>
    <div className="fg-surface"><RowSkeleton rows={6} /></div>
  </div>;
}
