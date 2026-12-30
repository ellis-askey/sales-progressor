-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-sale-import', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w020', 2, 'd94e4ab8', 'finish',
    'Record the steps you can verify and use the actual dates where known. Review the outstanding work after saving.',
    'Record only steps you can verify, using their actual dates. If your agency has migration access, a connected assistant can prepare a self-managed sale for you. Confirm the property, people and dates in TSP. Client emails stay paused. Check outstanding work after saving. For a duplicate, file upload, chain or another managing agent, use TSP.',
    'January MCP. Only enabled agency directors and negotiators can import. Verify historical dates, approved steps, duplicates and held emails.',
    ('b0c1781a' || 'a89fe0c0' || '5962d121' || '45657166' || '7bab855b' || '2e62509c' || 'ca7c7d61' || '8a09d7ff'),
    ('c9024dc2' || 'd39aded8' || 'e181860d' || '4203ccef' || '2233bc48' || '6961b44d' || 'e379ba48' || '63243902'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
