"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import { IntroCallDrawer } from "@/components/transaction/IntroCallDrawer";
import { getIntroCallDataAction, type IntroCallData } from "@/app/actions/intro-call";
import {
  openAppointment,
  changeSaleAppointment,
  bookDuringIntroduction,
  changeDiaryAppointment,
  appointmentLink,
} from "@/app/actions/appointments";
import type { DirectTarget, DirectView } from "@/lib/services/appointments/direct";
import type { DirectRequest } from "@/lib/services/appointments/direct-change";
import { AppointmentDrawer, IntroAppointment, type Panel, type Change } from "./Appointment";

type Open = {
  view: DirectView;
  address: string;
  panel: Panel;
  intro: boolean;
  inline: boolean;
  data: IntroCallData;
};
const success = {
  book: "Appointment booked",
  move: "Appointment rescheduled",
  cancel: "Appointment cancelled",
  skip: "Marked as not required",
  restore: "Video appointment restored",
  complete: "Attendance recorded",
  missed: "No-show recorded",
  withdraw: "Invitation withdrawn",
};

function command(change: Change): DirectRequest["change"] {
  const { action } = change;
  switch (action) {
    case "book":
    case "move":
      if (!change.slot || !change.joiningLink) throw new Error();
      return { action, start: change.slot.id, link: change.joiningLink };
    case "complete":
      if (!change.occurred) throw new Error();
      return { action, occurred: change.occurred, notes: change.notes, task: change.task };
    case "missed":
      return { action, notes: change.notes, task: change.task };
    case "cancel":
    case "skip":
    case "restore":
    case "withdraw":
      return { action };
    default:
      throw new Error();
  }
}

// The reviewed renderers know nothing about sessions, request IDs or server actions.
// Closing the picker never invokes a write. Only a confirmed action reaches save.
export function useDirectBooking(diary = false, onIntroduced?: () => void) {
  const [active, set] = useState<Open | null>(null);
  const [saving, busy] = useState(false);
  const feedback = useShellFeedback();
  const router = useRouter();
  const pending = useRef(false);
  const last = useRef<DirectRequest | null>(null);
  const generation = useRef(0);

  async function open(target: DirectTarget, address: string, start: Panel | "intro" = "details") {
    if (pending.current) return;
    const seq = ++generation.current;
    const handle = feedback.publish({ kind: "pending", title: "Checking appointment" });
    try {
      const result = await openAppointment(target);
      if (!result.value) throw new Error();
      const view = result.value;
      const data = await getIntroCallDataAction(target.transactionId, target.contactId);
      if (seq !== generation.current) {
        handle.remove();
        return;
      }
      if (data[target.side]?.id !== target.contactId ||
        (target.side === "purchaser" && data.buyerBinding?.round !== target.buyerRoundId)) throw new Error();
      const intro = start === "intro";
      const panel =
        (start === "join" && view.call.status === "Appointment booked") ||
        (start === "outcome" && view.call.status === "Outcome required")
          ? start
          : "details";
      last.current = null;
      set({ view, address, panel, data, intro, inline: intro });
      handle.remove();
    } catch {
      handle.fail("Couldn’t open this appointment", "Reopen the sale and check the client.");
    }
  }

  async function change(input: Change): Promise<boolean> {
    if (!active || pending.current) return false;
    const { view, intro } = active;
    const { target, stamp } = view;
    pending.current = true;
    busy(true);
    const handle = feedback.publish({
      kind: "pending",
      title: input.action === "join" ? "Checking joining link" : "Saving appointment",
    });
    try {
      if (input.action === "join") {
        const result = await appointmentLink(target, stamp);
        if (!result.value) {
          handle.fail("The joining link is unavailable", "Reopen the appointment to check the time.");
          return false;
        }
        handle.remove();
        window.location.assign(result.value);
        return true;
      }
      const next = command(input);
      if (!last.current || JSON.stringify(last.current.change) !== JSON.stringify(next)) {
        last.current = { requestId: crypto.randomUUID(), target, stamp, change: next };
      }
      const save = intro ? bookDuringIntroduction : diary ? changeDiaryAppointment : changeSaleAppointment;
      const result = await save(last.current);
      if (!result.value) {
        if (result.error === "busy" || result.error === "limit") {
          last.current = null;
          const fresh = await openAppointment(target);
          if (fresh.value && JSON.stringify(fresh.value.stamp) === JSON.stringify(stamp)) {
            set({ ...active, view: fresh.value });
            handle.fail("That time is no longer available", "Choose another time.");
            return false;
          }
        }
        if (result.error === "failed")
          handle.fail("Couldn’t confirm this change", "Try again to check the same request.");
        else handle.fail("The appointment has changed", "Reopen the sale and check the client and time.");
        return false;
      }
      last.current = null;
      handle.succeed(
        success[next.action],
        result.value.captured ? "Test message captured. No email sent." : undefined,
      );
      if (intro) {
        // Preserve the mounted notes editor even if refreshing the sale is slow.
        const fresh = await openAppointment(target).catch(() => null);
        if (fresh?.value) set({ ...active, view: fresh.value });
        else {
          set({
            ...active,
            view: { ...view, call: { ...view.call, status: "Appointment booked", scheduled: input.slot } },
          });
          feedback.error("Booking saved", "Reopen the sale to check the latest details.");
        }
      } else set(null);
      router.refresh();
      return true;
    } catch {
      handle.fail("Couldn’t confirm this change", "Try again to check the same request.");
      return false;
    } finally {
      pending.current = false;
      busy(false);
    }
  }

  if (!active) return { open, drawer: null };
  const { data, view, address, intro, inline, panel } = active;
  const { target, call, slots } = view;
  const vendor = target.side === "vendor";
  const close = () => {
    if (!pending.current) set(null);
  };
  const leaveIntro = () => {
    if (inline) {
      close();
      return;
    }
    void open(target, address);
  };
  const drawer = intro ? (
    <IntroCallDrawer
      glass
      focusSide={target.side}
      data={data}
      onClose={leaveIntro}
      onCompleted={() => {
        leaveIntro();
        onIntroduced?.();
        router.refresh();
      }}
      appointment={<IntroAppointment call={call} slots={slots} saving={saving} onChange={change} />}
    />
  ) : (
    <AppointmentDrawer
      call={call}
      slots={slots}
      today={view.today}
      property={address}
      initialPanel={panel}
      onClose={close}
      onChange={change}
      diary={diary}
      direct={{ saving, canPick: view.canPick, nextDuration: view.nextDuration }}
      freshContact={view.replacement}
      introduction={{
        notes: (vendor ? data.notesVendor : data.notesPurchaser).text,
        target: (vendor ? data.moveVendor : data.movePurchaser).preferredCompletionDate ?? undefined,
        timescale: vendor ? (data.chainIntel?.expectedTimescale ?? undefined) : undefined,
      }}
      onIntro={() => set({ ...active, intro: true })}
    />
  );
  return { open, drawer };
}
