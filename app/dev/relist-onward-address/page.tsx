"use client";

/**
 * THROWAWAY /dev prototype (Law 22).
 * Purpose: proposed redesign of the relist modal's "Buyer's related sale" (onward)
 *   capture — canonical RadioGroup (arc, sliding-coral) for the choice, then the
 *   SAME Property / Agency / Agent capture as the Add-node-to-chain form
 *   (AddNodeDrawer), so an onward sale is never invited without an address.
 *   Reuses the real canonical components (RadioGroup, AddressFields,
 *   FormSectionHeader, LabelInput) so it renders exactly as it would ship.
 * Deletion trigger: delete once the onward-address redesign ships (or is dropped).
 *   Not linked from anywhere; search-only.
 */

import { useState } from "react";
import { House, Buildings, User } from "@phosphor-icons/react";
import { RadioGroup } from "@/components/arc/radio-group/radio-group";
import { AddressFields } from "@/components/transactions-v2/form/AddressFields";
import { FormSectionHeader } from "@/components/ui/FormSectionHeader";
import { LabelInput } from "@/components/ui/LabelInput";
import { NoChainSetupCard } from "@/components/chain/NoChainSetupCard";
import type { NoChainSale } from "@/lib/services/chains";

const CORAL = "#FF6B4A";

// Mock of the hub "Needs chain setup" card a "Don't know yet" choice creates today.
const MOCK_PENDING_SALE: NoChainSale = {
  transactionId: "demo",
  address: "12 Chapel Street, Rowhedge, CO5 7JS",
  status: "active",
  createdAt: "2026-12-03T15:36:57.614Z",
  photoUrl: null,
  agencyName: "Key to Completion",
  buyerPosition: null,
  noChainRequired: false,
  noChainConfirmedAt: null,
  resurfaced: false,
  awaitingClientOnward: false,
  chainSetupPending: true,
  search: "",
};

