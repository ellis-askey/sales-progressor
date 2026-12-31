import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

const checker = resolve("scripts/check-milestone-authority-writes.mjs");
const date = "db.milestoneCompletion.updateMany({where:{id}, data:{expectedDate: hold}})";
const booking = "tx.milestoneCompletion.updateMany({where:{id}, data:{awaitingBookingConfirmation: false}})";

const expected = date.replace("hold", "next ? new Date(next) : null");
function check(reschedule: string, release: string, extra = "", search = expected) {
  const parent = resolve(tmpdir());
  const dir = mkdtempSync(join(parent, "tsp-write-guard-"));
  try {
    for (const path of ["app", "lib/services", "prisma"]) mkdirSync(join(dir, path), { recursive: true });
    writeFileSync(join(dir, "lib/services/chase-reschedule.ts"), reschedule);
    writeFileSync(join(dir, "lib/services/mcp-booking.ts"), release);
    writeFileSync(join(dir, "lib/services/mcp-search-dates.ts"), search);
    writeFileSync(join(dir, "lib/services/new-path.ts"), extra);
    return execFileSync(process.execPath, [checker], { cwd: dir, encoding: "utf8", stdio: "pipe" });
  } finally {
    if (dirname(resolve(dir)) === parent && dir.startsWith(join(parent, "tsp-write-guard-"))) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
}

it("rejects authority writes, other fields and extra writes in the search date path", () => {
  expect(() => check(date, booking, "", expected.replace("null", 'null, state: "complete"'))).toThrow(/AUTHORITY-WRITE/);
  expect(() => check(date, booking, "", expected.replace("expectedDate", "eventDate"))).toThrow(/UNREVIEWED-METADATA-WRITE/);
  expect(() => check(date, booking, "", expected + "\n" + expected)).toThrow(/UNREVIEWED-METADATA-WRITE/);
});

it("limits the adapters to one reviewed metadata write each", () => {
  expect(check(date, booking)).toContain("guard passed");
  expect(() => check(booking, date)).toThrow(/UNREVIEWED-METADATA-WRITE/);
  expect(() => check(date, booking + "\n" + booking)).toThrow(/UNREVIEWED-METADATA-WRITE/);
  expect(() => check(date, booking, booking)).toThrow(/UNDOCUMENTED-WRITE-SITE/);
});

it("rejects an authority change or extra field even when clearing a booking hold", () => {
  expect(() => check(date, booking.replace("false", 'false, state: "complete"'))).toThrow(/AUTHORITY-WRITE/);
  expect(() => check(date.replace("hold", 'hold, state: "not_required"'), booking)).toThrow(/AUTHORITY-WRITE/);
  expect(() => check(date, booking.replace("false", "false, ...other"))).toThrow(/UNREVIEWED-METADATA-WRITE/);
});
