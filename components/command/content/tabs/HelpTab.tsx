import { readPilot, reviewer } from "@/lib/command/help/store";
import { HelpReview } from "../HelpReview";

export async function HelpTab() {
  if (!await reviewer()) return null;
  try {
    return <HelpReview initial={await readPilot()} />;
  } catch {
    return <div role="alert" className="rounded-xl border border-neutral-800 p-5 text-sm text-neutral-200">
      The Help library couldn’t be loaded. Your drafts haven’t changed.{" "}
      <a href="/command/content?tab=help" className="text-blue-300">Try again</a>
    </div>;
  }
}
