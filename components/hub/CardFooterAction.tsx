"use client";

import Link from "next/link";
import type { CSSProperties, MouseEvent, ReactNode } from "react";
import { LinkArrow } from "@/components/ui/LinkArrow";

// Canonical hub-card footer action — the centred "All reminders →" row at the
// bottom of the reminders card (AttentionCard), lifted out so every hub card's
// "see all" / "show more" footer matches it exactly: a flex-centred row, the
// shared LinkArrow caret (nudges on hover via .agent-arrow-i), and a hairline
// top border. Renders a next/link <Link> when `href` is set, otherwise a reset
// <button> for the in-card "Show all (N)" expanders. The arrow is appended
// automatically, so callers pass only the label.

const base: CSSProperties = {
  display: "flex",
  width: "100%",
  alignItems: "center",
  justifyContent: "center",
  gap: 4,
  padding: "10px 20px",
  fontSize: 12,
  fontWeight: 600,
  borderTop: "0.5px solid var(--agent-border-subtle)",
  textDecoration: "none",
};

export function CardFooterAction({
  href,
  onClick,
  className = "agent-link",
  children,
}: {
  href?: string;
  onClick?: (e: MouseEvent) => void;
  className?: string;
  children: ReactNode;
}) {
  const inner = (
    <>
      {children}
      <LinkArrow />
    </>
  );

  if (href) {
    return (
      <Link href={href} className={className} style={base} onClick={onClick}>
        {inner}
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={className}
      style={{ ...base, background: "transparent", border: "none", borderTop: base.borderTop, cursor: "pointer", fontFamily: "inherit" }}
    >
      {inner}
    </button>
  );
}
