"use client";

import type { CSSProperties, ReactNode } from "react";
import { CaretDown, Check, Funnel, FunnelSimple, SortAscending, SortDescending } from "@phosphor-icons/react";
import { Button } from "@/components/arc/button/button";
import { CountBadge } from "@/components/ui/CountBadge";
import { Popover, PopoverMenuItem } from "@/components/ui/Popover";
import { motionTokens } from "@/lib/motion-tokens";
import "./collection-menus.css";

const caretMotion = { "--collection-caret-transition": `transform ${motionTokens.duration.standard}s cubic-bezier(${motionTokens.ease.standard.join(",")})` } as CSSProperties;

export function CollectionMenuTrigger({ kind, open, label, active = false, count }: {
  kind: "sort" | "filter"; open: boolean; label?: string; active?: boolean; count?: number;
}) {
  const Icon = kind === "sort" ? FunnelSimple : Funnel;
  const title = label ?? (kind === "sort" ? "Sort" : "Filters");
  return <Button type="button" variant="ghost" size="sm" className="fg-collection-trigger"
    aria-expanded={open} aria-haspopup={kind === "sort" ? "menu" : undefined}
    data-active={active || !!count || undefined}>
    <Icon size={15} aria-hidden /><span>{title}</span>
    {count ? <CountBadge count={count} tone="accent" solid /> : active ? <span className="fg-collection-active"><span className="sr-only">Active</span></span> : null}
    <CaretDown size={12} className="fg-collection-caret" style={caretMotion} aria-hidden />
  </Button>;
}

type ChoiceMenuProps<Key extends string> = {
  options: readonly { key: Key; label: ReactNode; description?: string; disabled?: boolean }[];
  selected: Key;
  direction?: "asc" | "desc";
  onSelect: (key: Key) => void;
};

export function CollectionSortMenu<Key extends string>({ active, label, ...choices }: ChoiceMenuProps<Key> & {
  active?: boolean; label?: string;
}) {
  return <CollectionChoiceMenu {...choices} trigger={open => <CollectionMenuTrigger kind="sort" label={label} open={open} active={active} />} />;
}

export function CollectionChoiceMenu<Key extends string>({ options, selected, direction, onSelect, trigger }: ChoiceMenuProps<Key> & {
  trigger: (open: boolean) => ReactNode;
}) {
  const Selected = direction === "asc" ? SortAscending : direction === "desc" ? SortDescending : Check;
  return <Popover neutral width={236} placement="bottom-end" focusFirstOnKeyboardOpen restoreTriggerFocus
    menuArrowNavigation trigger={trigger}>
    {close => <div className="fg-collection-sort-items" role="presentation">{options.map(option => <PopoverMenuItem key={option.key} disabled={option.disabled}
      checked={option.key === selected} icon={<span className="fg-collection-option-icon" aria-hidden>{option.key === selected && <Selected size={16} />}</span>}
      description={option.description || (option.key === selected && direction) ? <>
        {option.description}
        {option.key === selected && direction && <span className="fg-collection-direction">
          {direction === "asc" ? "Currently ascending" : "Currently descending"}
        </span>}
      </> : undefined}
      onClick={() => { onSelect(option.key); close(); }}>{option.label}</PopoverMenuItem>)}</div>}
  </Popover>;
}

export function CollectionFilterGroup({ title, children }: { title?: string; children: ReactNode }) {
  return <div className="fm-section">
    {title && <p className="fm-section-title">{title}</p>}
    {children}
  </div>;
}

export function CollectionFilterMenu({ title, label, count, active, onClear, footer, children }: {
  title: string; label?: string; count?: number; active?: boolean; onClear?: () => void; footer?: ReactNode;
  children: ReactNode | ((close: () => void) => ReactNode);
}) {
  return <Popover preset="popover" bare neutral focusFirstOnKeyboardOpen restoreTriggerFocus observeSize placement="bottom-end"
    trigger={open => <CollectionMenuTrigger kind="filter" open={open} label={label} count={count} active={active} />}>
    {close => <div className="fm-pop fg-files-filter-menu" role="group" aria-label={title}>
      <div className="fm-head">
        <span className="fg-collection-title">{title}</span>
        {onClear && <Button type="button" variant="ghost" size="xs" disabled={!count && !active} onClick={onClear}>Clear</Button>}
      </div>
      {typeof children === "function" ? children(close) : children}
      {footer && <p className="fm-foot">{footer}</p>}
    </div>}
  </Popover>;
}

export function CollectionFilterChoice({ selected, onSelect, description, children }: {
  selected: boolean; onSelect: () => void; description?: string; children: ReactNode;
}) {
  return <button type="button" className={`ui-pop-item${description ? " has-desc" : ""}`}
    aria-pressed={selected} onClick={onSelect}>
    <span className="ui-pop-item-ic fg-collection-option-icon" aria-hidden>{selected && <Check size={16} />}</span>
    <span className="ui-pop-item-txt">{children}{description && <small>{description}</small>}</span>
  </button>;
}
