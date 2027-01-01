-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-chain-responses', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w028', 6, 'jan04-hold-details', 'finish',
    'Check the chain and reminders before approving. A hold date prompts a review. To change or clear the date or reason, ask your connected assistant to check the open hold. Review one change at a time in TSP. Check the On hold or Withdrawn list and any pending messages. Resume only when the same buyer is returning.',
    'Check the chain and reminders before approving. A hold date prompts a review. To change or clear the date or reason, ask your connected assistant to check the open hold. Review one change at a time in TSP. Check the On hold or Withdrawn list and any pending messages. Resume only when the same buyer is returning. If you answer a chain notice through an assistant, check the affected positions. Waiting can pause the file until review. Finding a new buyer or purchase can pause it without a date. An existing hold keeps its date. Choosing to proceed without an onward purchase leaves the sale in place. Withdrawing from the notice through chat withdraws the whole sale, closes any open hold and enquiries and cancels buyer reminders and client chases. Check whether notifications will be queued.',
    'Explain the signed-in response and its effects on holds, file status, work and chain positions. This describes the connector path only.',
    ('20e7220b' || '03cd8d83' || '4eb23e15' || 'a68c8a77' || 'f9857737' || '768be2b3' || 'ddc7bec9' || '43531bbe'),
    ('e6139500' || 'b4531de9' || '821f90c2' || '41d232be' || '256ecb4c' || '4f6bee08' || '2ec54baa' || 'd61fea6a')),
  ('help.w046', 4, 'jan04-chain-details', 'start',
    'Select the neighbouring property. A person still looking or selling is a client. Add the property and confirm its agent before using an assistant to invite them. Check the agency, property, recipient and information being shared. If the address or agent changes, ask for another preview. Approve the invitation in TSP.',
    'Select the neighbouring property. A person still looking or selling is a client. Add the property and confirm its agent before using an assistant to invite them. Check the agency, property, recipient and information being shared. If the address or agent changes, ask for another preview. Approve the invitation in TSP. If an agent declines, you can ask your assistant to clear your own banner. This leaves the invitation declined. A chain warning is separate. Ask for your notices on that sale. Only the named recipient can answer a current warning. Read the consequences and approve one response in TSP. A new buyer or shorter chain may leave nothing to answer.',
    'Separate the personal decline banner from a potentially consequential chain response. Protect invitations and current recipient eligibility.',
    ('19dc6179' || '3769a5d2' || 'e044f295' || '0c6b87ee' || 'c2fb0eff' || 'ca816e1e' || 'dc21f1cb' || '603ff3d4'),
    ('c69c896d' || '1b967b70' || 'bd8afa33' || '987bfada' || '7f012f3e' || '4d5e9c77' || '4a872968' || '7fe9e055')),
  ('help.w114', 45, 'jan04-chain-choices', 'finish',
    'Personal settings shares tasks, requests, drafts, preferences, templates, signatures, sending addresses, inbox status, filing suggestions and writing style. Business administration covers team settings, automated email wording, partners, notes, fees, clients, client signatures, requests, introductions, invoices, layout, schedules, credits and totals by role. Support shares team conversations, attachment names and CRM requests. Approve feedback and ratings. Reconnect for changes. Review notes, tasks, chain contacts, edits and mail, Hub actions, sharing, replies, alerts, email suggestions, tests, new clients, buyer changes and automatic invoice emails in TSP. Refreshing replaces the File Summary. Give separate approval per document, including memoranda and support files. Updates cannot prove delivery. Providers may keep copies. Keep private links, passwords and payment details in TSP.',
    'Personal settings shares tasks, requests, drafts, preferences, templates, signatures, sending addresses, inbox status, filing suggestions and writing style. Business administration covers team settings, automated email wording, partners, notes, fees, clients, client signatures, requests, introductions, invoices, layout, schedules, credits and totals by role. Support shares team conversations, attachment names and CRM requests. Approve feedback and ratings. Reconnect for changes. Review notes, tasks, chain agents, notices and mail, Hub actions, sharing, edits, replies, email suggestions, tests, new clients, buyer changes and automatic invoice emails in TSP. Refreshing replaces the File Summary. Give separate approval per document, including memoranda and support files. Updates cannot prove delivery. Providers may keep copies. Keep private links, passwords and payment details in TSP.',
    'Include responses to chain notices and dismissal of personal decline alerts in the signed-in review guidance.',
    ('525683ef' || '553e88eb' || 'c445a549' || '65a2b7c1' || '4a32662b' || 'f5187d8a' || 'af9f498b' || 'b98d92e5'),
    ('951302ba' || '357be566' || 'b8dc46ee' || '263222c2' || '8a7fd7f0' || '6a267ab3' || '203af9d6' || 'bf75baf6'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
