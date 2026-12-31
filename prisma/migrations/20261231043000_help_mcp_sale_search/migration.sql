-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-sale-search', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('files.find', 1, 'd94e4ab8', 'filter',
    'Open your files and clear the search and any filters. Check the other lists if the sale is on hold, completed or withdrawn.',
    'Open your files and clear the search and any filters. Check for sales on hold, completed or withdrawn. In a connected assistant, ask for the address or postcode and the sale status. Ask for the next page if there are more matches. You can limit the results to sales you own or progress.',
    'Professional users in their own scope. Apply status and personal filters before paging. A new page never overrides current ownership, assignment or firm access.',
    ('709db859' || '6139c6d7' || '8085de98' || '7a892b8e' || '6975d15f' || '6996451d' || '1fe613af' || '95289131'),
    ('52abfa63' || 'ae8a52b3' || 'e18e0d19' || '0dfadccb' || 'cc1406c1' || '754d8777' || '138fa852' || 'b69b8b52'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
