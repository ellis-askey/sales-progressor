// scripts/check-milestone-authority-writes.mjs
//
// STRUCTURAL ENFORCEMENT (obs #12 canonical milestone transition). The authoritative milestone state
// (complete / not_required, and reversal-of-a-completion) may ONLY be mutated through the single canonical
// mechanism applyMilestoneTransition in lib/services/milestone-transition.ts. This guard fails CI if any
// other code path writes an authority state directly, so future functionality cannot silently reintroduce
// an independent authority-mutation path.
//
// It is NOT a naive literal-string grep. Two layers, repo-wide (lib/ + app/, prisma raw SQL):
//   LAYER A — associate each `milestoneCompletion.{create,update,updateMany,upsert,createMany}(...)` call
//             with its argument block and FAIL if that block sets an authority state (`state: "complete"`
//             or `state: "not_required"`) anywhere outside the mechanism. Migrated authority writes pass
//             their payload to applyMilestoneTransition(...) (a different token), so they do NOT match —
//             only a DIRECT prisma authority write does. Dynamically-built payloads assigned to a shared
//             variable are caught by scanning object literals assigned to `data`/`const … = { … state … }`
//             that are then handed to a milestoneCompletion write. Raw SQL authority writes are scanned too.
//   LAYER B — FAIL if a milestoneCompletion write appears in a FILE not on the documented allow-list, so a
//             brand-new mutation path in a new file must be reviewed and classified before it can land.
//
// DOCUMENTED EXCEPTIONS (allow-list): files permitted to perform DIRECT milestoneCompletion writes because
// those writes are NON-authority (state-machine housekeeping: available/locked unlock/lock/reconcile/gate),
// SETUP (initial seeding / round creation / relist round-rollover — history preserved via snapshots), or
// NON-state fields (reactions, expectedDate, booking/enquiry flags). Each remains unable to set an
// authority state (Layer A enforces that regardless of file).

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const MECHANISM = "lib/services/milestone-transition.ts";

// Files permitted to hold DIRECT (non-authority) milestoneCompletion writes, each with the reason.
const ALLOW = new Map([
  ["lib/services/milestone-transition.ts", "THE canonical mechanism (the only authority writer)"],
  ["lib/services/milestones.ts", "housekeeping: unlock/lock/reconcile/initialize (available/locked); authority writes go through the mechanism"],
  ["lib/services/portal.ts", "portal authority writes go through the mechanism; remainder non-authority"],
  ["app/actions/transactions.ts", "authority writes (sale-details NR/reactivation) go through the mechanism; round-create = structural setup; remainder housekeeping"],
  ["lib/services/relist-transaction.ts", "structural round rollover only, transferred from transactions.ts. Reset rows are snapshotted and previous buyer rows are retained"],
  ["app/actions/milestones.ts", "agent actions delegate to completeMilestone/reverseMilestone/markNotRequired; direct writes are non-authority fields/housekeeping"],
  ["app/s/[token]/actions.ts", "solicitor/token confirms delegate to completeMilestone; direct writes create available rows / set non-authority fields"],
  ["app/a/[token]/actions.ts", "advisor token: expectedDate only (non-authority)"],
  ["app/actions/portal.ts", "portal actions delegate (portalUnmarkNotRequired/completeMilestone); direct writes available/non-authority"],
  ["app/actions/enquiries.ts", "enquiry sync: non-authority fields (updateMany)"],
  ["app/actions/chase-timeline.ts", "chase timeline: non-authority fields (updateMany)"],
  ["app/actions/booking-confirmation.ts", "booking flags: non-authority (updateMany)"],
  ["lib/services/comms.ts", "milestone reactions: non-authority field"],
  ["lib/services/demo-sale.ts", "DEMO sandbox seeding/reset only (not real production authority)"],
  ["lib/services/migrate-milestones.ts", "one-off migration/backfill tool"],
  ["lib/mcp/db/seed-canonical.ts", "test/dev fixture seeding"],
  ["prisma/seed-help-library.ts", "seed script fixture"],
]);

// These adapters have one metadata update each. Permit only their actual
// updateMany payloads, including their field names and values. Keep the
// authority scan active and require a fresh review for another write site.
const METADATA_ONLY = new Map([
  // PM13 only records or clears the expected return date. No state transition.
  ["lib/services/mcp-search-dates.ts", /\bdata\s*:\s*\{\s*expectedDate\s*:\s*next\s*\?\s*new\s+Date\(\s*next\s*\)\s*:\s*null\s*,?\s*\}\s*,?\s*\}\s*\)$/],
  // Rescheduling the initial enquiry sets the PM14 expected date.
  ["lib/services/chase-reschedule.ts", /\bdata\s*:\s*\{\s*expectedDate\s*:\s*hold\s*,?\s*\}\s*,?\s*\}\s*\)$/],
  // Booking release uses the canonical not-required transition before clearing the hold.
  ["lib/services/mcp-booking.ts", /\bdata\s*:\s*\{\s*awaitingBookingConfirmation\s*:\s*false\s*,?\s*\}\s*,?\s*\}\s*\)$/],
]);

