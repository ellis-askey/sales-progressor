"use client";

import { forwardRef, useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { AnimatePresence, motion, MotionConfig, useReducedMotion, type Transition } from "framer-motion";
import { motionTokens } from "@/lib/motion-tokens";
import { useCountUp } from "@/lib/hooks/useCountUp";
import { ActivityEventContent } from "@/components/ui/ActivityEventContent";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { GlassDrawer, WindowControls } from "@/components/ui/GlassDrawer";
import { PropertyAddress } from "@/components/ui/PropertyAddress";
import { StatusDot } from "@/components/ui/StatusDot";
import Link from "next/link";
import { ArrowRight, Bell, ChatCircle, CheckCircle, MagnifyingGlass, Note, Paperclip, Tag, Tray, X } from "@phosphor-icons/react";
import { GlassTabs } from "@/app/dev/futureglass/liquid-glass";
import { ErrorState, NeutralEmpty, PromptEmpty, RowSkeleton } from "@/app/dev/components/align/hub/states";
import { AvatarIdentity } from "@/components/ui/AvatarIdentity";
import { Button, buttonClasses } from "@/components/arc/button/button";
import { Checkbox } from "@/components/ui/Checkbox";
import { FilterRail, type FilterRailGroup } from "@/components/ui/FilterRail";
import { IconChip } from "@/components/ui/IconChip";
import { Pill } from "@/components/ui/Pill";
import { CollectionFilterMenu } from "@/components/ui/CollectionMenus";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { PropertyThumb } from "@/components/ui/PropertyThumb";
import { SearchField } from "@/components/ui/SearchField";
import { SectionDisclosure } from "@/components/ui/SectionDisclosure";
import type { DayBucket, TxGroup, UpdateKind, UpdateRow } from "./CommsActivityFeed";
import "@/app/dev/futureglass/futureglass.css";
import "@/app/dev/components/align/hub/hub.css";
import "@/app/agent/styles/agent-hover-link.css";
import "./updates-workspace.css";

const types = {
  milestone: { label: "Milestone", icon: CheckCircle },
  price: { label: "Price change", icon: Tag },
  note: { label: "Shared note", icon: Note },
  reply: { label: "Solicitor reply", icon: ChatCircle },
  document: { label: "Document", icon: Paperclip },
  notification: { label: "Alert", icon: Bell },
} satisfies Record<UpdateKind, { label: string; icon: typeof Bell }>;
const status = {
  active: { tone: "info", label: "Active" },
  on_hold: { tone: "warning", label: "On hold" },
  completed: { tone: "success", label: "Completed" },
  withdrawn: { tone: "muted", label: "Withdrawn" },
} as const;
const money = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", minimumFractionDigits: 0 });
const eventTime = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Europe/London" });
const fullDate = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeStyle: "short", hourCycle: "h23", timeZone: "Europe/London" });

function exchangeEstimate(iso: string, reference: number) {
  const days = Math.round((new Date(iso).getTime() - reference) / 86_400_000);
  if (days < 0) return "Estimated exchange date has passed";
  if (days === 0) return "Exchange estimated today";
  if (days < 14) return `About ${days} ${days === 1 ? "day" : "days"} to exchange`;
  return `About ${Math.round(days / 7)} weeks to exchange`;
}

const fade: Transition = { duration: motionTokens.duration.fast, ease: [...motionTokens.ease.enter] };
const reveal: Transition = { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] };
const previewEnter = { opacity: 0, x: 8, filter: `blur(${motionTokens.blur.subtle}px)` };
const previewVisible = { opacity: 1, x: 0, filter: "blur(0px)" };

function FilterCount({ count, reduced }: { count: number; reduced: boolean }) {
  return <span className="upd-filter-count" data-visible={count > 0} aria-hidden={count === 0}>
    <AnimatedNumber value={count} duration={reduced ? 0 : motionTokens.duration.considered * 1000} />
  </span>;
}

function PropertyIdentity({ property, size }: { property: TxGroup; size: number }) {
  return <span className="upd-identity" title={property.transactionAddress}>
    <PropertyThumb photoUrl={property.photoUrl} size={size} />
    <PropertyAddress address={property.transactionAddress} size={size < 40 ? "sm" : "md"} />
  </span>;
}

