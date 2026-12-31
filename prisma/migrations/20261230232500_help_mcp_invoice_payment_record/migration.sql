-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-invoice-status', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w099', 2, 'jan04-invoice-ledger', 'finish',
    'Match the payment to your records before marking it paid. Check the outstanding total afterwards.',
    'Match the payment to your records before marking an outstanding invoice as paid. To correct a mistake, choose Mark as unpaid. If you use a connected assistant, approve each change separately in TSP. This updates the record without moving money. Void invoices stay in the list for reference. Check the totals afterwards. A completion reminder lists the sales due tomorrow. Check the invoice itself to see which sales it covers.',
    'January review. Progression business owners record payments and corrections only against eligible invoices. The day-before reminder cannot establish the billing month.',
    ('93c5aba7' || '1e4d6c8f' || '01aa004b' || 'd3c8b0dc' || 'a324bc70' || '870e10bd' || '79a25dcf' || '7c110520'),
    ('10adce7e' || 'a1fe1a37' || '05af8578' || '8dba01d6' || 'faa23f53' || '933c4b85' || '71d23b5e' || 'c0be169e'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
