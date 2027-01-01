-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-first-sale', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w008', 2, 'jan04-own-connections', 'finish',
    'Ask your assistant about setup with Personal settings and drafts. The agency checklist uses sales you work on. A contact email does not prove the portal was shared. After 14 days the theme and email steps can count as complete automatically. Check the sending address separately in TSP. Use New sale when you have a real instruction.',
    'Ask your assistant how to start your first sale. Examples and demos are for practice. Check your assignments and look for an existing file first. If you claimed the sale, open that file. For a new instruction, use New sale. A progression business needs a linked client with a rate. Ask the owner to set this up in Clients. With Personal settings and drafts, ask about the agency checklist. It uses sales you work on. A contact email does not prove the portal was shared. After 14 days the theme and email steps can count as complete automatically. Check the sending address separately in TSP.',
    'W008 finish. Give agency users and business members the first step for their access. Check claimed files, rate setup and blocked paths without creating records or sharing client names. Keep personal checklist access separate.',
    ('3992dcc5' || 'd71c552e' || '34fb1f4e' || '45f1658e' || 'df11d40a' || '92c8bcae' || 'd0ce1e84' || '8bc28b6a'),
    ('0b2c757a' || '26222b53' || '8457c02b' || '2173b764' || '2d546f7f' || '2381d719' || 'c3f6fbe8' || '379b701b'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
