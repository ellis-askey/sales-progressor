import assert from "node:assert/strict";
import test from "node:test";
import { reconciliationErrors, scopedPaths } from "./check-change.mjs";

const file = "components/chain/ExchangeChecklist.tsx";
const index = { readiness: { source: file, gallery: true, composition: { page: "/agent/chains" } } };
const body = lines => "## Canonical reconciliation\n" + lines + "\n## Verification\n";

test("scopes registered routes, shared sources and reconciled feature styles", () => {
  assert.deepEqual(scopedPaths([file, "app/agent/chains/new/page.tsx", "components/chain/new.css",
    "lib/services/chains.ts", "app/command/new/page.tsx"], index),
  ["app/agent/chains/new/page.tsx", file, "components/chain/new.css"]);
});

test("requires exact coverage and rejects unknown IDs or commented-out declarations", () => {
  assert.equal(reconciliationErrors([file], body("- shared | readiness | " + file + " | Same renderer"), index).length, 0);
  assert.equal(reconciliationErrors([file], body("- shared | unknown | " + file + " | Same renderer"), index).length, 2);
  assert.equal(reconciliationErrors([file], body("<!--\n- shared | readiness | " + file + " | Same renderer\n-->"), index).length, 1);
  assert.equal(reconciliationErrors([file], body("- local | - | " + file + " | Ordinary markup only"), index).length, 0);
  assert.equal(reconciliationErrors([file], body("- local | - | elsewhere.tsx | Ordinary markup only"), index).length, 1);
});
