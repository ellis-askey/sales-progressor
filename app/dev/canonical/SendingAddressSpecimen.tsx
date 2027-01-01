"use client";

import { useState } from "react";
import { AddressCard } from "@/components/verified-emails/AddressCard";
import { Button } from "@/components/arc/button/button";

export function SendingAddressSpecimen() {
  const [visible, setVisible] = useState(true);
  if (!visible) return <Button variant="secondary" size="sm" onClick={() => setVisible(true)}>Reset example</Button>;
  return <AddressCard example record={{
    id: "example", status: "verified", email: "agent@sample-office.invalid",
    verifiedAt: new Date("2026-12-01T12:00:00Z"), lastUsedAt: null,
    verifiedDomain: {domain:"sample-office.invalid",status:"verified"},
  }} onRevoke={() => setVisible(false)} />;
}
