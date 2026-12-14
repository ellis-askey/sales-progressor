"use client";

import { useEffect, useState } from "react";
import {
  createCustomerAccountAction,
  getProvisioningPreviewAction,
  getCustomerLifecycleAction,
  reissueInvitationAction,
} from "@/app/actions/customer-provisioning";
import type {
  CustomerKind,
  CustomerLifecycle,
  CustomerLifecycleDetail,
  CustomerInvitationState,
  ProvisioningPreview,
} from "@/lib/command/customer-provisioning";

// Command Centre → create and prepare a customer account (Batch 8B). One shared
// panel, used in two places: the prospect drawer (prefilled from the prospect,
// with attribution) and the agencies workspace "New customer account" modal
// (blank). Flow: details → conflict preview → explicit create → invitation
// state with reissue. When `existing` is given the panel instead shows the live
// lifecycle for an already-linked customer. CC dark utilitarian styling.

const inputCls =
  "w-full text-xs bg-[#0a0a0a] border border-[#262626] rounded px-2.5 py-1.5 text-neutral-200 placeholder:text-neutral-600 focus:outline-none focus:border-[#2563eb]";

const LIFECYCLE_CHIP: Record<CustomerLifecycle, { label: string; cls: string }> = {
  provisioned: { label: "Provisioned", cls: "text-neutral-400 bg-neutral-800/60 border-neutral-700" },
  invitation_pending: { label: "Invitation pending", cls: "text-amber-400 bg-amber-950/50 border-amber-900" },
  invitation_expired: { label: "Invitation expired", cls: "text-red-400 bg-red-950/40 border-red-900" },
  activated: { label: "Activated", cls: "text-emerald-400 bg-emerald-950/50 border-emerald-900" },
  operational: { label: "Operational", cls: "text-blue-300 bg-blue-950/50 border-blue-900" },
};

