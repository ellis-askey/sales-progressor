"use client";
import { useState } from "react";
import { EnquiryTimeline } from "@/components/enquiries/EnquiryTimeline";
import { EnquiryEmailPreview } from "@/components/enquiries/EnquiryEmailPreview";
import { GlassDrawer } from "@/components/ui/GlassDrawer";
import { getEnquiryHistoryAction } from "@/app/actions/enquiries";
import { reminderHistory } from "@/app/actions/reminder-history";
import type { EnquiryHistoryEntry } from "@/lib/services/enquiries";
import type { EnquiryEscalationReminder } from "@/lib/services/enquiry-escalations";

export function ReminderHistory({
  taskId,
  enquiry,
  address,
  label,
  demo,
}: {
  taskId: string | null;
  enquiry?: EnquiryEscalationReminder;
  address: string;
  label: string;
  demo: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [history, setHistory] = useState<EnquiryHistoryEntry[] | "loading" | "error">("loading");
  const [opened, setOpened] = useState(enquiry?.openedAt ?? new Date());
  const [message, setMessage] = useState<string | null>(null);
  async function load() {
    setOpen(true);
    setHistory("loading");
    if (demo) {
      setOpened(new Date(Date.now() - 604800000));
      setHistory([
        {
          id: "example",
          at: new Date(),
          by: "Ellis",
          tone: "chase",
          label: "Email chase",
          detail: "Jo Patel",
          messageId: "example",
        },
        {
          id: "log",
          at: new Date(Date.now() - 172800000),
          by: "Sam",
          tone: "chase",
          label: "Phone chase",
          detail: "Awaiting a response",
          messageId: null,
        },
      ]);
      return;
    }
    try {
      const [task, events] = await Promise.all([
        taskId ? reminderHistory(taskId) : null,
        enquiry ? getEnquiryHistoryAction(enquiry.transactionId, true) : [],
      ]);
      if (!enquiry && task) setOpened(task.openedAt);
      const ids = new Set(events.map((e) => e.messageId).filter(Boolean));
      setHistory([...events, ...(task?.entries ?? []).filter((e) => !e.messageId || !ids.has(e.messageId))]);
    } catch {
      setHistory("error");
    }
  }
  return (
    <>
      <button type="button" className="rem-history" aria-label={"View chase history · " + label} onClick={load}>
        {label}
      </button>
      {open && !message && (
        <GlassDrawer
          open
          mode="modal"
          width={460}
          zLayer="default"
          title="Chase history"
          subtitle={address}
          onClose={() => setOpen(false)}
        >
          <div className="rem-timeline">
            <EnquiryTimeline
              row={{ openedAt: opened, lastMovement: null, reminder: !enquiry }}
              history={history}
              onRetry={load}
              onOpenMessage={setMessage}
            />
          </div>
        </GlassDrawer>
      )}
      {message && (
        <EnquiryEmailPreview
          glass
          messageId={message}
          onClose={() => setMessage(null)}
          fixture={
            demo
              ? {
                  email: {
                    subject: "Update on " + address,
                    recipientName: "Jo Patel",
                    recipientEmail: "jo@example.test",
                    sentAt: new Date(),
                    html: "<p>Hi Jo,</p><p>Could you let us know when you expect an update?</p><p>Many thanks,<br>Ellis</p>",
                  },
                }
              : undefined
          }
        />
      )}
    </>
  );
}
