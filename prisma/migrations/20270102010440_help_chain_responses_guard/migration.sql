-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-chain-replies', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w028', 7, 'jan04-chain-responses', 'finish',
    'Check the chain and reminders before approving. A hold date prompts a review. To change or clear the date or reason, ask your connected assistant to check the open hold. Review one change at a time in TSP. Check the On hold or Withdrawn list and any pending messages. Resume only when the same buyer is returning. If you answer a chain notice through an assistant, check the affected positions. Waiting can pause the file until review. Finding a new buyer or purchase can pause it without a date. An existing hold keeps its date. Choosing to proceed without an onward purchase leaves the sale in place. Withdrawing from the notice through chat withdraws the whole sale, closes any open hold and enquiries and cancels buyer reminders and client chases. Check whether notifications will be queued.',
    'Check the chain and reminders before approving. A hold date prompts a review. To change or clear the date or reason, ask your connected assistant to check the open hold. Review one change at a time in TSP. Check the On hold or Withdrawn list and any pending messages. Resume only when the same buyer is returning. Before you answer a chain notice, check the affected positions. A dated wait can pause the file until review. Finding a new buyer or purchase can pause it without a date. An existing hold keeps its date. Choosing to proceed without an onward purchase leaves the sale in place. Withdraw too withdraws the whole sale, closes open holds and enquiries and cancels buyer reminders and pending chases. Check whether notifications will be queued.',
    'W028 finish. Explain the same full withdrawal and distinction between a buyer and an onward purchase for both entry points.',
    ('e6139500' || 'b4531de9' || '821f90c2' || '41d232be' || '256ecb4c' || '4f6bee08' || '2ec54baa' || 'd61fea6a'),
    ('1d9e85ec' || 'd060b9af' || '92503e35' || '619e9342' || 'b0135e10' || 'ca8d05bb' || 'e2986a06' || 'c7bb8b80')),
  ('help.w046', 5, 'jan04-chain-responses', 'start',
    'Select the neighbouring property. A person still looking or selling is a client. Add the property and confirm its agent before using an assistant to invite them. Check the agency, property, recipient and information being shared. If the address or agent changes, ask for another preview. Approve the invitation in TSP. If an agent declines, you can ask your assistant to clear your own banner. This leaves the invitation declined. A chain warning is separate. Ask for your notices on that sale. Only the named recipient can answer a current warning. Read the consequences and approve one response in TSP. A new buyer or shorter chain may leave nothing to answer.',
    'Select the neighbouring property. A person still looking or selling is a client. Add the property and confirm its agent before using an assistant to invite them. Check the agency, property, recipient and information being shared. If the address or agent changes, ask for another preview. Approve the invitation in TSP. If an agent declines, you can ask your assistant to clear your own banner. This leaves the invitation declined. A chain warning is separate. Ask for your notices on that sale. Only the named recipient can answer a current warning. Read the consequences and approve one response in TSP. A new buyer or shorter chain may leave nothing to answer. Reload if your sale or the notice changes. Withdraw too closes the sale. Find a new purchase records the loss of the onward purchase when it opens a hold.',
    'W046 start. Refuse repeated, superseded or inaccessible notices and explain which sale a reply changes.',
    ('c69c896d' || '1b967b70' || 'bd8afa33' || '987bfada' || '7f012f3e' || '4d5e9c77' || '4a872968' || '7fe9e055'),
    ('85266cab' || '5927f584' || '61a56dae' || 'f2f12533' || 'cc5d2651' || '27283ff6' || '848df359' || 'ea4f3227'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
