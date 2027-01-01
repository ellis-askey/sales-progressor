-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-chain-delivery', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w048', 6, 'jan04-chain-composer', 'finish',
    'Check the side and date. Confirming or undoing a step can affect readiness. Marking a link chased records contact. To email the agent, ask for an update from the unclaimed sale immediately above or below yours. When your buyer and seller are ready, you can also ask another agent in the chain about exchange. Check the property, agent and any clients you want to copy. Approve a TSP draft and the finished email separately. A repeat within six hours needs a new review. A held email leaves the chase time alone. If delivery is uncertain, check before trying again. Open your own email app from TSP. For a group email, choose the chain agents and solicitors separately. A ready link does not exchange your sale. Check the buyer or seller side before removing your team’s solicitor note. The appointed solicitor on the sale stays the same. A suggestion from another file may still appear.',
    'Check the side and date. Confirming or undoing a step can affect readiness. Recording a chase marks contact without sending an email. Ask for an update from the unclaimed sale immediately above or below yours. When your buyer and seller are ready, you can ask another agent in the chain about exchange. Check the property, agent and clients to copy. Approve the TSP draft and finished email separately. A repeat within six hours needs new approval. A held email leaves the chase time alone. A blocked automatic update does not count as sent. If unsure, check before retrying. Open your email app from TSP. Choose each agent and solicitor for a group email. Marking a link ready does not exchange your sale. Check the side before removing your team’s solicitor note. The appointed solicitor stays the same. A suggestion from another file can still appear.',
    'W048 finish. A manual chase records contact without sending. Distinguish blocked automatic updates from accepted handoffs and link readiness from exchange.',
    ('10ca59a3' || '1ca7bd0b' || '870350fa' || '6d7a3f2a' || '751487d5' || 'daec359d' || 'd970f92e' || 'ca4a47f5'),
    ('d1c3841a' || '07a0d123' || '6777428e' || '6db7a095' || '238e9624' || 'becf7f65' || 'e61fc194' || 'c6a5ae12'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
