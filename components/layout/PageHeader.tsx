import type React from "react";

export function PageHeader({
  title,
  subtitle,
  children,
}: {
  title: React.ReactNode;
  // Accepted for call-site compatibility but no longer rendered — page-level
  // subtitles are removed by default to keep the header consistent across pages.
  // Essential guidance lives beside its action or inside the content below.
  subtitle?: React.ReactNode;
  children?: React.ReactNode;
}) {
  void subtitle;
  return (
    <div className="agent-page-header">
      <div className="agent-page-header-text">
        <h1 style={{
          margin: 0, fontSize: "var(--agent-text-h2)", fontWeight: 600,
          color: "var(--agent-text-primary)", letterSpacing: "-0.02em", lineHeight: 1.2,
        }}>
          {title}
        </h1>
      </div>
      {children && (
        <div className="agent-page-header-actions">
          {children}
        </div>
      )}
    </div>
  );
}
