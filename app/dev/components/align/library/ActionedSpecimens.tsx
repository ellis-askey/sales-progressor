"use client";

// ActionedSpecimens — the components whose notes have been ACTIONED, keyed by the
// manifest item id. The library prefers these over the original review specimens.
// Each either applies the fix you asked for, or renders the REAL component pulled in
// from /futureglass or /components, under the agreed typography + colour rules.
//
// WebGL glass components initialise client-side; they're gated behind <Client> so
// they never break SSR and degrade gracefully.

import { useEffect, useId, useState, type ReactNode, type FC } from "react";
import { DateField } from "@/components/ui/DateField";
import { AvatarStack, ContactAvatar } from "@/components/ui/Avatar";
import { ActivityEventContent } from "@/components/ui/ActivityEventContent";
import { Pill } from "@/components/ui/Pill";
import { updatesCheckbox } from "@/components/comms/UpdatesWorkspace";
import { PropertyThumb } from "@/components/ui/PropertyThumb";
import { TimelineIcon } from "@/components/ui/TimelineIcon";
import { Popover, PopoverMenuItem } from "@/components/ui/Popover";
import { SnoozeMenu } from "@/components/reminders/SnoozeMenu";
import { AutoChaseCountdown } from "@/components/reminders/AutoChaseCountdown";
import { ClampText } from "@/components/reminders/fg/ReminderRow";
import { CompactEmpty } from "../hub/states";
import { AddressBook, BellSimple } from "@phosphor-icons/react";
import { SearchField } from "@/components/ui/SearchField";
import { SelectableList } from "@/components/ui/SelectableList";
import { ContactInfoPopover } from "@/components/ui/ContactInfoPopover";
import { Button } from "@/components/arc/button/button";
import "@/app/agent/styles/shell-futureglass.css";
import { AvatarIdentity } from "@/components/ui/AvatarIdentity";
import type { SaleIdentityRole } from "@/components/ui/Avatar";
import { Checkbox } from "@/components/ui/Checkbox";
import { SectionDisclosure } from "@/components/ui/SectionDisclosure";
import { LabelInput } from "@/components/ui/LabelInput";
import { FilterRail, type FilterRailGroup } from "@/components/ui/FilterRail";
import { GlassTabs } from "../../../futureglass/liquid-glass";
import { Checkbox as GlassCheckbox } from "../../../futureglass/liquid-glass/controls/Checkbox";
import { Switch as GlassSwitch } from "../../../futureglass/liquid-glass/controls/Switch";
import { SxChip, SxRadio } from "../../../futureglass/studio/primitives";
import { TableSection } from "../../../futureglass/studio/Surfaces";
import { GlassAccordion, GlassAccordionItem, GlassAccordionTrigger, GlassAccordionContent } from "../../../futureglass/liquid-glass/glass-accordion";
import { GlassDialog, GlassDialogTrigger, GlassDialogContent, GlassDialogTitle, GlassDialogDescription, GlassDialogFooter, GlassDialogClose } from "../../../futureglass/liquid-glass/glass-dialog";
import { GlassPopover, GlassPopoverTrigger, GlassPopoverContent, GlassPopoverTitle, GlassPopoverClose } from "../../../futureglass/liquid-glass/glass-popover";
import { GlassToaster, toast } from "../../../futureglass/liquid-glass/glass-toast";
import { GlassSelect } from "../../../futureglass/liquid-glass/glass-select";
import { RangeSlider } from "../../../futureglass/liquid-glass/controls/RangeSlider";
import { GlassSlideToConfirm } from "../../../futureglass/liquid-glass/glass-slide-to-confirm";

const CORAL = "#FF6B4A";

// Defer WebGL glass components to the client so SSR never trips on them.
function Client({ children }: { children: ReactNode }) {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m ? <>{children}</> : <span className="sx-meta">loading…</span>;
}

