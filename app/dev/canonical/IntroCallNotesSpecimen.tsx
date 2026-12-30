"use client";

import { IntroCallNotes } from "@/components/transaction/IntroCallNotes";

const saveExample = async () => ({ updatedAt: new Date().toISOString() });
const rejectExample = async (): Promise<never> => { throw new Error("Example buyer changed"); };

export function IntroCallNotesSpecimen() {
  return <div className="grid gap-3 sm:grid-cols-2" style={{
    background: "var(--agent-surface-elevated)", color: "var(--agent-text-primary)", padding: 18,
  }}>
    <section aria-label="Current introduction">
      <IntroCallNotes transactionId="example" buyerRoundId="current" side="purchaser"
        initialText="" initialUpdatedAt={null} save={saveExample} />
    </section>
    <section aria-label="Previous introduction">
      <IntroCallNotes transactionId="example" buyerRoundId="previous" side="purchaser"
        initialText="Example call" initialUpdatedAt={null} save={rejectExample} />
    </section>
  </div>;
}
