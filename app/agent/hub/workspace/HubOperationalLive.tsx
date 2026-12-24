"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { HubOperationalSection, type Queue, type QueueData, type QueueHandler } from "@/components/hub/HubOperationalSection";
import { HubTriageTheme } from "@/components/hub/HubTriageStatus";
import { dismissHubCardAction } from "@/app/actions/hub-cards";
import { dismissPendingEmailAction, dismissPendingEmailsAction, filePendingEmailAction, filePendingEmailsAction } from "@/app/actions/pending-inbound";
import { extendHoldAction, pauseClientEmails, reactivateFile } from "@/app/actions/automation";
import { updateManualTaskAction } from "@/app/actions/manual-tasks";
import { changeStatusAction } from "@/app/actions/transactions";

export function HubOperationalLive({ queues, files }: { queues: QueueData[]; files?: {id: string; label: string}[] }) {
  const router = useRouter();
  const [retrying, setRetrying] = useState<Queue>();
  const [refreshing, startRefresh] = useTransition();
  const action: QueueHandler = async (queue, item, operation) => {
    if (queue === "filing" && item.filing) {
      const ids = item.filing.ids;
      if (operation.kind === "dismiss") {
        return ids.length === 1 ? dismissPendingEmailAction({ pendingId: ids[0] }) : dismissPendingEmailsAction({ pendingIds: ids });
      }
      if (operation.kind === "file" && [...item.filing.candidates, ...(files ?? [])].some(({ id }) => id === operation.candidate)) {
        if (ids.length === 1) return filePendingEmailAction({ pendingId: ids[0], transactionId: operation.candidate });
        const result = await filePendingEmailsAction({ pendingIds: ids, transactionId: operation.candidate });
        return result.ok ? { ok: true } : {
          ok: false, remainingIds: result.failedIds,
          error: result.filed ? `${result.filed} filed. Try again for the remaining emails.` : "Couldn’t file these emails. Try again.",
        };
      }
    }
    if (operation.kind === "dismiss" && item.transactionId && item.signature) {
      const cardKind = queue === "risk" ? "files_at_risk" : queue === "mortgage" ? "mortgage_expiry" : queue === "quiet" ? "gone_quiet" : null;
      if (cardKind) return dismissHubCardAction({ transactionId: item.transactionId, cardKind, signature: item.signature });
    }
    if (queue === "reviews") {
      if (operation.kind === "done" && item.reviewId) {
        await updateManualTaskAction(item.reviewId, { status: "done" });
        return { ok: true };
      }
      if (operation.kind === "defer") {
        const { value } = operation;
        let date = typeof value === "string" ? new Date(value) : null;
        if (typeof value === "number") {
          date = new Date();
          date.setDate(date.getDate() + value);
        }
        if (item.hold && item.transactionId) {
          date?.setHours(9, 0, 0, 0);
          return extendHoldAction(item.transactionId, date);
        }
        if (date && item.reviewId) {
          const dueDate = typeof value === "string" ? value : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
          await updateManualTaskAction(item.reviewId, { dueDate });
          return { ok: true };
        }
      }
      if (item.hold && item.transactionId && operation.kind === "resume") {
        const result = await reactivateFile(item.transactionId);
        if (!result.ok) return result;
        if (operation.keepPaused) {
          const paused = await pauseClientEmails(item.transactionId).catch(() => ({ ok: false }));
          if (!paused.ok) return { ok: true, warning: "The file was resumed, but client emails could not be paused." };
        }
        return { ok: true };
      }
      if (item.hold && item.transactionId && operation.kind === "withdraw") {
        await changeStatusAction(item.transactionId, "withdrawn", operation.note, null, operation.reason);
        return { ok: true };
      }
    }
    return { ok: false, error: "This action is no longer available." };
  };

  return <HubTriageTheme>
    <HubOperationalSection files={files} queues={queues.map((entry) => refreshing && retrying === entry.queue
      ? { ...entry, availability: "loading" } : entry)} onAction={action}
      onRetry={(queue) => { setRetrying(queue); startRefresh(() => router.refresh()); }}
      reviewsHref="/agent/to-do#section-reviews" />
  </HubTriageTheme>;
}
