// Run with node --import tsx --test __tests__/canonical-appointment-booking.test.cjs
const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  activityEntries, appointment, changeCall, first, moved, host, introFixture,
} = require("../app/dev/canonical/appointments/fixtures.js");
const { sampleSchedule, today } = require("../app/dev/canonical/appointments/availability.js");
const { formValues, changeValues, toRequest, saleExamples } = require("../components/appointments/settings-form.js");
const { initialPolicy, initialSchedule, saveRequest } = require("../lib/services/appointments/settings-model.ts");

test("sale activity keeps the original booking and distinguishes a move in UK time", () => {
  const { scheduledActivity } = require("../lib/services/appointments/activity.ts");
  const call = changeCall(appointment("Appointment booked"), { action: "move", slot: moved });
  const [changed, original] = activityEntries([call]);
  assert.equal(changed.content, "Seller · Video appointment rescheduled from 14 Jan 2027 at 10:30 to 15 Jan 2027 at 14:00 UK time");
  assert.equal(original.content, "Seller · Video appointment booked for 14 Jan 2027 at 10:30 UK time");
  assert.equal(changed.visibleToClient, false);
  assert.equal(scheduledActivity(new Date("2027-07-02T08:00Z"), new Date("2027-07-01T23:30Z")),
    "Video appointment rescheduled from 00:30 to 09:00 on 2 Jul 2027 UK time");
});

test("the same account fields round-trip defaults without trusting names or owner IDs", () => {
  const policy = { ...initialPolicy, platform: "teams", enabled: true, trigger: "handover",
    followUp: { days: 1, count: 2 }, hostUserId: "host-id", portal: true, otherParty: "status" };
  const team = { section: "appointments", policyVersion: 4, policy };
  const account = { section: "availability", policyVersion: 4, version: 2, personal: initialSchedule, policy };
  for (const record of [team, account]) {
    const request = saveRequest.parse(toRequest(record, formValues(record)));
    assert.deepEqual(request.data, record.personal ?? record.policy);
  }
  const manual = changeValues(formValues(team), { platform: "Manual links" });
  assert.equal(manual.chase, false);
  assert.equal(manual.when, "Manual");
  assert.equal(saleExamples(manual, { Vendor: "Example" }, {})[0].status, "Direct booking only");
  assert.equal(changeValues(manual, { portal: false }).share, "Private");
});

function preview(changes = {}, day = "2027-01-13", state, prefs = { read: [], errors: [] }) {
  return sampleSchedule({
    days: Array.from({ length: 7 }, (_, i) => ({
      on: i < 5, start: 540, end: 1020, pause: true, from: 750, to: 810,
    })),
    on: true, length: "30 min", limit: 5, notice: 4, ahead: 7, off: [], pre: 0, post: 15,
    ...changes,
  }, day, prefs, state);
}

test("the preview and client picker share the same times without private calendar blocks", () => {
  const { days, current, selected } = preview({}, undefined, "ready", { read: [0], errors: [] });
  const booking = days.find((day) => day.date === selected);
  assert.deepEqual(booking.slots.map((slot) => slot.time), current.times);
  assert.ok(current.busy.some((x) => x.label.startsWith("Outlook")));
  assert.doesNotMatch(JSON.stringify(days), /Break|Outlook|TSP appointment|busy/);
  assert.ok(current.times.includes("09:15"));
  for (const start of ["09:30", "10:00", "12:00", "13:15", "14:00", "15:00"]) {
    assert.ok(!current.times.includes(start), start);
  }
  assert.ok(current.times.includes("15:15"));
});

test("a host can follow the team, set a personal duration if permitted, or have it locked", () => {
  assert.equal(preview({ duration: 45, personalDuration: false }).duration, 30);
  assert.equal(preview({ duration: null, personalDuration: true, length: "20 min" }).duration, 20);
  const longer = preview({ duration: 45, personalDuration: true });
  assert.equal(longer.duration, 45);
  assert.ok(!longer.current.times.includes("11:45"));
  assert.equal(longer.days.find((day) => day.date === longer.selected).slots[0].end, "09:45");
});

test("time off, limits, notice and the window change both staff and client previews", () => {
  const off = { start: "2027-01-13", end: "2027-01-13" };
  const partial = preview({ off: [{ ...off, from: 840, to: 960 }] });
  assert.ok(!partial.current.times.includes("15:15"));
  assert.ok(partial.current.times.includes("16:00"));
  assert.ok(partial.current.busy.some((x) => x.label === "TSP appointment"));
  for (const sample of [preview({ off: [{ ...off, all: true }] }), preview({ limit: 1 })]) {
    assert.equal(sample.selected, "2027-01-14");
    assert.equal(sample.current.times.length, 0);
    assert.ok(!sample.days.some((day) => day.date === off.start));
  }
  assert.match(preview({ notice: 24 }, today).current.reason, /notice/);
  assert.equal(preview({}, "2027-01-20").selected, "2027-01-19");
});

