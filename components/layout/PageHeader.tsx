import type React from "react";

export function PageHeader({
  title,
  subtitle,
  eyebrow,
  lede,
  children,
}: {
  title: React.ReactNode;
  // Accepted for call-site compatibility but no longer rendered — page-level
  // subtitles are removed by default to keep the header consistent across pages.
  // Essential guidance lives beside its action or inside the content below.
  subtitle?: React.ReactNode;
  // Opt-in canonical three-part hierarchy (additive — existing title-only consumers
  // are unchanged): a smaller CONTEXTUAL line above the title (e.g. a greeting), and
  // a concise supporting LEDE below it. Used by the Hub.
  eyebrow?: React.ReactNode;
  lede?: React.ReactNode;
  children?: React.ReactNode;
}) {
  void subtitle;
  return (
    <div className="agent-page-header">
      <div className="agent-page-header-text">
        {eyebrow != null && (
          <div style={{ fontSize: "var(--agent-text-body-sm)", fontWeight: 500, color: "var(--agent-text-secondary)", lineHeight: 1.3, marginBottom: 2 }}>
            {eyebrow}
          </div>
        )}
        <h1 style={{
          margin: 0, fontSize: "var(--agent-text-h2)", fontWeight: 600,
          color: "var(--agent-text-primary)", letterSpacing: "-0.02em", lineHeight: 1.2,
        }}>
          {title}
        </h1>
        {lede != null && (
          <p style={{ margin: "3px 0 0", fontSize: "var(--agent-text-body-sm)", color: "var(--agent-text-secondary)", lineHeight: 1.45, maxWidth: "60ch" }}>
            {lede}
          </p>
        )}
      </div>
      {children && (
        <div className="agent-page-header-actions">
          {children}
        </div>
      )}
    </div>
  );
}
