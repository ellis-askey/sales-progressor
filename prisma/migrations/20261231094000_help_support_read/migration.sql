-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-support-read', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w108', 4, 'jan04-opt-ins', 'finish',
    'With Support access, a connected assistant can show your organisation’s conversations. Check the text and approve each new conversation or reply in TSP. Marking a conversation read affects your team and needs separate approval. Use TSP for attachments. Share only what support needs.',
    'With Support access, a connected assistant can show your organisation’s conversations. Approve each new conversation or reply in TSP. Marking a conversation read affects your team and needs separate approval. A reply that arrives after your review stays unread. If the conversation changes, check it again. Use TSP for attachments.',
    'Agency and progression professionals. Explicitly review the current message before clearing the shared count. Later replies stay unread. Internal notes remain hidden.',
    ('44d980b3' || '0980fdeb' || '35b8c50f' || '1d4c9592' || '3dd5549e' || 'e0193a73' || '5a2b4bb5' || '4717103f'),
    ('a1566c10' || 'f4b1499e' || 'ca67b205' || '1e54f010' || '4984ba8a' || '9e81eaaf' || '506ffa67' || 'd42d5e19'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