test("no client times leak through a failed or pending calendar, a pause or manual links", () => {
  for (const sample of [
    preview({ on: false }), preview({ platform: "Manual links" }),
    preview({}, undefined, "failed"), preview({}, undefined, "checking"), preview({}, undefined, "retry"),
    preview({}, undefined, "ready", { read: [0], errors: ["Outlook"] }),
  ]) {
    assert.ok(sample.current.reason);
    assert.deepEqual(sample.current.times, []);
    assert.deepEqual(sample.days, []);
  }
});

for (const party of ["Vendor", "Purchaser"]) {
  test(party + " can book during an unfinished introduction without an invitation", async () => {
    const { info, actions } = introFixture(party);
    const other = party === "Vendor" ? "Purchaser" : "Vendor";
    await actions.saveIntroCallNotesAction(info.transactionId, party.toLowerCase(), "Private draft");
    const call = appointment("Not invited", party);
    const booked = changeCall(call, { action: "book", slot: first });
    assert.equal(booked.status, "Appointment booked");
    assert.equal(booked.scheduled, first);
    assert.equal(booked.confirmed, "12 Jan");
    assert.equal(booked.occurred, undefined);
    assert.equal(booked.question, undefined);
    assert.deepEqual(booked.history, ["Appointment booked · 12 Jan"]);
    assert.equal(info["notes" + party].text, "Private draft");
    assert.equal(info["introDone" + party], false);
    assert.equal(info["introDone" + other], true);
    assert.equal(activityEntries([booked]).length, 1);
    assert.equal(changeCall(booked, { action: "invite" }), booked);
    assert.equal(changeCall(booked, { action: "book", slot: moved }), booked);
    await actions.completeIntroCallAction(info.transactionId, party.toLowerCase());
    assert.equal(info["introDone" + party], true);
    assert.equal(booked.status, "Appointment booked");
  });
}

test("sending the link once still permits an agent booking", () => {
  const call = appointment("Not invited");
  assert.equal(changeCall(call, { action: "book" }), call);
  const waiting = changeCall(call, { action: "invite" });
  assert.equal(waiting.status, "Awaiting booking");
  assert.equal(waiting.scheduled, undefined);
  assert.equal(changeCall(waiting, { action: "invite" }), waiting);
  const booked = changeCall(waiting, { action: "book", slot: first });
  assert.deepEqual(booked.history, ["Appointment booked · 12 Jan", "Invitation sent · 12 Jan"]);
  assert.equal(changeCall(booked, { action: "move", slot: moved }).events[0].label, "Rescheduled");
});

test("a fresh booking after cancellation or non-attendance is distinct from rescheduling", () => {
  for (const status of ["Cancelled", "No-show"]) {
    const call = appointment(status);
    const next = changeCall(call, { action: "book", slot: moved });
    assert.equal(next.events[0].label, "Appointment booked");
    assert.equal(next.events[1].label, status);
    assert.equal(next.scheduled, moved);
  }
});

// Render the real cards without loading CSS in Node. The full gallery mounts
// the invited state immediately, before there is a date to display.
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
function renderCard(Component, props) {
  return renderToStaticMarkup(createElement(Component, { host, ...props }));
}
function loadCards() {
  const css = require.extensions[".css"];
  require.extensions[".css"] = () => {};
  try {
    const { ClientAppointment } = require("../components/appointments/ClientPortal.tsx");
    const { BookingNotice } = require("../components/appointments/ClientBooking.tsx");
    const { ClientExamples } = require("../app/dev/canonical/appointments/ClientExamples.jsx");
    const { validJoiningLink, AppointmentContactDate } = require("../components/appointments/Appointment.tsx");
    return { ClientAppointment, BookingNotice, ClientExamples, validJoiningLink, AppointmentContactDate };
  } finally {
    if (css) require.extensions[".css"] = css;
    else delete require.extensions[".css"];
  }
}
const { ClientAppointment, BookingNotice, ClientExamples, validJoiningLink, AppointmentContactDate } = loadCards();

test("a late UTC start displays the next London date on a summer booking", () => {
  const call = {status:"Appointment booked", scheduled:{id:"2027-07-01T23:30:00.000Z", time:"00:30"}};
  assert.match(renderCard(AppointmentContactDate, {call}), /Fri 2 Jul · 00:30/);
  const { BookingResult } = require("../components/appointments/ClientBooking.tsx");
  const html=renderCard(BookingResult,{stage:"confirmed",note:"",email:"client@example.invalid",slot:{...call.scheduled,day:"Friday 2 July",end:"01:00"}});
  assert.match(html,/aria-label="Fri 2 Jul"/);
});

test("manual link mode identifies only supported participant URLs", () => {
  for (const url of ["https://zoom.us/j/00000000000","https://teams.microsoft.com/meet/00000000000","https://meet.google.com/abc-defg-hij"])
    assert.ok(validJoiningLink(url, "Video call"));
  for (const url of ["https://zoom.us/j/00000000000?ZAK=host","https://attendee@zoom.us/j/00000000000","https://meet.google.com.bad.invalid/abc-defg-hij"])
    assert.equal(validJoiningLink(url, "Video call"), false);
});

