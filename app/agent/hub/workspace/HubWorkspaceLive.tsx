"use client";

// HubWorkspaceLive — the PRODUCTION integration of the redesigned operational
// workspace. It renders the EXACT reusable components the dev review page uses
// (OperationalWorkspace from the alignment workspace — one source, no second
// implementation) and supplies the real callbacks: every mutation is wired to the
// SAME server action and the SAME ChaseDrawer / ConfirmReviewTray the existing
// hub cards use. No operational logic is re-implemented here; this is the thin
// adapter between the presentation seam (WorkspaceCallbacks) and the app.
//
// Sync: every action ends in router.refresh(); the server re-fetches from the one
// authoritative source and both the new workspace and the existing cards re-render
// with the same data. A reminder/enquiry leaves the list only when the real action
// (or send) has completed. The user acts in exactly one place, so no side-effect
// fires twice.
//
// Styles come from the same class-scoped files the dev page uses (hub.css +
// futureglass.css — both verified global-bleed-free), and the agreed design tokens
// are applied on the section wrapper so the live Hub renders identically to the
// reviewed specimen.

import type { PersonPickerOption } from "@/components/ui/PersonPicker";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { usePathname, useRouter } from "next/navigation";
import "@/app/dev/futureglass/futureglass.css";
import "@/app/dev/components/align/hub/hub.css";
import { OperationalWorkspace } from "@/app/dev/components/align/hub/OperationalWorkspace";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import { useHubActionFeedback } from "@/app/dev/components/align/hub/useHubActionFeedback";
import type { WorkspaceCallbacks, AttentionRow, SurveyRow, EnquiryRow, DiaryEvent } from "@/app/dev/components/align/hub/types";
import type { WeatherViewState } from "@/lib/weather/types";
import { applyAgreedTokens, type Theme } from "@/app/dev/components/align/standards";
import { ChaseDrawer } from "@/components/chase/ChaseDrawer";
import { ConfirmReviewTray } from "@/components/confirm-review/ConfirmReviewTray";
import { withSolicitorRecipients, type ChaseContact } from "@/lib/services/chase-recipients";
import { chaseParty } from "@/lib/chase/action-holders";
import { snoozeTaskAction, completeTaskAction, advanceChaseTaskAction, chaseNowFromLogAction } from "@/app/actions/tasks";
import { createContactAction } from "@/app/actions/contacts";
import { reminderClientSide } from "./adapter";
import { reactivateFile, pauseClientEmails, extendHoldAction } from "@/app/actions/automation";
import { assignUserAction, acknowledgeRelistAction, clearChainSetupPendingAction, recalibrateExchangeDateAction, saveCompletionDateAction, reviseOverdueExchangeDateAction, snoozeExchangeReminderAction } from "@/app/actions/transactions";
import { confirmProvisionalBookingAction } from "@/app/actions/booking-confirmation";
import { confirmDiaryEventAction } from "@/app/actions/milestones";
import { setUserWeatherPostcode } from "@/app/actions/user-weather";
import { usePreview } from "@/app/dev/components/align/hub/preview-store";
import { resolveHubDiaryPresentation } from "@/app/dev/components/align/hub/diary-preview";
import type { ReminderChasePayload, EnquiryChasePayload } from "./adapter";
import { useDirectBooking } from "@/components/appointments/DirectBooking";
import { AppointmentRow } from "@/components/appointments/Diary";
import type { directDiary } from "@/lib/services/appointments/direct";

type Props = {
  attention: AttentionRow[];
  surveys: SurveyRow[];
  enquiries: EnquiryRow[];
  diary: DiaryEvent[];
  calls?: (Omit<Awaited<ReturnType<typeof directDiary>>[number],"photoStoragePath"> & {photoUrl:string|null})[];
  reminderPayloads: Record<string, ReminderChasePayload>;
  enquiryPayloads: Record<string, EnquiryChasePayload>;
  canAssign: boolean;
  weather: WeatherViewState;
  weatherPostcode: string | null;
  dateISO: string;
  error?: Partial<Record<"attention" | "surveys" | "enquiries" | "unassigned" | "diary", boolean>>;
};

type ChaseState = { p: ReminderChasePayload; recipients: ChaseContact[]; isBuyer: boolean; prefer: "client" | "solicitor"; taskId: string };

