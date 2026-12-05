// Isolated render frame for the drawers-compare workspace. Loads the real agent
// stylesheets so a drawer portalled into THIS frame's <body> resolves its
// --agent-* tokens and renders byte-for-byte as it does in the app. Each compare
// pane is one of these frames in an <iframe>, so two full-screen portal drawers
// can sit side-by-side at true size without fighting over document.body.
import "@/app/agent/styles/themes.css";
import "@/app/agent/styles/agent-system.css";
import "@/app/agent/styles/kinetic-shell.css";
import "@/app/styles/glass.css";
import type { ReactNode } from "react";

export default function CompareFrameLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
