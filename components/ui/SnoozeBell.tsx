import { BellSimpleZ } from "@phosphor-icons/react";

export function SnoozeBell() {
  return (
    <span className="hw-snooze-bell" aria-hidden>
      <BellSimpleZ size={16} />
      <span className="hw-snooze-trail">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
          <path d="M-1.5 -1.75h3l-3 3.5h3" />
          <path d="M-2 -2.25h4l-4 4.5h4" />
          <path d="M-2.5 -2.75h5l-5 5.5h5" />
        </svg>
      </span>
    </span>
  );
}
