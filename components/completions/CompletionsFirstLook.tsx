import Link from "next/link";
import {
  Plus,
  ListChecks,
  UserCircle,
  Buildings,
  UsersThree,
  Handshake,
} from "@phosphor-icons/react/dist/ssr";
import {
  EmptyStateLayout,
  EmptyStateHero,
  EmptyStateCard,
} from "@/components/agent/empty-state/EmptyState";
// The bottom "Track your setup progress" guide card is built below but hidden
// until its "View all steps" modal exists (logged in docs/active/TODO.md).
const SHOW_SETUP_GUIDE = false;
export function CompletionsFirstLook({
  isBusinessOwner,
  ownerNeedsSale,
}: {
  isBusinessOwner: boolean;
  ownerNeedsSale: boolean;
}) {
  return (
    <EmptyStateLayout
      ghost="completions"
      hero={
        <EmptyStateHero
          title="No completions yet"
          subtext={
            isBusinessOwner
              ? "Once your clients' sales exchange, they'll appear here so you can track them through to completion."
              : "Once a sale exchanges, it'll appear here so you can track it through to completion."
          }
          cta={
            <Link
              href={
                !isBusinessOwner || ownerNeedsSale
                  ? "/agent/transactions/new"
                  : "/agent/clients"
              }
              className="agent-btn agent-btn-primary agent-btn-md"
              style={{ textDecoration: "none" }}
            >
              <Plus size={16} weight="bold" />
              {!isBusinessOwner
                ? "Add your first sale"
                : ownerNeedsSale
                  ? "Add a sale"
                  : "Add your first client"}
            </Link>
          }
        />
      }
      aside={
        isBusinessOwner ? (
          <>
            <EmptyStateCard
              tint="coral"
              icon={<Handshake weight="regular" />}
              title="Add your clients"
              desc="Add the estate agents you work with. Each gets their own login and access to their sales."
              cta={
                <Link
                  href="/agent/clients"
                  className="agent-btn agent-btn-secondary agent-btn-sm"
                >
                  Add a client
                </Link>
              }
            />
            <EmptyStateCard
              tint="blue"
              icon={<UserCircle weight="regular" />}
              title="Complete your profile"
              desc="Add your contact details and photo so buyers and sellers know who they're dealing with."
              cta={
                <Link
                  href="/agent/settings/profile"
                  className="agent-btn agent-btn-secondary agent-btn-sm"
                >
                  Set up profile
                </Link>
              }
            />
          </>
        ) : (
          <>
            <EmptyStateCard
              tint="coral"
              icon={<UserCircle weight="regular" />}
              title="Complete your profile"
              desc="Add your contact details and photo so clients know who they're dealing with."
              cta={
                <Link
                  href="/agent/account/profile"
                  className="agent-btn agent-btn-secondary agent-btn-sm"
                >
                  Set up profile
                </Link>
              }
            />
            <EmptyStateCard
              tint="blue"
              icon={<Buildings weight="regular" />}
              title="Set up your agency"
              desc="Add your branding and contact details to personalise the client experience."
              cta={
                <Link
                  href="/agent/account/profile"
                  className="agent-btn agent-btn-secondary agent-btn-sm"
                >
                  Set up branding
                </Link>
              }
            />
            <EmptyStateCard
              tint="green"
              icon={<UsersThree weight="regular" />}
              title="Invite your team"
              desc="Give your negotiators access so they're ready when your first sales come in."
              cta={
                <Link
                  href="/agent/account/team"
                  className="agent-btn agent-btn-secondary agent-btn-sm"
                >
                  Invite team
                </Link>
              }
            />
          </>
        )
      }
      footer={
        SHOW_SETUP_GUIDE && (
          <div
            className="agent-glass"
            style={{
              padding: "18px 20px",
              borderRadius: "var(--agent-radius-lg)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 16,
            }}
          >
            <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
              <span
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: "50%",
                  background: "rgba(var(--agent-coral-rgb), 0.12)",
                  color: "var(--agent-coral-deep)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <ListChecks size={20} weight="regular" />
              </span>
              <div>
                <p
                  style={{
                    margin: "0 0 3px",
                    fontSize: 15,
                    fontWeight: 500,
                    lineHeight: 1.35,
                    color: "var(--agent-text-primary)",
                  }}
                >
                  Track your setup progress
                </p>
                <p
                  style={{
                    margin: 0,
                    fontSize: 13,
                    color: "var(--agent-text-secondary)",
                    lineHeight: 1.5,
                  }}
                >
                  Follow the Getting started guide to make sure you&apos;re
                  ready to go.
                </p>
              </div>
            </div>
            {/* TODO: opens the "View all steps" modal (see docs/active/TODO.md). */}
            <button
              type="button"
              className="agent-btn agent-btn-secondary agent-btn-sm"
              style={{ gap: 8, flexShrink: 0 }}
            >
              <ListChecks size={14} weight="bold" />
              View all steps
            </button>
          </div>
        )
      }
    />
  );
}