export const ACTIONED: Record<string, FC> = {
  pill: () => <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
    <Pill>Milestones</Pill><Pill tone="info">Information</Pill><Pill tone="success">Complete</Pill>
  </div>,
  "filter-rail": () => {
    const [selected, setSelected] = useState<Set<string>>(new Set());
    return <FilterRail inertWhenCollapsed groups={[{
      key: "type", heading: "Update type",
      options: [{ key: "milestone", label: "Milestones" }, { key: "document", label: "Documents" }],
      selected, renderOption: updatesCheckbox,
      onToggle: key => setSelected(previous => {
        const next = new Set(previous);
        if (next.has(key)) next.delete(key); else next.add(key);
        return next;
      }),
    }]} />;
  },
  "activity-event-content": () => <div className="upd-event">
    <ActivityEventContent marker={<AvatarIdentity size={28} people={[{ name: "Alex Morgan", role: "Sales progressor", identityRole: "progressor" }]} />}
      actor="Alex Morgan" description="Confirmed that the buyer’s solicitor has received the draft contract pack."
      dateTime="2026-12-09T09:15:00Z" timeLabel="09:15" />
  </div>,
  "future-glass-field-states": () => {
    const errorId = useId();
    const [date, setDate] = useState("");
    const [query, setQuery] = useState("");
    return <div data-appearance="futureglass" data-fg-form style={{ display: "grid", gap: 12, width: "min(100%, 340px)" }}>
      <label>Task title<input className="agent-input" placeholder="Enter a title" /></label>
      <label>Notes<textarea className="agent-input" defaultValue="Confirm the next review date." /></label>
      <SearchField futureGlass value={query} onChange={setQuery} ariaLabel="Search tasks" placeholder="Search tasks" />
      <DateField className="agent-input" aria-label="Due date" value={date} onChange={event => setDate(event.target.value)} />
      <label>Disabled title<input className="agent-input" disabled defaultValue="Pending update" /></label>
      <label>Read-only title<input className="agent-input" readOnly defaultValue="Imported task" /></label>
      <label>Invalid title<input className="agent-input agent-input-error" aria-invalid="true" aria-describedby={errorId} />
        <span id={errorId}>Enter a task title.</span>
      </label>
    </div>;
  },
  "date-field": () => {
    const [date, setDate] = useState("");
    return <DateField value={date} onChange={event => setDate(event.target.value)} aria-label="Expected reply date" className="agent-input agent-input-sm" />;
  },
  "quiet-action": () => <a className="hw-more" href="/dev/components/align/hub/operational-workspace">View Hub cards</a>,
  "future-glass-secondary-icon": () => <div data-appearance="futureglass" style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
    <Button variant="secondary" size="sm">Secondary action</Button>
    <Button variant="secondary" size="sm" disabled>Disabled secondary action</Button>
    <button type="button" className="fg-icon-secondary" aria-label="Contact details"><AddressBook size={16} aria-hidden /></button>
    <button type="button" className="fg-icon-secondary" aria-label="Loading contact details" aria-busy="true" disabled><AddressBook size={16} aria-hidden /></button>
    <button type="button" className="fg-icon-secondary" aria-label="Contact details unavailable" disabled><AddressBook size={16} aria-hidden /></button>
  </div>,
  "avatar-identity": () => {
    const roles: { name: string; role: string; identityRole: SaleIdentityRole; image?: string }[] = [
      { name: "Avery Thompson", role: "Estate agent", identityRole: "agent" },
      { name: "Morgan Avery", role: "Sales progressor", identityRole: "progressor" },
      { name: "Taylor Morgan", role: "Solicitor", identityRole: "solicitor", image: "/align-missing-avatar-fixture.png" },
      { name: "Casey Sutton", role: "Buyer", identityRole: "buyer" },
      { name: "Robin Field", role: "Seller", identityRole: "seller" },
      { name: "Sam Okafor", role: "Mortgage broker", identityRole: "broker" },
      { name: "", role: "Unknown role", identityRole: "other" },
    ];
    return <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
      {roles.map(person => <AvatarIdentity key={person.identityRole} people={[person]} />)}
      <AvatarIdentity people={roles.slice(0, 3)} />
      <div style={{ width: 240 }}><AvatarIdentity people={roles.slice(0, 2)} responsive /></div>
    </div>;
  },
  "contact-avatars": () => <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
    <ContactAvatar contact={{ name: "Morgan Avery", roleType: "solicitor" }} art={false} />
    <AvatarStack people={[{ name: "Margaret Hill", roleType: "vendor" }, { name: "Tom Reilly", roleType: "purchaser" }]} />
  </div>,
  "property-thumb": () => (
    <div data-appearance="futureglass" style={{ display: "flex", alignItems: "center", gap: 20, flexWrap: "wrap" }}>
      <div><PropertyThumb size={28} /><div className="sx-meta">Compact</div></div>
      <div><PropertyThumb size={48} /><div className="sx-meta">Property summary</div></div>
      <div><PropertyThumb size={62} /><div className="sx-meta">Drawer header</div></div>
      <div><PropertyThumb photoUrl="/dev/workspace-lab/house-a.jpg" size={48} /><div className="sx-meta">Property photo</div></div>
    </div>
  ),
  "timeline-icon": () => <div style={{ display: "flex", gap: 8 }}>
    <TimelineIcon type="outbound_email" size={24} /><TimelineIcon type="outbound_phone" size={24} /><TimelineIcon type="internal_note" size={24} />
  </div>,
  "anchored-popover": () => <Popover trigger={<Button size="sm" variant="secondary">More actions</Button>}>
    {close => <PopoverMenuItem onClick={close}>Done</PopoverMenuItem>}
  </Popover>,
  "snooze-menu": () => {
    const [confirmed, setConfirmed] = useState(false);
    return <><SnoozeMenu variant="icon-circle" onConfirm={() => setConfirmed(true)} />
      {confirmed && <span role="status">Snoozed in preview</span>}</>;
  },
  "auto-chase-countdown": () => {
    const [date] = useState(() => new Date(Date.now() + 86_400_000).toISOString());
    return <div style={{ display: "grid", gap: 8 }}>
      <AutoChaseCountdown iso={date} /><AutoChaseCountdown iso={date} pausedUntil={date} />
    </div>;
  },
  "reminder-context": () => <div style={{ width: 210, maxWidth: "100%" }}>
    <ClampText text="The seller’s solicitor needs to return the completed management pack with the latest service-charge accounts and ground rent statement before the buyer’s solicitor can raise their enquiries." />
  </div>,
  "compact-empty": () => <div className="fg-surface" style={{ width: 210, maxWidth: "100%", borderRadius: 14 }}>
    <CompactEmpty icon={<BellSimple size={16} />} heading="No snoozed reminders" text="" />
  </div>,

  "future-glass-search": () => {
    const [query, setQuery] = useState("");
    return <div className="fgsh-root" data-appearance="futureglass" style={{ minHeight: 0, width: 240 }}>
      <SearchField futureGlass value={query} onChange={setQuery} ariaLabel="Search properties" placeholder="Search properties" />
    </div>;
  },
  "selectable-list": () => {
    const [selected, select] = useState("Rosemary Gardens");
    return <SelectableList selectedKey={selected}>
      {["Rosemary Gardens", "Apartment 12, The Old School House", "Birch Lane"].map(address => (
        <Button key={address} variant="ghost" size="sm" data-selectable-row={address} aria-pressed={selected === address} onClick={() => select(address)} style={{ display: "flex", width: "100%", justifyContent: "flex-start" }}>
          {address}
        </Button>
      ))}
    </SelectableList>;
  },
  "contact-info-popover": () => (
    <div data-appearance="futureglass">
      <ContactInfoPopover label="Seller’s solicitor" name="Morgan Avery" firm="Example Conveyancing"
        phone="01632 960001" email="morgan.avery@example.test" />
    </div>
  ),

  // selection — your note: keep THIS glass checkbox AND the one from /components.
  selection: () => {
    const [seg, setSeg] = useState("list"); const [on, setOn] = useState(true); const [ck, setCk] = useState(true); const [ck2, setCk2] = useState(true);
    const [mixed, setMixed] = useState(true);
    const [sectionOpen, setSectionOpen] = useState(true);
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", gap: 20, flexWrap: "wrap", alignItems: "center" }}>
          <Client><GlassTabs aria-label="View" value={seg} onValueChange={setSeg} options={[{ value: "list", label: "List" }, { value: "grid", label: "Grid" }, { value: "map", label: "Map" }]} /></Client>
          <Client><GlassSwitch checked={on} onChange={setOn} color={CORAL} size="sm" label="" /></Client>
          <Client><GlassCheckbox checked={ck} onChange={setCk} color={CORAL} size="sm" label="" /></Client>
          <SxRadio selected={true} onSelect={() => {}} label="Option" />
          <SxChip active onClick={() => {}}>At risk</SxChip>
        </div>
        <div className="fgsh-root" data-appearance="futureglass">
          <SectionDisclosure contained label="Operational section" open={sectionOpen} onToggle={() => setSectionOpen(open => !open)}>
            <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
              <Checkbox checked={ck2} onChange={setCk2} label="At risk" />
              <Checkbox checked={false} disabled onChange={() => {}} label="Unavailable" />
              <Checkbox checked={!mixed} indeterminate={mixed} onChange={() => setMixed(value => !value)} label="Select all" />
            </div>
          </SectionDisclosure>
        </div>
      </div>
    );
  },

  // progress — your note: must move like the auth page steps 1–2. Mirrors the
  // register stepper: segment fill transitions background 0.4s ease. Auto-advances.
  progress: () => {
    const [step, setStep] = useState(1);
    useEffect(() => { const t = setInterval(() => setStep((s) => (s >= 4 ? 1 : s + 1)), 1400); return () => clearInterval(t); }, []);
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 12, maxWidth: 300 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {[1, 2, 3, 4].map((i) => <div key={i} style={{ flex: 1, height: 3, borderRadius: 2, background: step >= i ? "var(--coral)" : "color-mix(in srgb, var(--sx-text) 14%, transparent)", transition: "background 0.4s ease" }} />)}
        </div>
        <span className="sx-meta" style={{ fontVariantNumeric: "tabular-nums" }}>Step {step} of 4 · moves like the sign-in steps</span>
      </div>
    );
  },

  // comp-feed — your note: centre the row content so it aligns on the circle.
  "comp-feed": () => (
    <div className="sx-surface" style={{ padding: "4px 14px", maxWidth: 520 }}>
      {[["Contracts received and checked", "2h ago"], ["A solicitor replied to our chase", "6h ago"]].map(([m, t], i) => (
        <div key={i} style={{ display: "flex", gap: 12, padding: "11px 0", borderTop: i ? "1px solid var(--sx-hair)" : undefined, alignItems: "center" }}>
          <span style={{ width: 26, height: 26, borderRadius: 999, background: "var(--coral)", flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 12 }}><span className="sx-body" style={{ flex: 1 }}>{m}</span><span className="sx-meta" style={{ fontVariantNumeric: "tabular-nums" }}>{t}</span></div>
        </div>
      ))}
    </div>
  ),

  // comp-form — your note: use OUR /components input, keep the float animation, no
  // white box behind the header label. The real LabelInput notches the border (no chip).
  "comp-form": () => {
    const [a, setA] = useState("Alex Morgan"); const [b, setB] = useState(true);
    const [email, setEmail] = useState("alex@example.test");
    return (
      <div style={{ maxWidth: 420, display: "flex", flexDirection: "column", gap: 18 }}>
        <LabelInput label="Full name" name="name" accent={CORAL} fullWidth value={a} onChange={(e) => setA(e.target.value)} />
        <LabelInput label="Email address" type="email" name="email" accent={CORAL} fullWidth value={email} onChange={event => setEmail(event.target.value)} />
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "4px 0", borderTop: "1px solid var(--sx-hair)" }}>
          <div><div className="sx-body">Daily digest</div><div className="sx-meta">A morning summary of what needs you</div></div>
          <Client><GlassSwitch checked={b} onChange={setB} color={CORAL} size="sm" label="" /></Client>
        </div>
      </div>
    );
  },

  // accordions — your note: the real 07 accordion from /futureglass, agreed typography.
  accordions: () => (
    <div style={{ maxWidth: 460 }}>
      <Client>
        <GlassAccordion variant="tiles" defaultValue={["a"]}>
          <GlassAccordionItem value="a"><GlassAccordionTrigger>Today</GlassAccordionTrigger><GlassAccordionContent>Contracts received and checked; sent to the buyer&rsquo;s solicitor.</GlassAccordionContent></GlassAccordionItem>
          <GlassAccordionItem value="b"><GlassAccordionTrigger>Yesterday</GlassAccordionTrigger><GlassAccordionContent>Vendor confirmed they&rsquo;d prefer to complete before month end.</GlassAccordionContent></GlassAccordionItem>
        </GlassAccordion>
      </Client>
    </div>
  ),

  // tables — your note: keep the column filtering + selecting. Real TableSection
  // (sortable headers + per-row selection + a selection toolbar).
  tables: () => <div style={{ maxWidth: 580 }}><Client><TableSection /></Client></div>,

  // drawers — your note: bring in the suitable drawers/dialogs from /futureglass.
  drawers: () => (
    <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
      <Client>
        <GlassDialog>
          <GlassDialogTrigger>Reassign</GlassDialogTrigger>
          <GlassDialogContent>
            <GlassDialogTitle>Reassign this sale</GlassDialogTitle>
            <GlassDialogDescription>The new owner is notified and can pick it up straight away.</GlassDialogDescription>
            <GlassDialogFooter>
              <GlassDialogClose>Cancel</GlassDialogClose>
              <GlassDialogClose variant="solid">Reassign</GlassDialogClose>
            </GlassDialogFooter>
          </GlassDialogContent>
        </GlassDialog>
      </Client>
      <Client>
        <GlassPopover>
          <GlassPopoverTrigger>Remind me</GlassPopoverTrigger>
          <GlassPopoverContent>
            <GlassPopoverTitle>Remind me</GlassPopoverTitle>
            <GlassPopoverClose onClick={() => {}}>In an hour</GlassPopoverClose>
            <GlassPopoverClose onClick={() => {}}>Tomorrow morning</GlassPopoverClose>
          </GlassPopoverContent>
        </GlassPopover>
      </Client>
    </div>
  ),

  // feedback — your note: use the better /futureglass toasts incl. the top-docked
  // save confirmation. GlassToaster docks top-right; save all toast kinds.
  feedback: () => (
    <Client>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <GlassToaster />
        <button className="sx-btn sx-btn-sec" data-size="sm" onClick={() => toast.success("Changes saved", { description: "Shared with the buyer" })}>Save → toast</button>
        <button className="sx-btn sx-btn-sec" data-size="sm" onClick={() => toast.error("That didn’t send", { description: "Try again" })}>Error</button>
        <button className="sx-btn sx-btn-sec" data-size="sm" onClick={() => toast("A solicitor replied")}>Info</button>
        <span className="sx-meta">Docks top-right — the save confirmation</span>
      </div>
    </Client>
  ),

  // specialist — your note: take the specialist controls from /glassfuture.
  specialist: () => {
    const [v, setV] = useState(40);
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 18, maxWidth: 420 }}>
        <Client><GlassSelect label="Assign to" placeholder="Pick a colleague" options={[{ value: "a", label: "Priya Shah" }, { value: "b", label: "Alex Morgan" }, { value: "c", label: "Dan Okafor" }]} /></Client>
        <Client><RangeSlider label="Target fee" value={v} onChange={setV} min={0} max={100} color={CORAL} /></Client>
        <Client><GlassSlideToConfirm pendingLabel="Sending" successLabel="Sent" fillClassName="bg-[#FF6B4A] text-white" onConfirm={async () => { await new Promise((r) => setTimeout(r, 1000)); }}>Slide to send the update</GlassSlideToConfirm></Client>
      </div>
    );
  },

  // comp-list-toolbar — your note: bring in the list + filter + toolbar from
  // /futureglass. Composed from the real FilterRail + search + selectable list.
  "comp-list-toolbar": () => {
    const [risk, setRisk] = useState<Set<string>>(new Set(["at_risk"]));
    const [q, setQ] = useState(""); const [sel, setSel] = useState<Set<string>>(new Set());
    const groups: FilterRailGroup[] = [{ key: "risk", heading: "Risk", options: [{ key: "at_risk", label: "At risk" }, { key: "gone_quiet", label: "Gone quiet" }], selected: risk, onToggle: (k) => setRisk((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; }) }];
    const files = ["14 Maple Court", "8 Harbour View", "Rose Cottage"];
    const shown = files.filter((f) => f.toLowerCase().includes(q.toLowerCase()));
    return (
      <div style={{ display: "grid", gridTemplateColumns: "190px 1fr", gap: 16, maxWidth: 640 }}>
        <Client><FilterRail groups={groups} /></Client>
        <div style={{ display: "flex", flexDirection: "column", gap: 10, minWidth: 0 }}>
          <input className="sx-input" placeholder="Search by address" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="sx-surface" style={{ padding: 0, overflow: "hidden" }}>
            {shown.map((f, i) => (
              <label key={f} className="sx-row" data-interactive="true" style={{ borderTop: i ? "1px solid var(--sx-hair)" : undefined, display: "flex", gap: 10, alignItems: "center", cursor: "pointer" }}>
                <Checkbox checked={sel.has(f)} onChange={() => setSel((s) => { const n = new Set(s); n.has(f) ? n.delete(f) : n.add(f); return n; })} />
                <span className="sx-body">{f}</span>
              </label>
            ))}
          </div>
          {sel.size > 0 && <div className="sx-meta">{sel.size} selected · Assign · Add reminder · Clear</div>}
        </div>
      </div>
    );
  },

  // buttons — brand note: the send button (primary, now neutral ink per the agreed
  // brand rule), a secondary, a ghost, a coral link with a rule-compliant hover, and
  // the destructive action (danger, distinct from coral).
  buttons: () => (
    <div data-appearance="futureglass" style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
      <Button size="sm">Send update</Button>
      <Button size="sm" variant="secondary">Secondary</Button>
      <Button size="sm" variant="ghost">Ghost</Button>
      <Button size="sm" variant="secondary" loading>Saving</Button>
      <Button size="sm" variant="secondary" disabled>Disabled</Button>
      <a href="#" className="lib-coral-link" onClick={(e) => e.preventDefault()}>A coral link</a>
      <Button size="sm" variant="danger">Remove</Button>
    </div>
  ),

  // navigation — brand note: the active nav item with the coral line indicator.
  navigation: () => (
    <div style={{ display: "flex", gap: 22, alignItems: "center" }}>
      {["Hub", "Files", "Updates"].map((l, i) => (
        <span key={l} style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", gap: 6, fontSize: "var(--sx-sz-secondary)", color: i === 0 ? "var(--sx-text)" : "var(--sx-text-3)", cursor: "pointer", fontWeight: i === 0 ? 500 : 400 }}>
          {l}
          <span style={{ height: 2, width: "100%", borderRadius: 2, background: i === 0 ? "var(--coral)" : "transparent" }} />
        </span>
      ))}
      <span className="sx-meta">Active nav — coral line indicator</span>
    </div>
  ),

  // status-pills — semantic note resolved: ONE pill weight (500, the agreed rule +
  // your stated preference), in the agreed semantic colours incl. the new families.
  "status-pills": () => {
    const fams: [string, string][] = [["On track", "--agent-success"], ["Watch", "--agent-warning"], ["At risk", "--agent-attention"], ["Escalated", "--agent-danger"], ["New reply", "--agent-info"], ["In progress", "--agent-progress"], ["On hold", "--agent-hold"], ["Awaiting", "--agent-pending"]];
    return (
      <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
        {fams.map(([l, v]) => (
          <span key={l} style={{ display: "inline-flex", alignItems: "center", gap: 6, height: 22, padding: "0 10px", borderRadius: 999, fontSize: "var(--sx-sz-meta)", fontWeight: 500, color: `var(${v})`, background: `color-mix(in srgb, var(${v}) 12%, transparent)`, border: `1px solid color-mix(in srgb, var(${v}) 32%, transparent)` }}>
            <span style={{ width: 6, height: 6, borderRadius: 999, background: `var(${v})` }} />{l}
          </span>
        ))}
      </div>
    );
  },
};
