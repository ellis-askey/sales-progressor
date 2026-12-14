"use client";

import { useState } from "react";
import { PersonPicker } from "@/components/ui/PersonPicker";
import { ASSIGNABLE_USERS } from "@/app/dev/components/align/hub/fixtures";
import { AttentionMoreLink, AttentionTabLabel, AttentionTabs, type AttentionSection } from "@/app/dev/components/align/hub/CombinedAttentionCard";
import { ActionPopoverSurface, AttentionPropertyLink, AttentionRequirement, ReminderActionsPopover, ReminderRowActions } from "@/app/dev/components/align/hub/rows";
import "@/app/dev/components/align/hub/hub.css";

export function HubAttentionTabsSpecimen() {
  const [section, setSection] = useState<AttentionSection>("attention");
  return <AttentionTabs section={section} onSelect={setSection} options={[
    { value: "attention", label: <AttentionTabLabel label="Reminders" count={17} />, indicator: <span className="hw-tab-dot" data-t="coral" aria-hidden="true" /> },
    { value: "surveys", label: <AttentionTabLabel label="Surveys" count={0} /> },
    { value: "enquiries", label: <AttentionTabLabel label="Enquiries" count={10} />, indicator: <span className="hw-tab-dot" data-t="coral" aria-hidden="true" /> },
    { value: "unassigned", label: <AttentionTabLabel label="Unassigned" count={7} />, indicator: <span className="hw-tab-dot" data-t="danger" aria-hidden="true" /> },
  ]} />;
}

export function PersonPickerSpecimen() {
  const [value, setValue] = useState("");
  return <PersonPicker people={ASSIGNABLE_USERS} value={value} onChange={setValue} />;
}

export function HubReminderActionsSpecimen() {
  const [action, setAction] = useState("");
  return <>
    <div className="hw-actions !justify-start">
      <ReminderRowActions onSnooze={() => setAction("Snooze selected.")}
        onChase={async () => { setAction("Chase selected."); return { ok: true }; }}
        onMarkChased={() => setAction("Mark as chased selected.")}
        onConfirm={() => setAction("Confirm step complete selected.")} />
    </div>
    {action && <p className="text-xs" role="status">{action}</p>}
  </>;
}

export function HubAttentionPropertySpecimen() {
  return <AttentionPropertyLink address="20 Williamson Way, Pitstone, LU7 9FU" href="#hub-attention-property" />;
}

export function HubAttentionRequirementSpecimen() {
  return <div className="space-y-3">
    <AttentionRequirement line="Exchange contracts" urgency="warn" label="Overdue" />
    <AttentionRequirement line="Confirm survey booking" urgency="info" label="Due today" />
    <AttentionRequirement line="Check mortgage offer" urgency="attention" label="Escalated" />
  </div>;
}

export function HubAttentionMoreSpecimen() {
  return <AttentionMoreLink count={13} href="#hub-attention-more" />;
}

export function HubReminderPopoverSpecimen() {
  const [action, setAction] = useState("");
  return <>
    <div className="flex justify-end">
      <ReminderActionsPopover onMarkChased={() => setAction("Mark as chased selected.")}
        onConfirm={() => setAction("Confirm step complete selected.")} />
    </div>
    {action && <p className="text-xs" role="status">{action}</p>}
  </>;
}

export function HubEmptyPopoverSpecimen() {
  return <ActionPopoverSurface inline />;
}
