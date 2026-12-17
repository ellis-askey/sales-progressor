-- psql, one authorised progression business at a time. Set business_id and period (YYYY-MM).
-- No contact data. This is an inventory, never an agreement reconstruction.
BEGIN READ ONLY;
SET LOCAL statement_timeout = '30s';
WITH bound AS (
  SELECT to_date(:'period' || '-01', 'YYYY-MM-DD') AS first_day
), sales AS (
  SELECT t.id,t."agencyId",t.status,t."createdAt",t."exchangedAt",t."completionDate",
    t."progressionBusinessId",t.tenure, to_jsonb(t)->'clientFeeTerms' AS terms,
    COALESCE(t."priceAtExchange", t."purchasePrice") AS price,
    b."billAtCompletion" AS completion_basis,
    CASE WHEN b."billAtCompletion" THEN
      CASE WHEN t.status='completed' THEN t."completionDate" END
    ELSE t."exchangedAt" END AS bill_at
  FROM "PropertyTransaction" t JOIN "ProgressionBusiness" b ON b.id=t."progressionBusinessId"
  WHERE t."progressionBusinessId"=:'business_id' AND NOT t."isDemo"
), review AS (
  SELECT s.*, CASE
    WHEN terms IS NULL OR terms='null'::jsonb THEN 'no agreement'
    WHEN terms->>'type' IN ('flat','percent','tiered','tenure') THEN 'validate captured model'
    ELSE 'unrecognised model' END AS evidence,
    CASE WHEN completion_basis AND status='completed' AND "completionDate" IS NULL THEN 'undated completion'
      WHEN bill_at >= (first_day::timestamp AT TIME ZONE 'Europe/London') AT TIME ZONE 'UTC'
        AND bill_at < ((first_day+interval '1 month') AT TIME ZONE 'Europe/London') AT TIME ZONE 'UTC'
        THEN 'in billing period'
      ELSE 'outside period' END AS period_scope
  FROM sales s CROSS JOIN bound
)
SELECT row_to_json(record) FROM (SELECT 'sale' AS kind, r.tenure, r.id, r."agencyId", r.status, r."createdAt", r."exchangedAt", r."completionDate",
  r.period_scope, r.evidence, r.terms, r.price, i.id AS period_document, i.status AS document_status,
  count(*) OVER (PARTITION BY r."agencyId",r.period_scope,r.evidence) AS group_count
FROM review r LEFT JOIN "ClientInvoice" i
 ON i."progressionBusinessId"=r."progressionBusinessId" AND i."agencyId"=r."agencyId"
 AND i."periodKey"=:'period'
ORDER BY r."agencyId",r.period_scope,r.evidence,r.id) record;
-- The period document is contextual evidence only. It does not prove line membership.
SELECT row_to_json(record) FROM (SELECT 'ledger' AS kind, id,"agencyId","periodKey",status,"lineCount","subtotalPence","vatPence","totalPence",
  CASE WHEN jsonb_typeof(snapshot->'input'->'lines')='array'
       THEN jsonb_array_length(snapshot->'input'->'lines')="lineCount" ELSE false END AS has_line_count
FROM "ClientInvoice" WHERE "progressionBusinessId"=:'business_id' AND "periodKey"=:'period') record;
ROLLBACK;
