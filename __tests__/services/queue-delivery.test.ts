import { queueDelivery } from "@/lib/email/queue-delivery";

const sent = { sentAt: new Date(), deliveredAt: null, bouncedAt: null, blockedAt: null, errorAt: null, errorMessage: null };

it.each([
  ["unsubscribed", "Recipient opted out or email unavailable"],
  ["paused", "Emails paused"],
  ["step_confirm_paused", "Milestone emails paused"],
  ["unknown_private_reason", "Delivery withheld"],
])("never treats %s suppression as a send even with a timestamp", (key, reason) => {
  expect(queueDelivery({ ...sent, deliveredAt: new Date(), errorMessage: "suppressed:" + key }))
    .toEqual({ status: "Not sent", reason });
});

it("keeps pending, sent, failed, cancelled and confirmed outcomes separate", () => {
  expect(queueDelivery({ ...sent, sentAt: null }).status).toBe("Pending");
  expect(queueDelivery(sent).status).toBe("Sent");
  expect(queueDelivery({ ...sent, errorMessage: "retry note", deliveredAt: new Date() }).status).toBe("Delivered");
  expect(queueDelivery({ ...sent, bouncedAt: new Date() }).status).toBe("Bounced");
  expect(queueDelivery({ ...sent, blockedAt: new Date() }).status).toBe("Blocked");
  expect(queueDelivery({ ...sent, errorMessage: "private", errorAt: new Date() })).toEqual({ status: "Errored", reason: null });
  expect(queueDelivery({ ...sent, errorMessage: "Cancelled by user", errorAt: new Date() }).status).toBe("Cancelled");
});
