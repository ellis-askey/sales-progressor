"use client";

import type { CSSProperties } from "react";
import { AvatarIdentity } from "@/components/ui/AvatarIdentity";
import type { SaleIdentityRole } from "@/components/ui/Avatar";

// The complete authoritative avatar system: canonical colour-coded INITIALS on the
// role-token palette (never the legacy illustrated SVG), a photograph when one
// exists (with the canonical shimmer while it loads and an initials fallback on
// failure), and a neutral fallback for an unknown identity. Solicitors take the
// colour of the party they act for — seller's solicitor → seller family, buyer's
// solicitor → buyer family, an unassociated solicitor → the neutral solicitor
// slate. Colour never carries the role alone: the name + role (and the identity
// popover on focus/open) always say who it is.
type Person = { name: string; role: string; identityRole: SaleIdentityRole; image?: string; note?: string };

// A small inline photo (loads instantly) to show a genuine picture filling the circle.
const PHOTO = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='48' height='48'><rect width='48' height='48' fill='%232E6DB4'/><circle cx='24' cy='19' r='8' fill='white'/><path d='M8 44c0-10 8-15 16-15s16 5 16 15z' fill='white'/></svg>";
// An unreachable URL — demonstrates the canonical shimmer during retries, then the
// initials fallback once the photo is confirmed missing.
const MISSING = "/align-missing-avatar-fixture.png";

export function RoleAvatarSpecimen() {
  const people: Person[] = [
    { name: "Avery Thompson", role: "Estate agent", identityRole: "agent" },
    { name: "Morgan Avery", role: "Sales progressor", identityRole: "progressor" },
    { name: "Robin Field", role: "Seller", identityRole: "seller" },
    { name: "Dina Okonkwo", role: "Seller’s solicitor", identityRole: "seller", note: "seller colour" },
    { name: "Casey Sutton", role: "Buyer", identityRole: "buyer" },
    { name: "Priya Nadal", role: "Buyer’s solicitor", identityRole: "buyer", note: "buyer colour" },
    { name: "Taylor Morgan", role: "Solicitor, no party", identityRole: "solicitor", note: "neutral" },
    { name: "Sam Okafor", role: "Mortgage broker", identityRole: "broker" },
    { name: "Jamie Poole", role: "Buyer with a photo", identityRole: "buyer", image: PHOTO, note: "photo fills the circle" },
    { name: "Dana Reyes", role: "Seller, photo failed", identityRole: "seller", image: MISSING, note: "shimmer → initials" },
    { name: "", role: "Unknown identity", identityRole: "other", note: "neutral fallback" },
  ];
  const cell: CSSProperties = { display: "flex", flexDirection: "column", alignItems: "center", gap: 6, width: 104, textAlign: "center", fontSize: 11, lineHeight: 1.3 };
  return (
    <div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 14 }}>
        {people.map((person, index) => (
          <div key={index} style={cell}>
            <AvatarIdentity people={[person]} size={40} />
            <span>
              <strong style={{ fontWeight: 600 }}>{person.role}</strong>
              {person.note && <><br /><span style={{ color: "var(--agent-text-secondary)" }}>{person.note}</span></>}
            </span>
          </div>
        ))}
      </div>
      {/* Stacked + responsive identity disclosure, unchanged. */}
      <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 16 }}>
        <AvatarIdentity people={people.slice(0, 3)} size={28} />
        <div style={{ width: 240 }}><AvatarIdentity people={people.slice(2, 4)} size={28} responsive /></div>
      </div>
    </div>
  );
}
