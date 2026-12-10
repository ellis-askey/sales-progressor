import { BellSimpleZ } from "@phosphor-icons/react";

export function SnoozeBell() {
  return <>
    <BellSimpleZ size={16} aria-hidden />
    <span className="hw-snooze-z" aria-hidden>Z</span>
    <span className="hw-snooze-z" aria-hidden>Z</span>
  </>;
}