type UpdateGroup = { key: string; property: TxGroup; events: UpdateRow[] };

function groupChronologically(source: DayBucket, visible: DayBucket): UpdateGroup[] {
  const matching = new Set(visible.txGroups.flatMap(tx => tx.updates.map(event => event.kind + ":" + event.id)));
  const chronological = source.txGroups.flatMap(property => property.updates.map(event => ({ property, event })))
    .sort((a, b) => b.event.atIso.localeCompare(a.event.atIso));
  const groups: UpdateGroup[] = [];
  for (const { property, event } of chronological) {
    const key = event.kind + ":" + event.id;
    let group = groups.at(-1);
    if (!group || group.property.transactionId !== property.transactionId) {
      group = { key, property, events: [] };
      groups.push(group);
    }
    if (matching.has(key)) group.events.push(event);
  }
  return groups.filter(group => group.events.length);
}

function eventContent(event: UpdateRow): { title: ReactNode; detail?: string | null } {
  switch (event.kind) {
    case "milestone": return { title: event.presentation?.description ?? event.sentence };
    case "notification": return { title: event.sentence };
    case "note": return { title: event.content };
    case "reply": return { title: "A solicitor replied to a chase", detail: event.content };
    case "document": return { title: event.filename, detail: event.docUrl ? null : "Preview unavailable" };
    case "price": return { title: event.oldPrice === null
      ? `Price set to ${money.format(event.newPrice / 100)}`
      : <><span className="upd-price-before">{money.format(event.oldPrice / 100)}</span><span aria-hidden> → </span><span className="sr-only"> changed to </span>{money.format(event.newPrice / 100)}</>,
      detail: event.reason };
  }
}

export const UpdateEvent = forwardRef<HTMLLIElement, {
  event: UpdateRow; transactionId: string; reduced: boolean; entranceDelay: number; groupDocumentAction: boolean;
}>(function UpdateEvent({ event, transactionId, reduced, entranceDelay, groupDocumentAction }, ref) {
  const { label, icon: Icon } = types[event.kind];
  const { title, detail } = eventContent(event);
  const supportingType = event.kind === "notification" ? event.pill || label
    : event.kind === "milestone" || event.kind === "reply" ? null : label;
  const filePath = `/agent/transactions/${transactionId}`;
  const milestone = event.kind === "milestone" ? event.presentation : undefined;
  const actor = milestone?.actor ?? ("byName" in event ? event.byName : null);
  const showActor = event.kind !== "milestone" || !!milestone;
  const image = milestone ? event.actorImage : event.actorImage ?? ("byImage" in event ? event.byImage : null);
  const role = event.actorRole === "solicitor" || event.who === "solicitor" ? "solicitor"
    : event.actorRole === "broker" ? "broker"
    : event.actorRole === "sales_progressor" ? "progressor"
    : event.actorRole === "director" || event.actorRole === "negotiator" ? "agent"
    : event.actorRole === "vendor" ? "seller" : event.actorRole === "purchaser" ? "buyer" : "other";
  const roleLabel = ({ solicitor: "Solicitor", seller: "Seller", buyer: "Buyer", agent: "Estate agent",
    progressor: "Sales progressor", broker: "Broker", other: event.who === "agent" ? "Team member" : "Contact" })[role];
  return (
    <motion.li ref={ref} layout={reduced ? false : "position"} initial={false}
      animate={{ opacity: 1 }} exit={reduced ? undefined : { opacity: 0 }}
      transition={reduced ? { duration: 0 } : { opacity: fade, layout: motionTokens.spring.smooth }}
      className="upd-event" data-kind={event.kind} style={{ animationDelay: `${entranceDelay}s` }}>
      <ActivityEventContent
        marker={(actor && event.actorRole !== "automatic") || image
          ? <AvatarIdentity size={28} people={[{ name: actor ?? "", role: roleLabel, image, identityRole: role }]} />
          : <IconChip><Icon size={15} aria-hidden /></IconChip>}
        actor={showActor ? actor : null}
        meta={supportingType}
        description={<>{title}{detail && <p className="upd-event-detail">{detail}</p>}</>}
        actions={event.kind === "document" && (event.docUrl
          ? <a className="hw-more" href={event.docUrl} target="_blank" rel="noopener noreferrer">View document</a>
          : !groupDocumentAction && <Link className="hw-more" href={filePath + "/documents"}>View documents</Link>)}
        dateTime={event.atIso}
        timeLabel={eventTime.format(new Date(event.atIso))}
        timeTitle={fullDate.format(new Date(event.atIso))}
      />
    </motion.li>
  );
});

