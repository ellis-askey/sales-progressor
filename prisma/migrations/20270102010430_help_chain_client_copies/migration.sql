-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-chain-client-copies', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w048', 8, 'jan04-chain-recipients', 'finish',
    'Recording a chase marks contact without emailing. Check the side and date before confirming or undoing a step. Ready does not mean exchanged. Ask the agent immediately above or below for an update. When both sides are ready, ask another agent about exchange. Check clients to copy. Approve the draft and final email separately. A repeat within six hours needs fresh approval. A held email leaves the chase time alone. For group emails choose each agent and solicitor. Use TSP to open your mail app. Check the side before removing a solicitor note. The appointment stays and another file may still suggest it. Automatic updates follow the managing progression company’s setting or your agency’s for its own sales. TSP rechecks the step, current client and invited agent. It skips outdated updates. Check before retrying an uncertain send.',
    'Mark as chased records contact without email. Check the side and date before confirming or undoing a step. Ready does not mean exchanged. Ask the agent above or below for an update. When both sides are ready, ask another agent about exchange. Check the clients to copy. Only eligible current clients appear. Reopen if recipients change. In chat approve the draft and final email separately. Only an accepted send counts. Check before retrying an uncertain send. A repeat within six hours needs fresh approval. Opening your mail app only prepares a draft. For group emails choose each agent and solicitor. Removing a solicitor note leaves the appointment in place. Another file may still suggest it. Automatic updates use the managing progression company’s setting or the agency’s for its own sales. TSP checks the step, current client and invited agent and skips outdated updates.',
    'W048 finish. Both agent chases recheck named copies. Opening a draft, a blocked address or an uncertain send leaves the chase time alone. Keep the separate manual action for contact actually made.',
    ('722337fc' || 'f6d13c8b' || '329280d9' || '6895e0a2' || 'e8e7c563' || '9bc793bc' || 'f59a0932' || 'ef8390d9'),
    ('3c2621a7' || '14036d80' || '37aef088' || 'd353c2db' || '29058cf6' || '7fd81a03' || 'bb0994a8' || 'bf5f9989'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
