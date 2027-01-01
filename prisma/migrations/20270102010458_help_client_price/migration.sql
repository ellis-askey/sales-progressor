-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-client-price', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w093', 5, 'jan04-client-import', 'finish',
    'Finish active and on-hold sales before removing an agency. Rates and history stay. Reinstate it to work together again. With Business administration, owners can ask an assistant to prepare these changes or correct a pending agency name they set up. Check incoming introductions in Clients. Approve acceptance or decline in TSP. The director can receive an email. Connecting assigns no sales. Check previous rates. Review any signature changes for the named client. Tests go to the owner. Upload images in TSP. Owners can bring in existing client sales without a price. Check pricing and your plan first. The first import starts a 48-hour window for the business. Check historical dates and paired steps. Keep exchange separate. The £5 sale fee applies at exchange. Approve each import in TSP. Add contacts afterwards. Never leave out a known price.',
    'Finish active and on-hold sales before removing an agency. Rates and history stay. Reinstate it to work together again. With Business administration, owners can ask an assistant to prepare these changes or correct a pending agency name they set up. Check incoming introductions in Clients. Approve acceptance or decline in TSP. The director can receive an email. Connecting assigns no sales. Check previous rates. Review any signature changes for the named client. Tests go to the owner. Upload images in TSP. Owners can bring in existing client sales. Check the price in pounds. Leave it blank only if unknown. Check pricing and your plan first. The first import starts a 48-hour window for the business. Check historical dates and paired steps. Keep exchange separate. The £5 sale fee applies at exchange. Approve each import in TSP. Add contacts afterwards.',
    'W093 finish. Owners can include the agreed price in Clients or through chat and check the full amount. Existing imports are unchanged.',
    ('48bf6cbf' || 'beb81dd2' || '19801049' || '68ddc52a' || '08446db7' || '250ef15e' || '8a7fd879' || '5e19d99d'),
    ('d72e55b5' || 'ed3c8998' || 'f01ab5bf' || '14b9ed42' || '36bae016' || '4fe149bc' || '8fd9621f' || 'b01dc82c'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
