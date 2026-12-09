import type { ReactNode } from "react";
import "./activity-event-content.css";

/** Content slots for an actor-led activity row. The host owns list semantics and motion. */
export function ActivityEventContent({
  marker, actor, description, meta, actions, dateTime, timeLabel, timeTitle,
}: {
  marker: ReactNode;
  actor?: string | null;
  description: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  dateTime: string;
  timeLabel: string;
  timeTitle?: string;
}) {
  const hasHeading = !!(actor || meta);
  return <>
    <span>{marker}</span>
    <div className="activity-event-body" data-heading={hasHeading || undefined} data-actions={!!actions || undefined}>
      {hasHeading && <div className="activity-event-heading">
        {actor && <div className="activity-event-actor">{actor}</div>}
        {meta && <div className="activity-event-meta">{meta}</div>}
      </div>}
      <time className="activity-event-time" dateTime={dateTime} title={timeTitle}>{timeLabel}</time>
      <div className="activity-event-description">{description}</div>
      {actions && <div className="activity-event-actions">{actions}</div>}
    </div>
  </>;
}
