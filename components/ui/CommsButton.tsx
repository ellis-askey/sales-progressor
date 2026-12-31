import type { ReactNode } from "react";
import dynamic from "next/dynamic";
import css from "./CommsButton.module.css";

// The original contact and solicitor rows don't need the glass engine.
const GlassLayer = dynamic(() => import("@/components/futureglass/liquid-glass/glass-layer"));

// Labeled comms action button (Call / WhatsApp / Email). Renders an <a> when a
// href is given, a disabled <button> otherwise. Shared by the Contacts card and
// the Solicitors card so both lay out identically. Extracted from
// ContactsSection, 2026-08-10.
export function CommsButton({
  href,
  label,
  icon,
  disabled,
  title,
  // compact = icon-only pill (no label, no min-width). Additive; the default
  // labelled button is unchanged, so the Solicitors card is unaffected. Used by
  // the Contacts roster rows where space is tight. Title still carries the
  // action name for hover/screen-readers.
  compact = false,
  glass = false,
  menuOpen,
  // In-app action instead of a link (e.g. open the email composer). When given,
  // renders a <button> rather than an <a>. href still wins for tel:/mailto: etc.
  onClick,
}: {
  href?: string;
  label: string;
  icon: ReactNode;
  disabled?: boolean;
  title?: string;
  compact?: boolean;
  /** Opt in to the circular Future Glass action in compact rows. */
  glass?: boolean;
  /** Popover owns activation for a menu trigger. */
  menuOpen?: boolean;
  onClick?: () => void;
}) {
  if (compact && glass) {
    const inactive = disabled || (!href && !onClick && menuOpen === undefined);
    const props = {
      className: "hw-icbtn hw-action-circle " + css.action,
      "aria-label": label,
      title,
    };
    const content = (
      <>
        {!inactive && (
          <span className={css.lens} aria-hidden="true" data-glass-host="">
            <GlassLayer material="clear" trigger="button, a" backdrop=".people-item, .fg-surface"
              except=".people-row-actions" pull={false} />
          </span>
        )}
        {icon}
      </>
    );
    if (href && !inactive) return <a {...props} href={href}>{content}</a>;
    return (
      <button {...props} type="button" disabled={inactive} onClick={onClick}
        aria-haspopup={menuOpen === undefined ? undefined : "menu"} aria-expanded={menuOpen}>
        {content}
      </button>
    );
  }
  const style: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    fontSize: 12,
    fontWeight: 500,
    color: disabled ? "var(--agent-text-muted)" : "var(--agent-text-secondary)",
    padding: compact ? "7px 9px" : "7px 12px",
    borderRadius: 8,
    border: "0.5px solid var(--agent-border-default)",
    background: "var(--agent-surface-elevated)",
    textDecoration: "none",
    // Shrink-tolerant (audit A7): the old minWidth 88 made three labelled
    // buttons overflow any card under ~300px. No live consumer uses the
    // labelled variant today (all pass compact), so this is future-proofing.
    minWidth: compact ? undefined : 0,
    cursor: disabled ? "not-allowed" : "pointer",
    opacity: disabled ? 0.5 : 1,
  };
  const labelStyle: React.CSSProperties = { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };
  if (disabled || (!href && !onClick)) {
    return (
      <button type="button" disabled title={title ?? label} aria-label={label} style={style}>
        {icon}
        {!compact && <span style={labelStyle}>{label}</span>}
      </button>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} title={title ?? label} aria-label={label} className="agent-chip-hover" style={style}>
        {icon}
        {!compact && <span style={labelStyle}>{label}</span>}
      </button>
    );
  }
  return (
    <a
      href={href}
      title={title ?? label}
      aria-label={label}
      className="agent-chip-hover"
      style={style}
    >
      {icon}
      {!compact && <span style={labelStyle}>{label}</span>}
    </a>
  );
}