export function CustomerLifecycleChip({ lifecycle }: { lifecycle: CustomerLifecycle }) {
  const c = LIFECYCLE_CHIP[lifecycle];
  return (
    <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full border whitespace-nowrap ${c.cls}`}>
      {c.label}
    </span>
  );
}

const fmtDay = (d: Date | string | null) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "2-digit" }) : "—";

function InvitationStateLine({ email, invitation }: { email: string; invitation: CustomerInvitationState }) {
  return (
    <div className="space-y-1">
      {invitation.emailSent ? (
        <p className="text-xs text-neutral-300">
          Invitation emailed to <span className="text-neutral-100">{email}</span>. The set-password link expires {fmtDay(invitation.expiresAt)}.
        </p>
      ) : (
        <p className="text-xs text-amber-400">
          The account is ready and the set-password link is live (expires {fmtDay(invitation.expiresAt)}), but the invitation email could not be sent
          {invitation.sendError ? ` (${invitation.sendError})` : ""}. Reissue it to try again.
        </p>
      )}
    </div>
  );
}

// ─── Lifecycle view (existing customer) ──────────────────────────────────────

export function CustomerLifecyclePanel({ kind, orgId }: { kind: CustomerKind; orgId: string }) {
  const [detail, setDetail] = useState<CustomerLifecycleDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [reissuing, setReissuing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      setDetail(await getCustomerLifecycleAction({ kind, orgId }));
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, orgId]);

  async function reissue() {
    setReissuing(true);
    setNotice(null);
    setError(null);
    const r = await reissueInvitationAction({ kind, orgId });
    setReissuing(false);
    if (r.ok) {
      setNotice(
        r.invitation.emailSent
          ? `New invitation sent to ${r.email}. The previous link no longer works.`
          : `A new set-password link was issued for ${r.email} and the previous link no longer works, but the email could not be sent${r.invitation.sendError ? ` (${r.invitation.sendError})` : ""}.`,
      );
      load();
    } else {
      setError(r.error);
    }
  }

  if (loading) return <p className="text-[11px] text-neutral-600">Loading account status…</p>;
  if (!detail) return <p className="text-xs text-red-400">This customer account wasn&rsquo;t found.</p>;

  const canReissue = !detail.holder?.hasPassword && !!detail.holder;
  return (
    <div className="space-y-2.5" data-testid="customer-lifecycle">
      <div className="flex items-center gap-2 flex-wrap">
        <CustomerLifecycleChip lifecycle={detail.lifecycle} />
        <span className="text-xs text-neutral-300">{detail.orgName}</span>
        <span className="text-[10px] text-neutral-600">{kind === "agency" ? "Estate agency" : "Progression business"}</span>
      </div>
      {detail.holder ? (
        <p className="text-[11px] text-neutral-500">
          Account holder: <span className="text-neutral-300">{detail.holder.name}</span> · {detail.holder.email}
          {detail.lifecycle === "invitation_pending" && <> · link expires {fmtDay(detail.invitationExpiresAt)}</>}
          {detail.lifecycle === "operational" && <> · {detail.transactions} sale{detail.transactions === 1 ? "" : "s"} on the platform</>}
        </p>
      ) : (
        <p className="text-[11px] text-neutral-500">No account holder is attached to this customer yet.</p>
      )}
      {notice && <p className="text-[11px] text-emerald-400">{notice}</p>}
      {error && <p className="text-xs text-red-400">{error}</p>}
      {canReissue && (
        <button
          onClick={reissue}
          disabled={reissuing}
          className="text-xs px-2.5 py-1 rounded-md bg-blue-950 text-blue-300 border border-blue-900 hover:bg-blue-900 transition-colors disabled:opacity-40"
        >
          {reissuing ? "Reissuing…" : "Reissue invitation"}
        </button>
      )}
    </div>
  );
}

// ─── Creation flow ───────────────────────────────────────────────────────────

type CreatedState = {
  kind: CustomerKind;
  orgId: string;
  email: string;
  lifecycle: CustomerLifecycle;
  invitation: CustomerInvitationState;
  warning: string | null;
};

export function CreateCustomerAccount({
  prefill,
  prospectId,
  onCreated,
}: {
  prefill?: { orgName?: string; directorName?: string; directorEmail?: string };
  prospectId?: string;
  onCreated?: () => void;
}) {
  const [kind, setKind] = useState<CustomerKind>("agency");
  const [orgName, setOrgName] = useState(prefill?.orgName ?? "");
  const [directorName, setDirectorName] = useState(prefill?.directorName ?? "");
  const [directorEmail, setDirectorEmail] = useState(prefill?.directorEmail ?? "");

  const [preview, setPreview] = useState<ProvisioningPreview | null>(null);
  const [duplicateOk, setDuplicateOk] = useState(false);
  const [checking, setChecking] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedState | null>(null);
  const [reissuing, setReissuing] = useState(false);
  const [reissueNote, setReissueNote] = useState<string | null>(null);

  const formComplete = orgName.trim().length > 0 && directorName.trim().length > 0 && directorEmail.trim().length > 0;

  async function check() {
    setChecking(true);
    setError(null);
    setPreview(null);
    setDuplicateOk(false);
    try {
      setPreview(await getProvisioningPreviewAction({ orgName, directorEmail }));
    } catch {
      setError("The conflict check didn't complete. Try again.");
    } finally {
      setChecking(false);
    }
  }

  async function create() {
    setCreating(true);
    setError(null);
    const r = await createCustomerAccountAction({
      kind,
      orgName,
      directorName,
      directorEmail,
      prospectId,
      duplicateOk,
    });
    setCreating(false);
    if (r.ok) {
      setCreated({
        kind,
        orgId: r.orgId,
        email: directorEmail.trim().toLowerCase(),
        lifecycle: r.lifecycle,
        invitation: r.invitation,
        warning: r.warning,
      });
      onCreated?.();
    } else {
      setError(r.error);
      // A refused create may carry fresher conflict context — reflect it.
      if (r.needsDuplicateConfirm && r.similarNames) {
        setPreview((p) => (p ? { ...p, similarNames: r.similarNames!, needsDuplicateConfirm: true } : p));
      }
    }
  }

  async function reissue() {
    if (!created) return;
    setReissuing(true);
    setReissueNote(null);
    const r = await reissueInvitationAction({ kind: created.kind, orgId: created.orgId });
    setReissuing(false);
    if (r.ok) {
      setCreated({ ...created, invitation: r.invitation });
      setReissueNote(`A new link was issued for ${r.email}. The previous link no longer works.`);
    } else {
      setReissueNote(r.error);
    }
  }

  if (created) {
    return (
      <div className="space-y-2.5" data-testid="customer-created">
        <div className="flex items-center gap-2 flex-wrap">
          <CustomerLifecycleChip lifecycle={created.lifecycle} />
          <span className="text-xs text-neutral-300">{orgName.trim()}</span>
          <span className="text-[10px] text-neutral-600">{created.kind === "agency" ? "Estate agency" : "Progression business"}</span>
        </div>
        <InvitationStateLine email={created.email} invitation={created.invitation} />
        <p className="text-[11px] text-neutral-500">
          They set their own password through the link. Nothing is billed at this stage, and the account shows as activated only once they&rsquo;re in.
        </p>
        {created.warning && <p className="text-xs text-amber-400">{created.warning}</p>}
        {reissueNote && <p className="text-[11px] text-neutral-400">{reissueNote}</p>}
        <button
          onClick={reissue}
          disabled={reissuing}
          className="text-xs px-2.5 py-1 rounded-md bg-blue-950 text-blue-300 border border-blue-900 hover:bg-blue-900 transition-colors disabled:opacity-40"
        >
          {reissuing ? "Reissuing…" : "Reissue invitation"}
        </button>
      </div>
    );
  }

  const hardConflict = preview ? preview.emailConflict ?? preview.nameConflict : null;
  const canCreate = !!preview && preview.canCreate && (!preview.needsDuplicateConfirm || duplicateOk);

  return (
    <div className="space-y-2.5" data-testid="customer-create-form">
      <p className="text-[11px] text-neutral-500">
        Creates the customer&rsquo;s account and emails their account holder a secure link to set their own password. No password is ever chosen here, and nothing is billed at this stage.
      </p>

      <div className="flex gap-1.5" role="radiogroup" aria-label="Customer kind">
        {(["agency", "business"] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            onClick={() => setKind(k)}
            className={`text-[11px] px-2.5 py-1 rounded-md border transition-colors ${
              kind === k
                ? "bg-neutral-100 text-neutral-900 border-neutral-100"
                : "bg-neutral-900 text-neutral-400 border-neutral-700 hover:text-neutral-200"
            }`}
          >
            {k === "agency" ? "Estate agency" : "Progression business"}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-2">
        <input
          value={orgName}
          onChange={(e) => { setOrgName(e.target.value); setPreview(null); }}
          placeholder={kind === "agency" ? "Agency name" : "Business name"}
          aria-label={kind === "agency" ? "Agency name" : "Business name"}
          className={inputCls}
        />
        <div className="grid grid-cols-2 gap-2">
          <input
            value={directorName}
            onChange={(e) => setDirectorName(e.target.value)}
            placeholder={kind === "agency" ? "Director's name" : "Owner's name"}
            aria-label={kind === "agency" ? "Director's name" : "Owner's name"}
            className={inputCls}
          />
          <input
            value={directorEmail}
            onChange={(e) => { setDirectorEmail(e.target.value); setPreview(null); }}
            onBlur={(e) => { if (e.target.value.trim()) setDirectorEmail(e.target.value.trim().toLowerCase()); }}
            placeholder="Their email address"
            aria-label="Account holder email"
            className={inputCls}
          />
        </div>
      </div>

      {preview && (
        <div className="space-y-1.5" data-testid="customer-preview">
          {preview.emailConflict && <p className="text-xs text-red-400">{preview.emailConflict}</p>}
          {preview.nameConflict && <p className="text-xs text-red-400">{preview.nameConflict}</p>}
          {!hardConflict && preview.similarNames.length > 0 && (
            <div className="space-y-1">
              <p className="text-xs text-amber-400">
                Similarly named customer{preview.similarNames.length === 1 ? "" : "s"} already here:{" "}
                {preview.similarNames.map((s) => s.name).join(", ")}.
              </p>
              <label className="flex items-center gap-2 text-[11px] text-neutral-300">
                <input type="checkbox" checked={duplicateOk} onChange={(e) => setDuplicateOk(e.target.checked)} />
                This is a different customer. Create it anyway.
              </label>
            </div>
          )}
          {!hardConflict && preview.similarNames.length === 0 && (
            <p className="text-xs text-emerald-400">No conflicts found.</p>
          )}
        </div>
      )}

      {error && <p className="text-xs text-red-400">{error}</p>}

      <div className="flex items-center gap-2">
        {!preview ? (
          <button
            onClick={check}
            disabled={!formComplete || checking}
            className="text-xs px-2.5 py-1 rounded-md bg-blue-950 text-blue-300 border border-blue-900 hover:bg-blue-900 transition-colors disabled:opacity-40"
          >
            {checking ? "Checking…" : "Check for conflicts"}
          </button>
        ) : (
          <>
            <button
              onClick={create}
              disabled={!canCreate || creating}
              className="text-xs px-2.5 py-1 rounded-md bg-emerald-950 text-emerald-400 border border-emerald-900 hover:bg-emerald-900 transition-colors disabled:opacity-40"
            >
              {creating ? "Creating…" : "Create account and send invitation"}
            </button>
            <button
              onClick={check}
              disabled={checking}
              className="text-[11px] text-neutral-500 hover:text-neutral-300"
            >
              Re-check
            </button>
          </>
        )}
      </div>
    </div>
  );
}
