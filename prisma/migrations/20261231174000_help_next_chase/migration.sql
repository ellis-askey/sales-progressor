-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-chase-controls', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w053', 4, 'jan04-trial-checks', 'finish',
    'On a self-managed sale, agency users with file access can ask a connected assistant for the Chase timeline. A team chase can be a phone call. “Manual chase recorded” means someone logged contact. It does not send an email. Check correspondence for delivery evidence.',
    'On a self-managed sale, agency users with access can ask for the Chase timeline. “Manual chase recorded” can mean a phone call. Check a saved email separately for delivery. Open a planned chase for a forecast. After you approve in TSP, a skip lasts once. Wording changes stay until changed or reset. Reset clears both the wording and the skip.',
    'Agency directors and negotiators with access to the self-managed file. Check the stored message, planned recipient, one-time skip, undo, persistent edit, reset and independent approval. No immediate send.',
    ('8358753f' || '6c41d59d' || '5bcebfa3' || '2e9735bd' || 'f0e2a176' || 'a6d71a4d' || 'f371c707' || 'b135375e'),
    ('cacd0be9' || '23875674' || '8d50f7bb' || '039d63c0' || '95197510' || '8c2f9f54' || 'd075a676' || 'f2ed8c45'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