function ProgressReading({ percent, stage, reduced }: { percent: number; stage: string; reduced: boolean }) {
  // Both visuals read the same interpolation. The progressbar exposes the
  // recorded figure to assistive technology while the display settles.
  const display = useCountUp(percent, { initialSnap: true, duration: reduced ? 0 : motionTokens.duration.considered * 1000 });
  const shown = reduced ? percent : display;
  return <>
    <div className="upd-property-progress">
      <motion.span key={stage} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={reveal}>{stage}</motion.span>
      <strong aria-hidden="true">{Math.round(shown)}%</strong>
    </div>
    <div className="upd-progress-track" role="progressbar" aria-label="File progression" aria-valuenow={percent}>
      <ProgressBar percent={shown} animate={false} />
    </div>
  </>;
}

export function PropertyContext({ property, reference, reduced, onClose }: { property: TxGroup; reference: number; reduced: boolean; onClose?: () => void }) {
  const meta = status[property.status as keyof typeof status];
  const snapshot = property.snapshot;
  const textMotion = reduced ? { duration: 0 } : reveal;
  return (
    <section className="upd-property" data-upd-reduced={reduced || undefined} aria-label="Property progression">
      {onClose && <div className="upd-property-head"><h2>Property progression</h2><WindowControls inline onClose={onClose} closeLabel="Close property progression" /></div>}
      <motion.div key={property.transactionId} className="upd-property-identity" initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={textMotion}>
        <PropertyIdentity property={property} size={48} />
      </motion.div>
      {meta && <StatusDot tone={meta.tone} label={meta.label} />}
      {snapshot && <>
        <ProgressReading percent={snapshot.percent} stage={snapshot.stage} reduced={reduced} />
        {snapshot.nextAction && <div className="fg-surface-inset upd-next"><strong>Next milestone</strong><motion.p key={snapshot.nextAction} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={textMotion}>{snapshot.nextAction}</motion.p></div>}
      </>}
      {property.expectedExchangeIso && <motion.p key={property.expectedExchangeIso} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={textMotion} className="upd-exchange">
        {exchangeEstimate(property.expectedExchangeIso, reference)}
      </motion.p>}
      <Link className={buttonClasses({ variant: "primary", size: "sm", className: "upd-open-file" })} href={`/agent/transactions/${property.transactionId}`}>Open property file <ArrowRight size={15} aria-hidden /></Link>
    </section>
  );
}

export function UpdatesLoading() {
  return <section className="upd-shell" aria-label="Loading updates" aria-busy="true">
    <div className="fg-surface upd-placeholder"><RowSkeleton rows={1} /></div>
    <div className="fg-surface upd-placeholder"><RowSkeleton rows={5} /></div>
  </section>;
}

type Props = {
  days: DayBucket[];
  sourceDays: DayBucket[];
  groups: FilterRailGroup[];
  query: string;
  setQuery: (value: string) => void;
  clear: () => void;
  filterActive: boolean;
  totalCount: number;
  visibleCount: number;
  openDays: Record<string, boolean>;
  toggleDay: (id: string, open: boolean) => void;
  failed?: boolean;
  partial?: boolean;
  reference: number;
  previewReducedMotion?: boolean;
  onRetry?: () => void;
};

