// Run with node --import tsx --test __tests__/canonical-appointment-booking.test.cjs
const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  activityEntries, appointment, changeCall, first, moved, introFixture,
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
