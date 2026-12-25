"use client";

// Preferred partners can be managed here until sales populate the directory.
import { useState, useRef, useCallback } from "react";
import Link from "next/link";
import { Plus, Check, PencilSimple, Trash } from "@phosphor-icons/react";
import {
  EmptyStateLayout,
  EmptyStateHero,
} from "@/components/agent/empty-state/EmptyState";
import "./partner-setup.css";
import { ExampleTabs } from "../first-look/ExampleTabs";
import { useNotice } from "../first-look/shared";
import {
  BrokerForm,
  type PreferredBroker,
} from "@/components/agent/PreferredBrokerSettings";
import {
  AddSolicitorForm,
  type AddedSolicitor,
} from "@/components/agent/partners/AddSolicitorForm";
import type { FeeVatTreatment } from "@prisma/client";
import { removePreferredBrokerAction } from "@/app/actions/brokers";
import { removeRecommendedSolicitorAction } from "@/app/actions/solicitors";

type RecommendedFirm = {
  firmId: string;
  firmName: string;
  defaultReferralFeePence: number | null;
  defaultReferralFeeVat: FeeVatTreatment;
};
type AllFirm = { id: string; name: string };
function PartnerRow({
  name,
  busy,
  edit,
  remove,
}: {
  name: string;
  busy: boolean;
  edit: () => void;
  remove: () => void;
}) {
  return (
    <div className="partner-saved" aria-busy={busy}>
      <Check size={15} weight="bold" aria-hidden />
      <span>{name}</span>
      <button
        type="button"
        aria-label={`Edit ${name}`}
        disabled={busy}
        onClick={edit}
      >
        <PencilSimple size={15} />
      </button>
      <button
        type="button"
        aria-label={`Remove ${name}`}
        disabled={busy}
        onClick={remove}
      >
        <Trash size={15} />
      </button>
    </div>
  );
}

export function PartnersEmptyState({
  initialBroker,
  initialRecommended,
  allFirms,
  canCreateSale,
  preview = false,
  failOnce = false,
}: {
  initialBroker: PreferredBroker | null;
  initialRecommended: RecommendedFirm[];
  allFirms: AllFirm[];
  canCreateSale: boolean;
  preview?: boolean;
  failOnce?: boolean;
}) {
  const [broker, setBroker] = useState<PreferredBroker | null>(initialBroker);
  const [recommended, setRecommended] =
    useState<RecommendedFirm[]>(initialRecommended);

  const [tab, select] = useState(0),
    [editing, edit] = useState(false),
    [firm, choose] = useState<RecommendedFirm | null | undefined>(undefined);
  const [busy, setBusy] = useState(false),
    [error, warn] = useState("");
  const failed = useRef(false);
  const notice = useNotice();
  const simulate = useCallback(async () => {
    await new Promise((r) => setTimeout(r, 450));
    if (failOnce && !failed.current) {
      failed.current = true;
      throw Error("Simulated failure");
    }
  }, [failOnce]);
  const demo = preview ? simulate : undefined;
  async function remove(id?: string) {
    setBusy(true);
    warn("");
    try {
      if (preview) await simulate();
      else if (id) await removeRecommendedSolicitorAction(id);
      else await removePreferredBrokerAction();
      if (id) setRecommended((list) => list.filter((r) => r.firmId !== id));
      else setBroker(null);
      notice(id ? "Firm removed" : "Broker removed");
    } catch {
      warn("Couldn’t remove this partner. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <EmptyStateLayout
      ghost="partners"
      hero={
        <EmptyStateHero
          title="Set up the partners you work with"
          subtext="Save your preferred firms and referral fees. Other solicitors and brokers appear here as you add sales."
          cta={
            canCreateSale ? (
              <Link
                href="/agent/transactions/new"
                className="agent-btn agent-btn-secondary agent-btn-md"
              >
                Add your first sale
              </Link>
            ) : undefined
          }
        />
      }
      aside={
        <section
          className="est-inline partner-setup"
          aria-label="Preferred partners"
        >
          <h2>Your preferred partners</h2>
          <ExampleTabs
            name="Partner type"
            labels={["Mortgage broker", "Solicitor firms"]}
            value={tab}
            on={select}
          />
          {error && <p role="alert">{error}</p>}
          <div hidden={tab !== 0} className="partner-pane">
            {broker && !editing ? (
              <PartnerRow
                name={broker.firmName}
                busy={busy}
                edit={() => edit(true)}
                remove={() => remove()}
              />
            ) : (
              <BrokerForm
                inline
                simulate={demo}
                initial={broker}
                isEdit={!!broker}
                onCancel={broker ? () => edit(false) : undefined}
                onSaved={(b) => {
                  setBroker(b);
                  edit(false);
                  notice("Mortgage broker saved");
                }}
              />
            )}
          </div>
          <div hidden={tab !== 1} className="partner-pane">
            {recommended.length > 0 && firm === undefined ? (
              <>
                {recommended.map((r) => (
                  <PartnerRow
                    key={r.firmId}
                    name={r.firmName}
                    busy={busy}
                    edit={() => choose(r)}
                    remove={() => remove(r.firmId)}
                  />
                ))}
                <button
                  className="partner-add"
                  disabled={busy}
                  onClick={() => choose(null)}
                >
                  <Plus size={15} />
                  Add another firm
                </button>
              </>
            ) : (
              <AddSolicitorForm
                inline
                simulate={demo}
                allFirms={allFirms}
                excludeFirmIds={recommended
                  .map((r) => r.firmId)
                  .filter((id) => id !== firm?.firmId)}
                initialFirm={
                  firm ? { id: firm.firmId, name: firm.firmName } : undefined
                }
                initialFee={firm?.defaultReferralFeePence}
                initialVat={firm?.defaultReferralFeeVat}
                isEdit={!!firm}
                onCancel={
                  recommended.length ? () => choose(undefined) : undefined
                }
                onAdded={(f: AddedSolicitor) => {
                  setRecommended((list) =>
                    list.some((r) => r.firmId === f.firmId)
                      ? list.map((r) => (r.firmId === f.firmId ? f : r))
                      : [...list, f],
                  );
                  choose(undefined);
                  notice("Solicitor firm saved");
                }}
              />
            )}
          </div>
        </section>
      }
    />
  );
}
