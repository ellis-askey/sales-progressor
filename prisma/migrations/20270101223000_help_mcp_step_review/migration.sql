-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-step-corrections', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w037', 2, 'jan04-mortgage-steps', 'start',
    'Open the step. Choose Not required only if it does not apply. To reverse a confirmation, read the effects on later steps before accepting.',
    'Open the step. Choose Not required only if it does not apply. To reverse a confirmation, read the effects on later steps before accepting. When using a connected assistant, check the property, current buyer and affected steps in TSP. If the buyer or checklist has changed, ask for a fresh review. Undoing a step cannot recall a delivered email.',
    'W037 start. A decision to skip, reinstate or undo applies to the reviewed sale and buyer. Check the affected steps by name. Earlier decisions are unavailable after a change. File editors only.',
    ('291a22be' || 'af0143bb' || 'de8dce06' || '953d7148' || 'cdb63d13' || '6f244b0b' || '980d2eb8' || 'f55ef142'),
    ('a81d5888' || 'bc98a948' || '4ac991f7' || '1773baa1' || 'e776052f' || '638b6d54' || 'a2df2e33' || '35be18fa'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
