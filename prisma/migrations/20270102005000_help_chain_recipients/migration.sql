-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-chain-recipients', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w048', 7, 'jan04-chain-delivery', 'finish',
    'Check the side and date. Confirming or undoing a step can affect readiness. Recording a chase marks contact without sending an email. Ask for an update from the unclaimed sale immediately above or below yours. When your buyer and seller are ready, you can ask another agent in the chain about exchange. Check the property, agent and clients to copy. Approve the TSP draft and finished email separately. A repeat within six hours needs new approval. A held email leaves the chase time alone. A blocked automatic update does not count as sent. If unsure, check before retrying. Open your email app from TSP. Choose each agent and solicitor for a group email. Marking a link ready does not exchange your sale. Check the side before removing your team’s solicitor note. The appointed solicitor stays the same. A suggestion from another file can still appear.',
    'Recording a chase marks contact without emailing. Check the side and date before confirming or undoing a step. Ready does not mean exchanged. Ask the agent immediately above or below for an update. When both sides are ready, ask another agent about exchange. Check clients to copy. Approve the draft and final email separately. A repeat within six hours needs fresh approval. A held email leaves the chase time alone. For group emails choose each agent and solicitor. Use TSP to open your mail app. Check the side before removing a solicitor note. The appointment stays and another file may still suggest it. Automatic updates follow the managing progression company’s setting or your agency’s for its own sales. TSP rechecks the step, current client and invited agent. It skips outdated updates. Check before retrying an uncertain send.',
    'W048 finish. Recheck the confirmed step, client, invited neighbour and responsible business at handoff. Keep the existing manual chase and readiness rules.',
    ('d1c3841a' || '07a0d123' || '6777428e' || '6db7a095' || '238e9624' || 'becf7f65' || 'e61fc194' || 'c6a5ae12'),
    ('722337fc' || 'f6d13c8b' || '329280d9' || '6895e0a2' || 'e8e7c563' || '9bc793bc' || 'f59a0932' || 'ef8390d9'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
