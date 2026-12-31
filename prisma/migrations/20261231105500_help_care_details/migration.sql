-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-care-details', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w061', 1, 'd94e4ab8', 'finish',
    'Add the person’s name and a usable contact method. Save and check the details for each joint client.',
    'Give each person a name and at least one way to reach them. If you use an assistant, check the named buyer or seller and both contact fields in TSP before approving. Ask only for the fields you want changed. Check any removal carefully. Review joint clients together and check the saved details before sending an email.',
    'Client Care users with access to this active file. A single approval covers the listed people on one side. A conflict prevents the whole change. No invitation or email is sent.',
    ('f367e453' || 'b05cc61a' || '319a2d54' || 'd829f0f9' || 'c586f5d5' || '67e58c5c' || '1125c6ad' || '83edc906'),
    ('f1111267' || 'f468697c' || '55f4f86c' || 'aa76ddca' || '4bd196b7' || 'd0a0a891' || '235ec706' || 'd5470fa8'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
