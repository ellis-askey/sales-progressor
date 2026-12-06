// Dev-only verification harness for the Updates (comms) appearance work. It
// renders the REAL CommsActivityFeed with dense fixtures under both appearances.
// notFound() in production so it can never serve to a real user; it loads the
// agent token system so the real components render exactly as they do in /agent.

import { notFound } from "next/navigation";
import "@/app/agent/styles/themes.css";
import "@/app/agent/styles/agent-system.css";
import { CommsFgHarness } from "./CommsFgHarness";

export const metadata = { robots: { index: false, follow: false } };

export default function CommsFgHarnessPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <CommsFgHarness />;
}