test("an anonymous invitation never renders a host, property or contact, even in context", () => {
  for (const layout of [false, true]) {
    for (const [index, option] of [[0, "Expired link"], [1, "Withdrawn invitation"], [3, "New link requested"], [4, "Invalid link"]]) {
      const html = renderCard(ClientExamples, { id: "exceptions-invitation-link", index, option, layout });
      assert.doesNotMatch(html, /Alder|Bristol|house-b|Morgan|Sam Taylor|@example|Zoom|Manage booking|data-portal-accent/);
      assert.equal(html.includes("Request a new link"), index === 0);
    }
  }
  const authorised = renderCard(ClientExamples, { id: "exceptions-invitation-link", index: 2, option: "Already booked", layout: true });
  assert.match(authorised, /Alder Grove/);
  assert.match(authorised, /Manage booking/);
});

test("while the meeting is pending, clients can check progress but cannot confirm twice", () => {
  for (const [index, option] of [[3, "Confirming booking"], [4, "Confirming new time"]]) {
    const html = renderCard(ClientExamples, { id: "booking-booking-review", index, option });
    assert.match(html, /Check booking status/);
    assert.doesNotMatch(html, /Confirm booking|Confirm new time|You’re booked in|Manage booking|Join Zoom/);
    assert.equal(html.includes("original time stays booked"), index === 4);
  }
});

test("a replacement purchaser starts without previous notes, answers or dates", async () => {
  const original = introFixture();
  const next = introFixture("Purchaser", true);
  assert.equal(next.info.introDonePurchaser, false);
  assert.equal(next.info.introDoneVendor, true);
  assert.equal(next.info.notesPurchaser.text, "");
  assert.deepEqual(next.info.movePurchaser, { unavailableDates: [] });
  assert.deepEqual(next.info.costs, {});
  assert.deepEqual(next.info.chainIntel, {});
  await next.actions.saveIntroCallNotesAction(next.info.transactionId, "purchaser", "Fresh notes");
  assert.equal(next.info.notesPurchaser.text, "Fresh notes");
  assert.notEqual(original.info.notesPurchaser.text, next.info.notesPurchaser.text);
  assert.deepEqual(original.info.notesVendor, next.info.notesVendor);
});

test("manual booking only accepts the chosen provider’s participant URL", () => {
  for (const value of ["", "https://zoom.us/", "https://zoom.us/j/abc", "https://zoom.us/s/000000000",
    "http://zoom.us/j/000000000", "https://zoom.us.example.invalid/j/000000000",
    "https://zoom.us/j/000000000?zak=sample", "https://meet.google.com/abc-defg-hij"]) {
    assert.equal(validJoiningLink(value, "Zoom"), false);
  }
  const link = "https://us02web.zoom.us/j/00000000000?pwd=example";
  assert.equal(validJoiningLink(link, "Zoom"), true);
  assert.equal(validJoiningLink("https://meet.google.com/abc-defg-hij", "Google Meet"), true);
  assert.equal(validJoiningLink("https://teams.microsoft.com/meet/00000000000", "Microsoft Teams"), true);
  const booked = changeCall(appointment("Not invited"), { action: "book", slot: first, joiningLink: link });
  assert.ok(!JSON.stringify(activityEntries([booked])).includes(link));
});

test("portal states without a booking render without a slot or a made-up date", () => {
  for (const status of ["hidden", "finished"]) {
    assert.equal(renderCard(ClientAppointment, { status, slot: null }), "");
  }
  for (const [status, action] of [["invited", "Choose a time"], ["cancelled", "Book again"]]) {
    const html = renderCard(ClientAppointment, { status, slot: null });
    assert.ok(html.includes(action));
    assert.doesNotMatch(html, /Join Zoom|Manage|undefined/);
  }
});

test("only the existing booking shows an appointment date and management action", () => {
  const html = renderCard(BookingNotice, { issue: "duplicate", slot: moved });
  assert.ok(html.includes(moved.day) && html.includes(moved.time));
  assert.match(html, /Manage booking/);
  assert.doesNotMatch(html, /Request a new link/);
  for (const issue of ["expired", "withdrawn", "requested", "offline", "unavailable", "contact"]) {
    assert.doesNotMatch(renderCard(BookingNotice, { issue }), /Manage booking|hw-cal-month/);
  }
});

test("link and availability problems offer distinct recovery actions", () => {
  assert.match(renderCard(BookingNotice, { issue: "expired" }), /Request a new link/);
  assert.match(renderCard(BookingNotice, { issue: "offline" }), /Check again/);
  assert.match(renderCard(BookingNotice, { issue: "unavailable" }), /Ask Alex to contact me/);
  for (const issue of ["requested", "contact", "withdrawn"]) {
    assert.doesNotMatch(renderCard(BookingNotice, { issue }), /<button/);
  }
});