export function UpdatesWorkspace({ days, sourceDays, groups, query, setQuery, clear, filterActive, totalCount, visibleCount, openDays, toggleDay, failed, partial, reference, previewReducedMotion, onRetry }: Props) {
  const [mode, setMode] = useState<"chronology" | "property">("chronology");
  const [selected, setSelected] = useState<string | null>(null);
  const [wide, setWide] = useState(false);
  const root = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const [closingProperty, setClosingProperty] = useState<TxGroup>();
  const prefersReducedMotion = useReducedMotion();
  const reduced = !!(prefersReducedMotion || previewReducedMotion);
  const railGroups = groups.map(group => ({ ...group, renderCount: (count: number) => <FilterCount count={count} reduced={reduced} /> }));
  const active = groups.flatMap(group => group.options.filter(option => group.selected.has(option.key)).map(option => ({ group, option })));
  const property = sourceDays.flatMap(day => day.txGroups).find(tx => tx.transactionId === selected);
  useEffect(() => {
    if (!root.current) return;
    const observer = new ResizeObserver(([entry]) => setWide(entry.contentRect.width >= 1180));
    observer.observe(root.current);
    return () => observer.disconnect();
  }, []);
  const showWideContext = wide && !!property;
  useEffect(() => {
    const panes = Array.from(root.current?.querySelectorAll<HTMLElement>(".upd-desktop-filters, .upd-wide-context") ?? []);
    const measure = () => {
      for (const pane of panes) {
        const clearance = Number.parseFloat(getComputedStyle(pane).top) || 0;
        const height = pane.getBoundingClientRect().height;
        pane.dataset.sticky = String(height > 0 && clearance + height + 16 <= window.innerHeight);
      }
    };
    const observer = new ResizeObserver(measure);
    panes.forEach(pane => observer.observe(pane));
    window.addEventListener("resize", measure);
    measure();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [showWideContext]);
  const closeProperty = useCallback(() => {
    if (!wide) setClosingProperty(property);
    setSelected(null);
    if (wide) {
      const target = trigger.current?.isConnected ? trigger.current : root.current?.querySelector<HTMLInputElement>('input[aria-label="Search updates by address"]');
      target?.focus({ preventScroll: true });
    }
  }, [wide, property]);
  function selectProperty(id: string, event: MouseEvent<HTMLButtonElement>) {
    trigger.current = event.currentTarget;
    setSelected(id);
  }
  const clearClosingProperty = useCallback(() => setClosingProperty(undefined), []);
  const change: Transition = reduced ? { duration: 0 } : fade;
  const drawerProperty = !wide ? property ?? closingProperty : undefined;

  return (
    <MotionConfig reducedMotion={reduced ? "always" : "user"}>
    <main ref={root} className="upd-shell" data-upd-reduced={reduced || undefined} data-appearance="futureglass">
      <h1 className="sr-only">Updates</h1>
      <div className="upd-toolbar">
        <SearchField futureGlass value={query} onChange={setQuery} ariaLabel="Search updates by address" placeholder="Search by address" />
        <div className="upd-toolbar-actions">
          <UpdatesGroupingTabs mode={mode} setMode={setMode} />
          <UpdatesFilterPanel compact activeCount={active.length} reduced={reduced} railGroups={railGroups} />
        </div>
      </div>
      <UpdatesAppliedFilters active={active} totalCount={totalCount} visibleCount={visibleCount} filterActive={filterActive}
        clear={clear} reduced={reduced} change={change} focusSearch={() => root.current?.querySelector<HTMLInputElement>('input[aria-label="Search updates by address"]')?.focus({ preventScroll: true })} />
      <motion.div layout={reduced ? false : "position"} transition={change} className="upd-layout" data-context={showWideContext}>
        <UpdatesFilterPanel railGroups={railGroups} />
        <div className="upd-stream">
          {partial && <p className="fg-surface upd-partial" role="status">Property progression details are temporarily unavailable. <button className="agent-hover-link agent-hover-link--action" type="button" onClick={() => window.location.reload()}>Retry</button></p>}
          {failed ? <div className="fg-surface upd-state"><ErrorState onRetry={onRetry ?? (() => window.location.reload())} /></div> :
            !days.length ? <div className="fg-surface upd-state">{filterActive
              ? <PromptEmpty icon={<MagnifyingGlass size={20} />} heading="No matching updates" text="Try a different address or remove some filters." actionLabel="Clear filters" onAction={clear} />
              : <NeutralEmpty icon={<Tray size={20} />} heading="No updates yet" text="Shared notes, milestones and other activity on your files will appear here." />}</div> : null}
          <AnimatePresence initial={false} mode="popLayout">
          {days.map(day => {
            const id = day.id ?? day.label;
            const open = openDays[id] ?? (filterActive || day.defaultOpen);
            const source = sourceDays.find(bucket => (bucket.id ?? bucket.label) === id) ?? day;
            const groups = mode === "chronology"
              ? groupChronologically(source, day)
              : day.txGroups.map(tx => ({ key: tx.transactionId, property: tx, events: tx.updates }));
            const count = day.txGroups.reduce((sum, tx) => sum + tx.updates.length, 0);
            return <motion.div key={id} layout={reduced ? false : "position"} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={change}>
              <UpdatesDayDisclosure label={day.label} count={count} open={open} reduced={reduced} onToggle={() => toggleDay(id, open)}>
              <div className="upd-groups" inert={!open || undefined}>
                <AnimatePresence initial={false} mode="popLayout">
                  {groups.map(({ key, property: tx, events }) => <UpdatesPropertyCard key={key} tx={tx} events={events}
                    selected={selected === tx.transactionId} reduced={reduced} open={open} change={change}
                    onSelect={click => selectProperty(tx.transactionId, click)} />)}
                </AnimatePresence>
              </div>
            </UpdatesDayDisclosure></motion.div>;
          })}
          </AnimatePresence>
        </div>
        <AnimatePresence initial={false} mode="popLayout">
          {wide && property && <motion.aside key="property-context" className="fg-surface upd-wide-context" initial={reduced ? false : previewEnter} animate={previewVisible} exit={reduced ? undefined : previewEnter} transition={reduced ? change : reveal}>
            <PropertyContext reduced={reduced} property={property} reference={reference} onClose={closeProperty} />
          </motion.aside>}
        </AnimatePresence>
      </motion.div>
      <UpdatesProgressionDrawer open={!wide && !!property} drawerProperty={drawerProperty} reduced={reduced}
        reference={reference} onClose={closeProperty} onAfterClose={clearClosingProperty} />
    </main>
    </MotionConfig>
  );
}

export function UpdatesGroupingTabs({ mode, setMode }: {
  mode: "chronology" | "property"; setMode: (mode: "chronology" | "property") => void;
}) {
  return (
    <GlassTabs size="sm" futureGlass aria-label="Group updates" value={mode} onValueChange={setMode} options={[{ value: "chronology", label: "By time" }, { value: "property", label: "By property" }]} />
  );
}

export function UpdatesDayDisclosure({ label, count, open, reduced, onToggle, children }: {
  label: string; count: number; open: boolean; reduced: boolean; onToggle: () => void; children?: ReactNode;
}) {
  return (
    <SectionDisclosure contained reducedMotion={reduced} label={label} right={<span className="upd-day-count"><AnimatedNumber value={count} duration={reduced ? 0 : undefined} aria-label={count === 1 ? "1 update" : count + " updates"} /></span>} open={open} onToggle={onToggle}>
      {children}
    </SectionDisclosure>
  );
}

export function UpdatesFilterPanel({ railGroups, compact = false, activeCount = 0 }: {
  railGroups: FilterRailGroup[];
  compact?: boolean;
  reduced?: boolean;
  activeCount?: number;
}) {
  if (!compact) return <aside className="upd-desktop-filters" aria-label="Update filters"><FilterRail groups={railGroups} inertWhenCollapsed /></aside>;
  return (
    <div className="upd-compact-filters">
            <CollectionFilterMenu title="Filter updates" count={activeCount}>
              <div className="upd-filter-panel"><FilterRail groups={railGroups} inertWhenCollapsed /></div>
            </CollectionFilterMenu>
          </div>
  );
}

export function UpdatesAppliedFilters({ active, totalCount, visibleCount, filterActive, clear, reduced, change, focusSearch }: {
  active: { group: FilterRailGroup; option: FilterRailGroup["options"][number] }[];
  totalCount: number;
  visibleCount: number;
  filterActive: boolean;
  clear: () => void;
  reduced: boolean;
  change: Transition;
  focusSearch: () => void;
}) {
  return (
    <motion.div layout={!reduced} transition={change} className="upd-results">
        <span role="status"><span className="sr-only">{visibleCount} of {totalCount} updates</span><span aria-hidden="true"><AnimatedNumber value={visibleCount} duration={reduced ? 0 : undefined} />{filterActive && <> of <AnimatedNumber value={totalCount} duration={reduced ? 0 : undefined} /></>} updates</span></span>
        <AnimatePresence initial={false} mode="popLayout">
          {active.map(({ group, option }) => <motion.span layout={!reduced} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={change} key={group.key + option.key}>
            <button type="button" className="agent-hover-link agent-hover-link--action" onClick={event => {
              group.onToggle(option.key);
              if (document.activeElement === event.currentTarget) focusSearch();
            }} aria-label={`Remove ${option.label} filter`}><Pill tone="default">{option.label}<X size={12} aria-hidden /></Pill></button>
          </motion.span>)}
          {filterActive && <motion.button key="clear" layout={!reduced} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={change} type="button" className="hw-more upd-clear-filters" onClick={() => {
            clear();
            focusSearch();
          }}>Clear filters</motion.button>}
        </AnimatePresence>
      </motion.div>
  );
}

// AnimatePresence popLayout measures the same section element as before.
export const UpdatesPropertyCard = forwardRef<HTMLElement, {
  tx: TxGroup;
  events: UpdateRow[];
  selected: boolean;
  reduced: boolean;
  open: boolean;
  change: Transition;
  onSelect: (event: MouseEvent<HTMLButtonElement>) => void;
}>(function UpdatesPropertyCard({ tx, events, selected, reduced, open, change, onSelect }, ref) {
  const filePath = `/agent/transactions/${tx.transactionId}`;
  const hasMilestones = events.some(event => event.kind === "milestone");
  const groupDocumentAction = events.filter(event => event.kind === "document" && !event.docUrl).length > 1;
  return <motion.section ref={ref} layout={reduced ? false : "position"} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={change}
    className="fg-surface upd-group" data-selected={selected || undefined} aria-label={tx.transactionAddress}>
    <header>
      <PropertyIdentity property={tx} size={36} />
      <div className="upd-group-actions">
        {hasMilestones && <Link className="hw-more" href={filePath + "/milestones"}>View milestones</Link>}
        {groupDocumentAction && <Link className="hw-more" href={filePath + "/documents"}>View documents</Link>}
        <button type="button" className="hw-more" aria-pressed={selected} onClick={onSelect}>
          View progress
        </button>
      </div>
    </header>
    <ol className="upd-timeline" data-reveal={open && !reduced || undefined}><AnimatePresence initial={false} mode="popLayout">
      {events.map((event, index) => (
        <UpdateEvent key={event.kind + event.id} event={event} transactionId={tx.transactionId}
          reduced={reduced} groupDocumentAction={groupDocumentAction} entranceDelay={Math.min(index, 4) * motionTokens.stagger.item * 2} />
      ))}
    </AnimatePresence></ol>
  </motion.section>;
});

export function UpdatesProgressionDrawer({ open, drawerProperty, reduced, reference, onClose, onAfterClose }: {
  open: boolean;
  drawerProperty?: TxGroup;
  reduced: boolean;
  reference: number;
  onClose: () => void;
  onAfterClose: () => void;
}) {
  return (
    <GlassDrawer open={open} onClose={onClose} onAfterClose={onAfterClose} title="Property progression" showUnderline={false} mode="sheet">
        {drawerProperty && <PropertyContext reduced={reduced} property={drawerProperty} reference={reference} />}
      </GlassDrawer>
  );
}

export const updatesCheckbox: FilterRailGroup["renderOption"] = (option, checked, onToggle) => <div className="upd-filter-option"><Checkbox label={option.label} checked={checked} onChange={onToggle} /></div>;
