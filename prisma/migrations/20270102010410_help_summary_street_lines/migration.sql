-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-summary-streets', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w022', 13, 'jan04-direct-updates', 'start',
    'Open the sale in Files and check the address and buyer. In Overview sellers can update their onward purchase and buyers their own sale. Check portal access and messages in TSP. In chat approve each public lookup in TSP. Check the building, postcode and services. Verify matches for flats. Agencies can check district sales. A saved File Summary may be old. To refresh it, review street lines and who can read it. AI uses sale facts and replaces the summary for everyone with access. Check dates against steps. In Activity check each client and the final words before approving a direct update in TSP. Only selected clients get it in Updates. A saved copy does not confirm receipt. Agency staff see shared updates. Private team notes stay with the progression team. Ask for a discussion for replies. Basic notes have no thread. Check alerts. Share a log separately with named clients.',
    'Open the sale in Files and check the address and buyer. In Overview sellers can update their purchase and buyers their sale. Check portal access and messages in TSP. In chat approve each public lookup in TSP. Check the building, postcode and services. Verify matches for flats. Agencies can check district sales. A saved File Summary may be old. Review refreshes in TSP. AI uses sale facts and clear street lines only, also for onward purchases. The new summary replaces the old one for all with access. Check dates against steps. In Activity check each client and the final words before approving a direct update in TSP. Only selected clients get it in Updates. A saved copy does not confirm receipt. Agency staff see shared updates. Private notes stay with your progression team. Use discussions for replies. Basic notes have no thread. Check alerts. Share a log separately with named clients.',
    'W022 start. Refresh uses the same address limit in TSP and the assistants. Use only a clear street line on both properties. Uncertain addresses are omitted. The existing cache is unchanged until a refresh.',
    ('f9a5a050' || 'cd80711a' || '93158b49' || 'f20c3768' || '8f17840b' || '07bbe6aa' || '28497605' || '1dd763df'),
    ('198da5d8' || '8c8aa33a' || '00b39aa0' || 'be8d5e0d' || '3706d612' || 'df7f6e8f' || '9c9d6b0b' || 'c93dbf52'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
