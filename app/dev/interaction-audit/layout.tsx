// Loads the real agent token + style layer so the audit's current-side previews
// (arc Button, AnimatedTick, icon buttons) resolve their --agent-* tokens and
// render byte-faithfully. Mirrors app/dev/components/layout.tsx. Dev-only.

import type { ReactNode } from "react";
import "@/app/agent/styles/themes.css";
import "@/app/agent/styles/agent-system.css";
import "@/app/styles/glass.css";

export default function InteractionAuditLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
