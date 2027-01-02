import type { ReactNode } from "react";
import Link from "next/link";
import { P, PortalPill } from "./portal-ui";
import { PortalGlassCard } from "./PortalGlassCard";
import { stripCommsLinksSilent } from "@/lib/utils/strip-comms-links";

type UpdatesProps = { children: ReactNode; newCount: number } & (
  { href: string; onSeeAll?: never } | { onSeeAll: () => void; href?: never }
);

export function PortalLatestUpdates({ children, newCount, href, onSeeAll }: UpdatesProps) {
  const link = { className: "text-[13px] font-semibold", style: { color: P.accent } };
  return (
    <PortalGlassCard glassId="latest-updates" label="Latest updates" className="overflow-hidden">
      <div
        className="flex items-center justify-between px-5 py-4"
        style={{ borderBottom: `1px solid ${P.border}` }}
      >
        <div className="flex items-center gap-2">
          <p className="text-[13px] font-bold" style={{ color: P.textPrimary }}>
            Latest updates
          </p>
          {newCount > 0 && <PortalPill tone="coral">{newCount} new</PortalPill>}
        </div>
        {href ? (
          <Link href={href} {...link}>
            See all
          </Link>
        ) : (
          <button type="button" onClick={onSeeAll} {...link}>
            See all
          </button>
        )}
      </div>
      {children}
    </PortalGlassCard>
  );
}

export function PortalUpdateRow({
  children,
  last,
  unread,
}: {
  children: ReactNode;
  last: boolean;
  unread: boolean;
}) {
  return (
    <div
      className="px-5 py-4 flex items-start gap-3"
      style={{ borderBottom: last ? undefined : `1px solid ${P.border}` }}
    >
      {unread && (
        <span
          className="w-2 h-2 rounded-full flex-shrink-0 mt-2"
          style={{ background: P.primary }}
          aria-label="New"
          title="New"
        />
      )}
      {children}
    </div>
  );
}

export function PortalUpdateMessage({ content, createdAt }: { content: string; createdAt: string | Date }) {
  return (
    <div className="flex-1 min-w-0">
      <p className="text-[14px] leading-relaxed whitespace-pre-line" style={{ color: P.textPrimary }}>
        {stripCommsLinksSilent(content)}
      </p>
      <p className="text-[12px] mt-1.5" style={{ color: P.textMuted }}>
        {new Date(createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
      </p>
    </div>
  );
}
