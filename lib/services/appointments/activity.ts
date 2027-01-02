// Shared by the sale audit and its Canonical samples. Only scheduled instants
// belong in the message. The activity feed supplies the time of the action.
const day = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Europe/London" });
const clock = new Intl.DateTimeFormat("en-GB", { timeStyle: "short", timeZone: "Europe/London" });

export function scheduledActivity(start: Date, previous?: Date) {
  const date = day.format(start);
  const time = clock.format(start);
  if (!previous) return `Video appointment booked for ${date} at ${time} UK time`;
  const oldDate = day.format(previous);
  const oldTime = clock.format(previous);
  return oldDate === date
    ? `Video appointment rescheduled from ${oldTime} to ${time} on ${date} UK time`
    : `Video appointment rescheduled from ${oldDate} at ${oldTime} to ${date} at ${time} UK time`;
}