export function HubWorkspaceLive({ attention, surveys, enquiries, diary, calls, reminderPayloads, enquiryPayloads, canAssign, weather, weatherPostcode, dateISO, error }: Props) {
  const direct = useDirectBooking(true);
  const router = useRouter();
  const pathname = usePathname();
  const feedback = useShellFeedback();
  const preview = usePreview();


  const [theme, setTheme] = useState<Theme>("sunset");
  const [chase, setChase] = useState<ChaseState | null>(null);
  const [enqChase, setEnqChase] = useState<EnquiryChasePayload | null>(null);
  const [reviewTx, setReviewTx] = useState<string | null>(null);
  const [users, setUsers] = useState<PersonPickerOption[]>([]);
  const [assigneesStatus, setAssigneesStatus] = useState<"loading" | "ready" | "error">("loading");
  const [assigneesAttempt, setAssigneesAttempt] = useState(0);

  // Track the live agent theme so the agreed tokens match (dev preview parity).
  useEffect(() => {
    const read = () => {
      const el = document.documentElement;
      setTheme(el.getAttribute("data-theme") === "dark" || el.getAttribute("data-night") === "true" ? "dark" : "sunset");
    };
    read();
    const obs = new MutationObserver(read);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-night"] });
    return () => obs.disconnect();
  }, []);
  const tokenStyle = useMemo(() => applyAgreedTokens(theme) as CSSProperties, [theme]);

  // Assignable users — the same endpoint the existing AttentionCard assign uses.
  useEffect(() => {
    if (!canAssign) return;
    const request = new AbortController();
    setAssigneesStatus("loading");
    fetch("/api/agency/users?profile=1", { signal: request.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load assignees.");
        const list: (Omit<PersonPickerOption, "name"> & { name: string | null })[] = await response.json();
        if (!request.signal.aborted) {
          setUsers(list.map((person) => ({ ...person, name: person.name ?? "Unnamed" })));
          setAssigneesStatus("ready");
        }
      })
      .catch(() => { if (!request.signal.aborted) setAssigneesStatus("error"); });
    return () => request.abort();
  }, [canAssign, assigneesAttempt]);

  const ensureTaskId = async (p: ReminderChasePayload) => p.taskId ?? (await chaseNowFromLogAction(p.id, pathname)).taskId;

  // Bridge the time between saving and receiving the refreshed server payload.
  const [saved, setSaved] = useState<{ source: Props["reminderPayloads"]; tx: string; contact: ChaseContact }[]>([]);
  const cb: WorkspaceCallbacks = useMemo(() => ({
    onAddClient: async (r, details) => {
      const p = reminderPayloads[r.id];
      const side = p && reminderClientSide(p.targetMilestoneCode);
      if (!p || !side || side !== r.clientSide || p.transactionId !== r.transactionId || !r.needsContact)
        return { ok: false, error: "Refresh the Hub to check this reminder." };
      if (p.contacts.some(c => c.roleType === side) || saved.some(s => s.source === reminderPayloads && s.tx === p.transactionId && s.contact.roleType === side))
        return { ok: false, error: "A contact already exists. Refresh the Hub." };
      try {
        const result = await createContactAction({ propertyTransactionId: p.transactionId,
          roleType: side, name: details.name, email: details.email, phone: details.phone });
        if (!result.ok) {
          const field = result.duplicate.kind === "phone" ? "phone number" : "email";
          return { ok: false, error: `That ${field} is already used by ${result.duplicate.withName} on this file.` };
        }
        const { id, name, email, phone, roleType } = result.contact;
        setSaved(prev => [...prev.filter(s => s.source === reminderPayloads),
          { source: reminderPayloads, tx: p.transactionId, contact: { id, name, email, phone, roleType } }]);
        router.refresh();
        return { ok: true };
      } catch {
        return { ok: false, error: "Couldn’t save this contact. Check the file and try again." };
      }
    },
    // ── reminders ──
    onChase: async (r) => {
      const p = reminderPayloads[r.id];
      if (!p) return { ok: false, error: "Couldn't open the chase. Try again." };
      try {
        const isBuyer = !!p.targetMilestoneCode?.startsWith("PM");
        const side = isBuyer ? ("purchaser" as const) : ("vendor" as const);
        const added = saved.filter(s => s.source === reminderPayloads && s.tx === p.transactionId).map(s => s.contact);
        const sideContacts = [...p.contacts, ...added].filter((c) => (isBuyer ? ["purchaser", "broker", "solicitor"] : ["vendor", "solicitor"]).includes(c.roleType));
        const recipients = withSolicitorRecipients(sideContacts, { vendorSolicitor: p.vendorSolicitor, purchaserSolicitor: p.purchaserSolicitor, side });
        const taskId = await ensureTaskId(p);
        setChase({ p, recipients, isBuyer, prefer: chaseParty(p.targetMilestoneCode) ?? "client", taskId });
        return { ok: true };
      } catch { return { ok: false, error: "Couldn't open the chase. Try again." }; }
    },
    onMarkChased: async (r) => {
      const p = reminderPayloads[r.id];
      if (!p) return { ok: false, error: "Couldn't update. Try again." };
      try {
        const taskId = await ensureTaskId(p);
        const result = await advanceChaseTaskAction(taskId, pathname);
        router.refresh();
        return result.ok ? { ok: true } : { ok: false, error: "Reminder no longer available" };
      } catch { return { ok: false, error: "Couldn't update. Try again." }; }
    },
    onConfirmStep: async (r, eventDateISO) => {
      const p = reminderPayloads[r.id];
      if (!p) return { ok: false, error: "Couldn't confirm. Try again." };
      try {
        const taskId = await ensureTaskId(p);
        const res = await completeTaskAction(taskId, pathname, eventDateISO);
        if ("blocked" in res) return { ok: false, missing: res.missing.map((m) => m.name) };
        router.refresh();
        return { ok: true };
      } catch { return { ok: false, error: "Couldn't confirm. Try again." }; }
    },
    onSnoozeReminder: async (r, c) => {
      const p = reminderPayloads[r.id];
      if (!p) return { ok: false, error: "Couldn't snooze. Try again." };
      try {
        if (p.id.startsWith("xovr-")) {
          const result = await snoozeExchangeReminderAction(p.transactionId, c);
          if (!result.ok) return { ok: false, error: "Couldn't snooze. Try again." };
        } else {
          const taskId = await ensureTaskId(p);
          await snoozeTaskAction(taskId, { hours: c.hours, untilISO: c.untilISO, reason: c.reason ?? null }, pathname);
        }
        router.refresh();
        return { ok: true };
      } catch { return { ok: false, error: "Couldn't snooze. Try again." }; }
    },
    // ── holds ──
    onTakeOffHold: async (r, keepPaused) => {
      const res = await reactivateFile(r.transactionId);
      if (!res.ok) return { ok: false, error: res.error };
      if (keepPaused) { const pr = await pauseClientEmails(r.transactionId); if (!pr.ok) { router.refresh(); return { ok: false, partial: { title: "File taken off hold", detail: "Client emails could not be paused. Review the email settings on the file." } }; } }
      router.refresh();
      return { ok: true };
    },
    onExtendHold: async (r, untilISO) => {
      const res = await extendHoldAction(r.transactionId, untilISO);
      if (!res.ok) return { ok: false, error: res.error };
      router.refresh();
      return { ok: true };
    },
    // ── unassigned / relist / chain ──
    onAssign: async (r, userId) => {
      try { await assignUserAction(r.transactionId, userId); router.refresh(); return { ok: true }; }
      catch { return { ok: false, error: "Couldn't assign. Try again." }; }
    },
    onAcknowledgeRelist: async (r) => {
      try { await acknowledgeRelistAction(r.roundId); router.refresh(); return { ok: true }; }
      catch { return { ok: false, error: "Couldn't acknowledge. Try again." }; }
    },
    onDismissChain: async (r) => {
      try { await clearChainSetupPendingAction(r.transactionId); router.refresh(); return { ok: true }; }
      catch { return { ok: false, error: "Couldn't update. Try again." }; }
    },
    // ── surveys ──
    onConfirmBooking: async (r, keys, dateISO) => {
      const res = await confirmProvisionalBookingAction({ transactionId: r.transactionId, milestoneDefinitionId: r.milestoneDefinitionId, keyCollectionRequired: keys, eventDate: dateISO, outcome: "confirm" });
      if (!res.ok) return { ok: false, error: "Couldn't confirm. Try again." };
      router.refresh();
      return { ok: true };
    },
    onBookingOutcome: async (r, outcome) => {
      const res = await confirmProvisionalBookingAction({ transactionId: r.transactionId, milestoneDefinitionId: r.milestoneDefinitionId, keyCollectionRequired: false, outcome });
      if (!res.ok) return { ok: false, error: "Couldn't update. Try again." };
      router.refresh();
      return { ok: true };
    },
    // ── enquiries ──
    onChaseEnquiry: async (r) => {
      const p = enquiryPayloads[r.transactionId];
      if (!p) return { ok: false, error: "Couldn't open the chase. Try again." };
      setEnqChase(p);
      return { ok: true };
    },
    // ── diary ──
    onConfirmDiary: async (e, completionDateISO) => {
      try {
        const res = await confirmDiaryEventAction({ transactionId: e.transactionId, kind: e.type, completionDate: e.type === "exchange" ? completionDateISO : undefined });
        if (res && "ok" in res && res.ok === false) return { ok: false, missing: (res.missing ?? []).map((m) => m.name) };
        setReviewTx(e.transactionId);
        router.refresh();
        return { ok: true };
      } catch { return { ok: false, error: "Something went wrong. Try again from the file." }; }
    },
    onReviseDate: async (e, dateISO, informed) => {
      try { await reviseOverdueExchangeDateAction({ transactionId: e.transactionId, newDate: dateISO, bothPartiesInformed: informed }); router.refresh(); return { ok: true }; }
      catch (err) { return { ok: false, error: err instanceof Error ? err.message : "Couldn't save. Try again." }; }
    },
    onRecalcDate: async (e) => {
      try {
        const r = await recalibrateExchangeDateAction(e.transactionId);
        if (!r.ok) return { ok: false, error: "Couldn't recalculate." };
        router.refresh();
        return { ok: true, feedbackDetail: r.newDate ? `New expected exchange: ${r.newDate}` : undefined };
      } catch { return { ok: false, error: "Couldn't recalculate." }; }
    },
    onSetCompletionDate: async (e, dateISO) => {
      try { await saveCompletionDateAction(e.transactionId, dateISO); router.refresh(); return { ok: true }; }
      catch { return { ok: false, error: "Couldn't set the date. Try again." }; }
    },
    onSnoozeDiary: async () => { /* The shared Diary card persists dismissals locally without a server mutation. */ },
    assignableUsers: users,
    assigneesStatus,
    onRetryAssignees: () => setAssigneesAttempt((attempt) => attempt + 1),
    can: { assign: canAssign },
  }), [saved, reminderPayloads, enquiryPayloads, pathname, router, users, canAssign, assigneesStatus]);

  const trackedCallbacks = useHubActionFeedback(cb);
  const diaryPresentation = resolveHubDiaryPresentation(preview.diary, diary, trackedCallbacks);

  return (
    <section className="hub-op-workspace" style={tokenStyle} data-appearance="futureglass">
      {direct.drawer}
      <OperationalWorkspace
        appointments={!preview.diary && calls?.length ? {rows:calls.map((entry,index) => ({
          id:entry.id, content:<AppointmentRow entry={entry} first={index===0}
            onOpen={(_,panel)=>void direct.open(entry.target,entry.address,panel)} />
        }))} : undefined}
        attention={attention} surveys={surveys} enquiries={enquiries} diary={diaryPresentation.events} cb={trackedCallbacks}
        diaryCallbacks={diaryPresentation.callbacks} persistDiaryDismissals={!preview.diary} onRetry={() => router.refresh()}
        weather={weather} dateISO={dateISO} error={error}
        weatherPostcode={weatherPostcode}
        onSaveWeatherLocation={async (pc) => {
          const activity = feedback.publish({ title: "Saving weather location" });
          try {
            const r = await setUserWeatherPostcode(pc);
            if (r.ok) {
              activity.succeed(pc ? "Weather location saved" : "Weather location cleared");
              router.refresh();
            } else activity.remove();
            return r.ok ? { ok: true } : { ok: false, error: r.error };
          } catch {
            activity.remove();
            return { ok: false, error: "Could not save the weather location." };
          }
        }}
      />

      {chase && (
        <ChaseDrawer
          chaseTaskId={chase.taskId}
          transactionId={chase.p.transactionId}
          propertyAddress={chase.p.propertyAddress}
          propertyPhotoUrl={null}
          milestoneName={chase.p.reminderName}
          chaseCount={chase.p.chaseCount}
          contacts={chase.recipients}
          defaultAddRole={chase.isBuyer ? "purchaser" : "vendor"}
          preferRole={chase.prefer}
          onClose={() => setChase(null)}
          shellSendFeedback="hub"
          onSent={() => {
            setChase(null);
            router.refresh();
          }}
        />
      )}

      {enqChase && (() => {
        const side: "vendor" | "purchaser" = enqChase.currentlyWith === "buyer_solicitor" ? "purchaser" : "vendor";
        const contacts = [
          { id: "enq-solicitor", name: enqChase.solicitorName ?? "The solicitor", roleType: "solicitor", email: enqChase.solicitorEmail ?? null, side, firmName: enqChase.solicitorName },
          ...enqChase.ccCandidates.map((c) => ({ id: c.contactId, name: c.name, roleType: side, email: c.email })),
        ];
        return (
          <ChaseDrawer
            chaseTaskId=""
            transactionId={enqChase.transactionId}
            propertyAddress={enqChase.address}
            propertyPhotoUrl={null}
            milestoneName="Enquiries"
            chaseCount={enqChase.chaseCount}
            contacts={contacts}
            preferRole="solicitor"
            defaultAddRole={side}
            enquiry
            shellSendFeedback="hub"
            onClose={() => setEnqChase(null)}
            onSent={() => { setEnqChase(null); router.refresh(); }}
          />
        );
      })()}

      {reviewTx && <ConfirmReviewTray transactionId={reviewTx} />}
    </section>
  );
}
