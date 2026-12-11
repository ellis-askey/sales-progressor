"use client";

import { AvatarIdentity } from "@/components/ui/AvatarIdentity";
import type { SaleIdentityRole } from "@/components/ui/Avatar";

export function RoleAvatarSpecimen() {
  const roles: { name: string; role: string; identityRole: SaleIdentityRole; image?: string }[] = [
    { name: "Avery Thompson", role: "Estate agent", identityRole: "agent" },
    { name: "Morgan Avery", role: "Sales progressor", identityRole: "progressor" },
    { name: "Taylor Morgan", role: "Solicitor", identityRole: "solicitor", image: "/align-missing-avatar-fixture.png" },
    { name: "Casey Sutton", role: "Buyer", identityRole: "buyer" },
    { name: "Robin Field", role: "Seller", identityRole: "seller" },
    { name: "Sam Okafor", role: "Mortgage broker", identityRole: "broker" },
    { name: "", role: "Unknown role", identityRole: "other" },
  ];
  return <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
    {roles.map(person => <AvatarIdentity key={person.identityRole} people={[person]} />)}
    <AvatarIdentity people={roles.slice(0, 3)} />
    <div style={{ width: 240 }}><AvatarIdentity people={roles.slice(0, 2)} responsive /></div>
  </div>;
}
