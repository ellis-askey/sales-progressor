-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-chain-group-drafts', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w067', 5, 'jan04-chain-composer', 'start',
    'Open the message and choose Reply if offered. For a separate conversation, choose New email and select the correct file. To send access instructions for a survey, start from the confirmed booking. Check the firm, the buyer copied in, the visit date and any phone number before approving in TSP. For a group email, ask your assistant for the agents and solicitors on the chain. Select the people to include in To, Cc or Bcc. Ask to include your sale’s progress only if you want to share it. Check the names, addresses, subject, message, progress and timing in TSP before approving. A changed buyer, recipient or shared update can stop delivery. Check the queue before asking for a fresh draft. A group email does not log a chase.',
    'Open the message and choose Reply if offered. For a separate conversation, choose New email and select the correct file. To send access instructions for a survey, start from the confirmed booking. Check the firm, the buyer copied in, the visit date and any phone number before approving in TSP. For a group email, ask your assistant for the agents and solicitors on the chain. Clients are excluded from the agent list. Select the people to include in To, Cc or Bcc. Share our latest uses the current buyer’s progress. Check it before adding it. Check the names, addresses, subject, message, progress and timing in TSP before approving. A changed buyer, recipient or shared update can stop delivery. Check the queue before asking for a fresh draft. A group email does not log a chase.',
    'W067 start. TSP and chat use the current buyer for new group drafts and remove client addresses from the agent choices.',
    ('3517e1e7' || '12c5cfbf' || '0dcf8095' || 'bca0037f' || 'd9e22a8d' || '4760f1d5' || 'e524ced2' || '2232512e'),
    ('12646858' || '5d60651c' || '71e5974c' || '021d1b41' || '68bfe0e8' || 'e2646606' || 'c5712a49' || '043693b5')),
  ('help.w048', 9, 'jan04-chain-client-copies', 'finish',
    'Mark as chased records contact without email. Check the side and date before confirming or undoing a step. Ready does not mean exchanged. Ask the agent above or below for an update. When both sides are ready, ask another agent about exchange. Check the clients to copy. Only eligible current clients appear. Reopen if recipients change. In chat approve the draft and final email separately. Only an accepted send counts. Check before retrying an uncertain send. A repeat within six hours needs fresh approval. Opening your mail app only prepares a draft. For group emails choose each agent and solicitor. Removing a solicitor note leaves the appointment in place. Another file may still suggest it. Automatic updates use the managing progression company’s setting or the agency’s for its own sales. TSP checks the step, current client and invited agent and skips outdated updates.',
    'Mark as chased records contact without email. Check the side and date before confirming or undoing a step. Ready does not mean exchanged. Ask the agent above or below for an update. When both sides are ready, ask another agent about exchange. Check the clients to copy. Only eligible current clients appear. Reopen if recipients change. In chat approve the draft and final email separately. Only an accepted send counts. Check uncertain sends before retrying. A repeat within six hours needs fresh approval. Opening your mail app only prepares a draft. Group emails exclude clients from the agent list. Removing a solicitor note leaves the appointment in place. Another file may still suggest it. Automatic updates use the managing progression company’s setting or the agency’s for its own sales. TSP checks the step, current client and invited agent and skips outdated updates.',
    'W048 finish. A client who is still looking for a property is not another agent. A new draft cannot import that address from a chain placeholder.',
    ('3c2621a7' || '14036d80' || '37aef088' || 'd353c2db' || '29058cf6' || '7fd81a03' || 'bb0994a8' || 'bf5f9989'),
    ('86f8bb70' || '32dbac6e' || 'c28a008e' || 'c5894cbd' || 'eb9f90a3' || '3854271c' || '1a868528' || 'be84d484'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
