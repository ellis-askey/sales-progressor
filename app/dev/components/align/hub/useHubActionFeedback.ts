"use client";

import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import type { ActionResult, WorkspaceCallbacks } from "./types";

export function useHubActionFeedback(callbacks: WorkspaceCallbacks, preview = false): WorkspaceCallbacks {
  const feedback = useShellFeedback();

  function track<Args extends unknown[]>(action: (...args: Args) => Promise<ActionResult>, pending: string, success: string, inlineError = false, detail?: string) {
    return async (...args: Args): Promise<ActionResult> => {
      const activity = feedback.publish({ title: pending });
      try {
        const result = await action(...args);
        if (result.ok) activity.succeed(success, result.feedbackDetail ?? detail);
        else if (result.partial) activity.fail(result.partial.title, result.partial.detail);
        else if (inlineError && !preview) activity.remove();
        else activity.fail("Action unsuccessful", result.error ?? result.missing?.join(", "));
        return result;
      } catch {
        const error = "Something went wrong. Try again.";
        if (inlineError && !preview) activity.remove();
        else activity.fail("Action unsuccessful", error);
        return { ok: false, error };
      }
    };
  }

  return {
    ...callbacks,
    ...(preview ? {
      onChase: track(callbacks.onChase, "Opening chase", "Chase preview opened"),
      onChaseEnquiry: track(callbacks.onChaseEnquiry, "Opening chase", "Chase preview opened"),
    } : {}),
    onAddClient: track(callbacks.onAddClient, "Saving contact", "Contact added", true),
    onSnoozeReminder: track(callbacks.onSnoozeReminder, "Snoozing reminder", "Reminder snoozed"),
    onMarkChased: track(callbacks.onMarkChased, "Logging chase", "Marked as chased", false, "Next chase date advanced. No email sent."),
    onConfirmStep: track(callbacks.onConfirmStep, "Confirming step", "Step confirmed", true),
    onTakeOffHold: track(callbacks.onTakeOffHold, "Taking file off hold", "File taken off hold"),
    onExtendHold: track(callbacks.onExtendHold, "Extending hold", "Hold extended"),
    onAssign: track(callbacks.onAssign, "Assigning file", "File assigned"),
    onAcknowledgeRelist: track(callbacks.onAcknowledgeRelist, "Acknowledging new buyer", "New buyer acknowledged"),
    onDismissChain: track(callbacks.onDismissChain, "Updating chain setup", "Chain setup dismissed"),
    onConfirmBooking: track(callbacks.onConfirmBooking, "Confirming booking", "Booking confirmed"),
    onBookingOutcome: track(callbacks.onBookingOutcome, "Saving survey outcome", "Survey outcome saved"),
    onConfirmDiary: (event, date) => track(callbacks.onConfirmDiary,
      event.type === "exchange" ? "Confirming exchange" : "Confirming completion",
      event.type === "exchange" ? "Exchange confirmed" : "Completion confirmed", true)(event, date),
    onReviseDate: track(callbacks.onReviseDate, "Saving exchange date", "Exchange date saved"),
    onRecalcDate: track(callbacks.onRecalcDate, "Recalculating estimate", "Estimate recalculated"),
    onSetCompletionDate: track(callbacks.onSetCompletionDate, "Saving completion date", "Completion date set"),
  };
}
