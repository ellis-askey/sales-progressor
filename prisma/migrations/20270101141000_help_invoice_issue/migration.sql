-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-invoice-issue', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w099', 4, 'jan04-invoice-settings', 'start',
    'Open Invoices in Settings and check the client, invoice number, period and amount. With Business administration an owner can ask a connected assistant to check the list, totals and schedule or prepare a change. Automatic monthly sending can issue and email the previous month’s invoices on the first. Completion reminders are a separate choice. For the layout you can choose a template, font, colour, logo visibility and sale price or exchange date columns. Review and approve each change separately in TSP. Preview the result there. Keep logo uploads, wording and all payment details in TSP.',
    'Open Invoices in Settings and check the client, invoice number, period and amount. With Business administration an owner can ask a connected assistant to check the list, totals and schedule or prepare a change. Automatic monthly sending can issue and email the previous month’s invoices on the first. Completion reminders are a separate choice. For the layout you can choose a template, font, colour, logo visibility and sale price or exchange date columns. Review and approve each change separately in TSP. Preview the result there. Keep logo uploads, wording and all payment details in TSP. For this month’s bill ask about one active client. With write access, check the director, amount, email and PDF description in TSP. Approve each send separately, including a copy where available. A test hold sends nothing. Check the ledger before trying again.',
    'Owners can review a single current client bill and separately authorise issue or an eligible resend. The director and PDF stay in TSP. Intercepted approvals never issue or send.',
    ('e0d4d7bb' || '8f74fa3a' || 'dc2d4564' || '4dc8ef6e' || '83df888b' || '1f585f78' || '0514eb65' || '806415d0'),
    ('bfdd5319' || '72ecc568' || '14660952' || '47771a70' || 'f612bab7' || '0c557dfe' || 'a6ce6b08' || 'edbc96a0'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
