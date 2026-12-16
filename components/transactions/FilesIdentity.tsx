import { PropertyThumb } from "@/components/ui/PropertyThumb";
import type { ReactNode } from "react";

export function FilesIdentity({line, location, photoUrl, marker, agency, compact}: {
  line:string; location:string; photoUrl?:string|null; marker?:ReactNode; agency?:string|null; compact?:boolean;
}) {
  return (
    <div className="files-id flex items-center gap-3 min-w-0">
      <PropertyThumb photoUrl={photoUrl} size={46} />
      <div className="min-w-0 flex-1">
        <div className="files-line1" style={compact ? { whiteSpace: "normal" } : undefined}>
          <span className="files-addr">{line}</span>
          {marker && <span className="files-pill">{marker}</span>}
        </div>
        {location && <span className="files-town">{location}</span>}
        {agency && <span className="files-agency">{agency}</span>}
      </div>
    </div>
  );
}
