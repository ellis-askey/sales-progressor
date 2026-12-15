"use client";

import { useState } from "react";
import { PropertyThumb } from "@/components/ui/PropertyThumb";
import { PersonPicker } from "@/components/ui/PersonPicker";
import { ASSIGNABLE_USERS } from "@/app/dev/components/align/hub/fixtures";
import { AttentionMoreLink, AttentionTabLabel, AttentionTabs, type AttentionSection } from "@/app/dev/components/align/hub/CombinedAttentionCard";
import { ActionPopoverSurface, AttentionPropertyLink, AttentionRequirement, ReminderActionsPopover, ReminderRowActions } from "@/app/dev/components/align/hub/rows";
import "@/app/dev/components/align/hub/hub.css";

export function HubAttentionTabsSpecimen({ compact = false, triple = false }: { compact?: boolean; triple?: boolean }) {
  const [section, setSection] = useState<AttentionSection>("attention");
  return <div className="hw-card" style={compact ? { maxWidth: 400 } : undefined}><AttentionTabs section={section} onSelect={setSection} options={[
    { value: "attention", label: <AttentionTabLabel section="attention" label="Reminders" count={triple ? 124 : 17} />, indicator: <span className="hw-tab-dot" data-t="coral" aria-hidden="true" /> },
    { value: "surveys", label: <AttentionTabLabel section="surveys" label="Surveys" count={triple ? 107 : 0} /> },
    { value: "enquiries", label: <AttentionTabLabel section="enquiries" label="Enquiries" count={triple ? 316 : 10} />, indicator: <span className="hw-tab-dot" data-t="coral" aria-hidden="true" /> },
    { value: "unassigned", label: <AttentionTabLabel section="unassigned" label="Unassigned" count={triple ? 103 : 7} />, indicator: <span className="hw-tab-dot" data-t="danger" aria-hidden="true" /> },
  ]} /></div>;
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

export function PropertyThumbSpecimen() {
  return <div className="flex flex-wrap gap-4">
    <div><PropertyThumb photoUrl="/dev/workspace-lab/house-a.jpg" size={36} /><div>Property photo</div></div>
    <div><PropertyThumb size={36} /><div>Floorplan fallback</div></div>
  </div>;
}

export function HubAttentionPropertySpecimen() {
  return <div className="hw-card max-w-sm space-y-3">
    <AttentionPropertyLink address="20 Williamson Way, Pitstone, LU7 9FU" href="#hub-attention-property" photoUrl="/dev/workspace-lab/house-a.jpg" />
    <AttentionPropertyLink address="Rose Cottage, Dedham CO7 6AD" href="#hub-attention-property" photoUrl={null} />
  </div>;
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

export function HubReminderPopoverSpecimen({ direction }: { direction?: "vertical" }) {
  const [action, setAction] = useState("");
  return <>
    <div className="flex justify-end">
      <ReminderActionsPopover direction={direction} onMarkChased={() => setAction("Mark as chased selected.")}
        onConfirm={() => setAction("Confirm step complete selected.")} />
    </div>
    {action && <p className="text-xs" role="status">{action}</p>}
  </>;
}

export function HubEmptyPopoverSpecimen() {
  return <ActionPopoverSurface inline />;
}
