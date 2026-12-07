"use client";

// /dev/futureglass/preview — the combined TSP application preview. The whole
// proposed design system assembled as ONE working application: the real nav and
// contextual top-bar prototypes, the reconciled component foundation, the Hub,
// the property file, chains, Add a sale and the rest, all running on one
// connected, entirely simulated agency. Isolated under this route; it mounts no
// production data path and can perform no production mutation (see
// state/preview-context.tsx). A throwaway /dev environment (Law 22): the eventual
// canonical design system will be consolidated from what we approve here.

import "@/app/agent/styles/themes.css";
import "@/app/agent/styles/agent-system.css";
import "../futureglass.css";
import "../nav/nav.css";
import "../topbar/topbar.css";
import "../studio/studio.css";
import "../colour/colour.css";
import "./preview.css";

import { GlassStyles } from "../liquid-glass";
import { PreviewProvider } from "./state/preview-context";
import { PreviewShell } from "./shell/PreviewShell";

export default function PreviewPage() {
  return (
    <>
      <GlassStyles />
      <PreviewProvider>
        <PreviewShell />
      </PreviewProvider>
    </>
  );
}
