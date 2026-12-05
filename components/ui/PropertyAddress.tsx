import { splitPropertyAddress } from "@/lib/utils";

// Canonical two-line property identity — the Reminders baseline, made universal.
// Street line on top (14/500/primary, coral on hover when inside an .agent-link),
// town + postcode beneath (11/secondary, 2px gap). This is THE address block for
// cards and rows across the app; don't hand-roll the two lines again.
//
//   <PropertyAddress address={tx.propertyAddress} />            // splits internally
//   <PropertyAddress line={line} location={loc} />             // pre-split
//
// size: "md" (14px street, default) matches Reminders; "sm" (13px) for dense
// cards (e.g. the pipeline kanban) where 14 is too big — the town stays 11 so
// the hierarchy reads the same everywhere.

export function PropertyAddress({
  address,
  line,
  location,
  size = "md",
  streetClassName,
  sensitive = false,
}: {
  /** Full address — split with the canonical helper (last two parts = town). */
  address?: string;
  /** Or pass the street line directly (when the caller already split it). */
  line?: string;
  /** Town/postcode line (used with `line`). */
  location?: string;
  size?: "md" | "sm";
  /** Extra class on the street line (rarely needed). */
  streetClassName?: string;
  /** Marks both lines data-sensitive for the privacy blur. */
  sensitive?: boolean;
}) {
  const sp = address != null ? splitPropertyAddress(address) : { line: line ?? "", location: location ?? "" };
  const streetSize = size === "sm" ? 13 : 14;
  const sens = sensitive ? { "data-sensitive": "true" } : {};
  return (
    <span style={{ display: "block", minWidth: 0 }}>
      <span
        {...sens}
        className={["addr-street", streetClassName].filter(Boolean).join(" ")}
        style={{
          display: "block",
          fontSize: streetSize,
          fontWeight: 500,
          lineHeight: 1.35,
          color: "var(--agent-text-primary)",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {sp.line}
      </span>
      {sp.location && (
        <span
          {...sens}
          style={{
            display: "block",
            margin: "2px 0 0",
            fontSize: 11,
            color: "var(--agent-text-secondary)",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {sp.location}
        </span>
      )}
    </span>
  );
}