export default function Page() {
  const [related, setRelated] = useState("yes");

  const [street, setStreet] = useState("");
  const [city, setCity] = useState("");
  const [postcode, setPostcode] = useState("");
  const [agency, setAgency] = useState("");
  const [agentName, setAgentName] = useState("");
  const [agentEmail, setAgentEmail] = useState("");
  const [agentPhone, setAgentPhone] = useState("");

  // Dedup demonstrator — flip to see the "they already have this file" path.
  const [simMatch, setSimMatch] = useState(false);
  const emailFilled = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(agentEmail.trim());
  const showMatch = simMatch && emailFilled;

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", padding: "48px 20px", gap: 20 }}>
      <div style={{ maxWidth: 480, width: "100%" }}>
        <h1 style={{ fontSize: 20, fontWeight: 650, color: "var(--agent-text-primary)" }}>
          Buyer&rsquo;s related sale
        </h1>
        <p style={{ fontSize: 13.5, color: "var(--agent-text-secondary)", marginTop: 6, lineHeight: 1.5 }}>
          Proposed redesign. Canonical radio for the choice, then the same Property /
          Agency / Agent capture as adding any chain node, so a related sale can never
          be invited without an address.
        </p>
      </div>

      {/* Elevated card — the relist modal body surface */}
      <div
        style={{
          maxWidth: 480,
          width: "100%",
          background: "var(--agent-surface-elevated)",
          borderRadius: 16,
          border: "0.5px solid var(--agent-border-default)",
          boxShadow: "var(--agent-shadow-lg, 0 12px 40px rgba(15,26,46,0.12))",
          padding: 22,
        }}
      >
        <RadioGroup
          label="Does the buyer have a related sale?"
          value={related}
          onValueChange={setRelated}
          options={[
            { value: "yes", label: "Yes, the buyer has a related sale", description: "We'll add it to the chain and invite their agent." },
            { value: "none", label: "No, first-time buyer or cash buyer", description: "Chain ends below us. Nothing to attach." },
            { value: "unknown", label: "Don't know yet", description: "We'll keep a reminder on your hub until it's set up." },
          ]}
        />

        {related === "yes" && (
          <div className="agent-reveal-in" style={{ marginTop: 20, ["--lbi-top" as string]: "0px" }}>
            {/* Property */}
            <section className="pb-5">
              <FormSectionHeader icon={<House size={22} />} title="Property" />
              <AddressFields
                hideHeading
                required
                streetAddress={street}
                city={city}
                postcode={postcode}
                onStreetAddressChange={setStreet}
                onCityChange={setCity}
                onPostcodeChange={setPostcode}
              />
            </section>

            {/* Agency */}
            <section className="py-5" style={{ borderTop: "0.5px solid var(--agent-border-default)" }}>
              <FormSectionHeader icon={<Buildings size={22} />} title="Agency" />
              <LabelInput
                field="agency"
                label="Agency name *"
                type="text"
                accent={CORAL}
                fullWidth
                maxLength={100}
                value={agency}
                onChange={(e) => setAgency(e.target.value)}
              />
            </section>

            {/* Agent contact */}
            <section className="py-5" style={{ borderTop: "0.5px solid var(--agent-border-default)" }}>
              <FormSectionHeader
                icon={<User size={22} />}
                title="Agent contact"
                note="optional"
                description="Add their details to invite them to follow the sale."
              />
              <div className="space-y-4">
                <LabelInput
                  field="agentName"
                  label="Agent name"
                  type="text"
                  accent={CORAL}
                  fullWidth
                  maxLength={100}
                  value={agentName}
                  onChange={(e) => setAgentName(e.target.value)}
                />
                <div className="grid grid-cols-2 gap-3">
                  <LabelInput
                    field="agentEmail"
                    label="Agent email"
                    type="email"
                    accent={CORAL}
                    fullWidth
                    minBoxWidth={120}
                    value={agentEmail}
                    onChange={(e) => setAgentEmail(e.target.value)}
                  />
                  <LabelInput
                    field="agentPhone"
                    label="Contact number"
                    type="tel"
                    accent={CORAL}
                    fullWidth
                    minBoxWidth={120}
                    value={agentPhone}
                    onChange={(e) => setAgentPhone(e.target.value)}
                  />
                </div>
              </div>
            </section>

            {/* Dedup: they may already have this sale as a file */}
            {showMatch && (
              <div
                className="agent-reveal-in"
                style={{
                  marginTop: 2,
                  padding: "12px 14px",
                  borderRadius: 12,
                  border: "1px solid rgba(255,107,74,0.30)",
                  background: "rgba(255,107,74,0.07)",
                }}
              >
                <p style={{ fontSize: 13, fontWeight: 600, color: "var(--agent-coral-deep, #E5502E)" }}>
                  This agent already has a sale at {[street, city, postcode].map((s) => s.trim()).filter(Boolean).join(", ") || "this address"}
                </p>
                <p style={{ fontSize: 12.5, color: "var(--agent-text-secondary)", marginTop: 4, lineHeight: 1.5 }}>
                  Once the agent claims the sale, we&rsquo;ll add it to your chain straight away.
                </p>
              </div>
            )}
          </div>
        )}

        {related === "unknown" && (
          <div className="agent-reveal-in" style={{ marginTop: 20 }}>
            <div
              style={{
                padding: "12px 14px",
                borderRadius: 12,
                border: "0.5px solid var(--agent-border-default)",
                background: "var(--agent-surface-subtle, rgba(15,23,42,0.03))",
              }}
            >
              <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: "var(--agent-text-primary)" }}>
                Needs chain setup
              </p>
              <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "var(--agent-text-secondary)", lineHeight: 1.5 }}>
                Find this sale on the Chains page under Needs chain setup until you set up the chain
                or mark it as No chain.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* The real NoChainSetupCard at a realistic Chains-page width (>540px), so the
          buttons sit BESIDE the address. Shrink the window under ~540px to see them
          drop full-width below (the mobile/drawer case). */}
      {related === "unknown" && (
        <div style={{ width: "100%", maxWidth: 640 }}>
          <p style={{ fontSize: 11.5, color: "var(--agent-text-muted)", marginBottom: 8 }}>
            The card on the Chains page (buttons beside the address; narrow the window to see them
            stack full-width below):
          </p>
          <NoChainSetupCard
            sale={MOCK_PENDING_SALE}
            currentUserId="demo"
            currentUserRole="director"
            showAgency={false}
            onConfirmNoChain={() => {}}
            onUndoNoChain={() => {}}
          />
        </div>
      )}

      {/* Dedup demonstrator control */}
      {related === "yes" && (
        <label style={{ maxWidth: 480, width: "100%", display: "flex", gap: 10, alignItems: "flex-start", fontSize: 12.5, color: "var(--agent-text-secondary)", cursor: "pointer" }}>
          <input type="checkbox" checked={simMatch} onChange={(e) => setSimMatch(e.target.checked)} style={{ marginTop: 2, accentColor: CORAL }} />
          <span>
            <strong style={{ color: "var(--agent-text-primary)" }}>Simulate:</strong> this agent already
            has the sale on Sales Progressor (fill in an agent email above to see the link-not-duplicate path).
          </span>
        </label>
      )}
    </div>
  );
}
