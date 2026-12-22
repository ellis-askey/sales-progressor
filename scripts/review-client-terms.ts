// Reads newline-delimited JSON only. No DB client, provider or write operation.
import {readFileSync} from "node:fs";
import {validatedFeeTerms, assignedClientFee} from "../lib/progression/client-fees";

const counts = new Map<string,number>();
const seen = new Set<string>();
let holds = 0;
for (const line of readFileSync(0,"utf8").split(/\r?\n/)) {
  if (!line.trim()) continue;
  const row = JSON.parse(line);
  if (row.kind === "ledger") {
    if (!row.has_line_count || row.totalPence !== row.subtotalPence + row.vatPence) {
      holds++;
      console.log(JSON.stringify({ledger:row.id, issue:"Check issued snapshot and totals"}));
    }
    continue;
  }
  if (row.kind !== "sale" || !row.id || !row.agencyId || seen.has(row.id)
      || !["in billing period","outside period","undated completion"].includes(row.period_scope))
    throw new Error("Invalid or duplicate inventory row");
  seen.add(row.id);
  const terms = validatedFeeTerms(row.terms);
  const fee = terms ? assignedClientFee({
    clientFeeTerms:terms,priceAtExchange:null,purchasePrice:row.price,tenure:row.tenure
  }) : null;
  const reason = !terms ? "agreement evidence required" :
      fee === null ? "price required" : "calculable - confirm provenance";
  const hold = row.period_scope === "undated completion" ||
    (row.period_scope === "in billing period" && fee === null);
  if (hold) holds++;
  counts.set(reason, (counts.get(reason) ?? 0)+1);
  console.log(JSON.stringify({sale:row.id, agency:row.agencyId, scope:row.period_scope, reason,
    candidatePence:fee, reviewBeforeIssue:hold, periodDocument:row.period_document}));
}
if (!seen.size) throw new Error("No scoped sales returned. Verify scope before proceeding.");
console.error(JSON.stringify({sales:seen.size,counts:Object.fromEntries(counts),holds}));
if (holds) process.exitCode=2;
