"use client";

import { useId, type RefObject } from "react";
import { CheckCircle, Info, type Icon } from "@phosphor-icons/react";
import { Button } from "@/components/arc/button/button";
import { Popover } from "@/components/ui/Popover";
import "@/components/agent/automation-information.css";

export type InformationStep = {
  tile: Icon | [number, string];
  caption?: string;
  label: string;
  detail: string;
  tone?: "handover" | "confirmed";
};
export type InformationContent = { subtitle: string; steps: InformationStep[]; note?: string };

type Props = InformationContent & {
  title: string;
  triggerLabel?: string;
  dark: boolean;
  portalRef?: RefObject<HTMLElement | null>;
  contentKey?: string;
  informative?: boolean;
  noteIcon?: Icon;
  noteSize?: number;
};

export function InformationSteps({
  title, triggerLabel = title, dark, portalRef, contentKey, subtitle, steps, note,
  informative, noteIcon: NoteIcon = CheckCircle, noteSize = 18,
}: Props) {
  const id = useId();
  return <Popover portalRef={portalRef} preset="popover" bare neutral zIndex={1800}
    placement="bottom-end" observeSize interactiveInfo restoreTriggerFocus
    trigger={open => <Button type="button" icon size="xs" variant="ghost" className="automation-info-trigger"
      aria-expanded={open} aria-label={triggerLabel} aria-controls={open ? id : undefined}><Info size={16}/></Button>}>
    <section className="automation-info" data-theme={dark ? "dark" : "light"} role="region"
      aria-label={title} tabIndex={-1} id={id}>
      <header><strong>{title}</strong><p>{subtitle}</p></header>
      <ol key={contentKey}>
        {steps.map(({ tile: Tile, label, detail, tone, caption }) =>
          <li key={label}>
            <div className="auto-tile" data-tone={tone} aria-hidden={!Array.isArray(Tile)}>
              {Array.isArray(Tile)
                ? <>{!["days","min"].includes(Tile[1]) && <span>{Tile[1]}</span>}<b>{Tile[0]}</b>{["days","min"].includes(Tile[1]) && <span>{Tile[1]}</span>}</>
                : <Tile size={22}/>}
            </div>
            <div>{caption && <small>{caption}</small>}
              <strong>{label}</strong><p>{detail}</p>
            </div>
          </li>)}
      </ol>
      {note && <div className="auto-reassurance" data-info={informative}>
        <NoteIcon size={noteSize}/>
        <span>{note}</span>
      </div>}
    </section>
  </Popover>;
}
