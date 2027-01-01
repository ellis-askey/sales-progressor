-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-enquiry-progress', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w055', 3, 'jan04-enquiry-actions', 'retry',
    'Check what remains unanswered before confirming the whole step. A connected assistant can show the current buyer’s activity and prepare an edit to the outstanding note. Review the old and new text in TSP before saving. Changing this note leaves the step open.',
    'Check the current buyer’s activity and what is still unanswered. With file editing access, you can ask a connected assistant to change the outstanding note. Review the old and new wording in TSP. The enquiry stays open. For partial replies, full replies or further questions, check the clients and the portal wording in TSP before approving. Clients may also get a phone alert. Your internal note stays private. Partial replies restart the reply clock and keep the promised date and the same solicitor. Full replies go to the buyer’s solicitor. Further questions go to the seller’s solicitor. A correction to who should reply keeps the clock running. Confirm satisfaction separately when every question is answered. If there has been a new reply, review the latest position first.',
    'Explain each event and which clients can be updated. Distinguish an internal note, a correction, a genuine reply and a separate approval to close the enquiry.',
    ('fcbad463' || '42f5e9e8' || 'a786d7c2' || '3eb4d01c' || '2780f72c' || 'f9e1f4f4' || '61626542' || '97977b70'),
    ('876d51ae' || '858b4214' || '9e0a3e06' || '03d58a14' || '3e3b53fa' || '1152dd23' || 'a3723c49' || '900c3d87'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
