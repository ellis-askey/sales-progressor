// Run with node --import tsx --test __tests__/canonical-appointment-booking.test.cjs
const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  activityEntries, appointment, changeCall, first, moved, host, introFixture,
} = require("../app/dev/canonical/appointments/fixtures.js");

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
    const { validJoiningLink } = require("../components/appointments/Appointment.tsx");
    return { ClientAppointment, BookingNotice, ClientExamples, validJoiningLink };
  } finally {
    if (css) require.extensions[".css"] = css;
    else delete require.extensions[".css"];
  }
}
const { ClientAppointment, BookingNotice, ClientExamples, validJoiningLink } = loadCards();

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