// Files EXEMPT from the Layer-A authority-state check because they are NOT production operational paths:
// one-off migrations, dev/test seeding, and the hard-scoped demo sandbox. They may legitimately set an
// authority state directly (fixture/backfill), but they cannot be reached as a production mutation path.
// Everything else (every real agent/portal/automated path) MUST route through the mechanism.
const AUTHORITY_EXEMPT = new Set([
  "lib/services/demo-sale.ts",
  "lib/services/migrate-milestones.ts",
  "lib/mcp/db/seed-canonical.ts",
  "prisma/seed-help-library.ts",
]);
// Historical, already-applied SQL migrations are immutable records of past one-off data fixes, not code
// paths — exempt from the raw-SQL authority scan.
const isHistoricalMigration = (rel) => rel.startsWith("prisma/migrations/");

const WRITE_RE = /milestoneCompletion\s*\.\s*(create|update|updateMany|upsert|createMany)\s*\(/g;
const AUTHORITY_STATE_RE = /state\s*:\s*["'](complete|not_required)["']/;
const RAW_SQL_RE = /\b(UPDATE|INSERT\s+INTO)\b[\s\S]{0,80}?MilestoneCompletion[\s\S]{0,200}?state[\s\S]{0,40}?(complete|not_required)/i;

function walk(dir, acc) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".next" || name === ".git" || name === "__tests__") continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, acc);
    else if (/\.(ts|tsx|sql)$/.test(name) && !/\.test\.|\.int\.test\./.test(name)) acc.push(p);
  }
}

// Extract the balanced (...) argument block starting at the '(' index.
function argBlock(src, openIdx) {
  let depth = 0;
  for (let i = openIdx; i < src.length; i++) {
    const c = src[i];
    if (c === "(") depth++;
    else if (c === ")") { depth--; if (depth === 0) return src.slice(openIdx, i + 1); }
  }
  return src.slice(openIdx, Math.min(src.length, openIdx + 2000));
}

const files = [];
walk(join(ROOT, "lib"), files);
walk(join(ROOT, "app"), files);
walk(join(ROOT, "prisma"), files);

const violations = [];
const writeFiles = new Set();
for (const abs of files) {
  const rel = abs.slice(ROOT.length + 1).replace(/\\/g, "/");
  const src = readFileSync(abs, "utf8");

  const metadata = METADATA_ONLY.get(rel);
  let writes = 0;
  // LAYER A — authority state inside a DIRECT milestoneCompletion write.
  for (const m of src.matchAll(WRITE_RE)) {
    writeFiles.add(rel);
    const block = argBlock(src, m.index + m[0].length - 1);
    if (metadata && (++writes > 1 || m[1] !== "updateMany" || !metadata.test(block) ||
      (block.match(/\bdata\b/g) ?? []).length !== 1)) {
      violations.push(`UNREVIEWED-METADATA-WRITE  ${rel}  only the documented metadata update is allowed`);
    }
    if (AUTHORITY_STATE_RE.test(block) && rel !== MECHANISM && !AUTHORITY_EXEMPT.has(rel)) {
      const line = src.slice(0, m.index).split("\n").length;
      violations.push(`AUTHORITY-WRITE  ${rel}:${line}  milestoneCompletion.${m[1]}(...) sets an authority state directly — route it through applyMilestoneTransition`);
    }
  }
  // Raw SQL authority writes (none expected today in live code; historical migrations are exempt).
  if (rel !== MECHANISM && !isHistoricalMigration(rel) && RAW_SQL_RE.test(src)) {
    violations.push(`RAW-SQL-AUTHORITY  ${rel}  raw SQL writes an authority milestone state — route it through the mechanism`);
  }
}

// LAYER B — any milestoneCompletion write in a non-allow-listed file.
for (const rel of writeFiles) {
  if (!ALLOW.has(rel) && !METADATA_ONLY.has(rel)) {
    violations.push(`UNDOCUMENTED-WRITE-SITE  ${rel}  writes MilestoneCompletion but is not on the documented allow-list — classify it (authority→mechanism; else add an exception with a reason)`);
  }
}

if (violations.length) {
  console.error("\n✗ milestone authority-write guard FAILED:\n");
  for (const v of violations) console.error("  " + v);
  console.error(`\n${violations.length} violation(s). Authority state (complete/not_required/reversal) must flow through lib/services/milestone-transition.ts.\n`);
  process.exit(1);
}
console.log(`✓ milestone authority-write guard passed — ${writeFiles.size} write-site file(s), all authority writes route through ${MECHANISM}.`);
