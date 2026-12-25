import { clientCareSummary } from "@/components/hub/client-care-summary";
import { type Side, today } from "@/components/focus/client-care/care";

function side(id: string, extra: Partial<Side> = {}): Side {
  return {
    id,
    people: [{ name: "Sam", email: "sam@example.com", phone: "" }],
    address: "1 Test Road",
    side: "Buyer",
    town: "Bath",
    photo: null,
    events: [],
    started: "2026-12-11",
    ...extra,
  };
}
const summary = (...rows: Side[]) => clientCareSummary({ day: today, interval: 5, rows });

test("counts a joint side once, hides private details, orders overdue first and keeps later pages available", () => {
  const data = summary(
    side("today"),
    side("paused", { paused: true }),
    side("missing", { people: [], started: "2026-11-02" }),
    side("late", {
      started: "2026-12-01",
      people: [...side("test").people, { name: "Jo", email: "jo@example.com", phone: "" }],
    }),
    side("other", { events: [{ kind: "auto", title: "private", at: today }] }),
  );
  expect(data).toMatchObject({ paused: 1, overdue: 2, today: 2 });
  expect(data.items.map((i) => i.id)).toEqual(["late", "today", "other", "missing"]);
  expect(data.items[0].names).toEqual(["Sam", "Jo"]);
  expect(JSON.stringify(data)).not.toMatch(/example.com|private/);
});
test("honours contact intervals, deferrals, and the next working day", () => {
  const events: Side["events"] = [{ kind: "personal", title: "Call", at: "2026-12-07" }];
  const data = summary(
    side("normal", { events }),
    side("later", { events, interval: 10 }),
    side("deferred", { until: "2026-12-15" }),
  );
  expect(data.items.map((i) => i.id)).toEqual(["normal"]);
  expect(data.next).toBe("15 Dec");
  expect(summary(side("paused", { paused: true }))).toMatchObject({ paused: 1, total: 1, items: [] });
  expect(summary()).toMatchObject({ total: 0, items: [] });
});
