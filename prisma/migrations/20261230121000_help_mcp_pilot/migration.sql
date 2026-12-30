-- January pilot. Private, unapproved proposals only. The source identifies
-- the reviewed application revision. The owner checks the actual build before
-- any approval. No user-edited revision, decision or release is changed.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT 'help.w114', 1, 'draft', '{"title":"How do I connect an assistant to my sales?","answer":"Each assistant connects separately. You can only use sales your account can access. Read-only access includes contacts and correspondence.","start":"Start the connection in the assistant and sign in to Sales Progressor. Check the account, destination and permissions. Choose Cancel if anything looks unfamiliar.","finish":"Choose Allow access to continue. With permission to make changes, the assistant can add notes and change tasks directly. Review significant actions such as sending an email separately in Sales Progressor.","retry":"If an old connection stops working, reconnect from the assistant. If you only see read access, check the permissions requested by the assistant. Check with your team if access is unavailable."}'::jsonb,
  'January MCP pilot for enabled agency directors, negotiators, progression owners and members. Check consent, cancellation, permissions and reconnection in both assistants before approval.',
  'bcb841e2a505', ('b305b158' || '0b958ea8' || 'ce93cc81' || '0d74c707' || '873c7b85' || '303386c2' || '426eab08' || 'b7cbdf35')
WHERE NOT EXISTS (SELECT 1 FROM "HelpRevision" WHERE guide='help.w114')
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" WHERE guide='help.w114')
ON CONFLICT ("guide","version") DO NOTHING;

-- Patch one key in each untouched private proposal. Preserve the original
-- revision and skip the whole guide if it has been edited or released.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy::jsonb || jsonb_build_object(p.part, p.proposed),
       p.reason, 'bcb841e2a505', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w016', 8, 'retry',
    'If the address matches another sale, open it to check the buyer before creating a separate file. If your settings change, check the refreshed fees and emails before adding the sale. If the sale saved but an invitation failed, check the file or chain and resend only the missing invitation.',
    'If the address matches an existing sale, open it and check the buyer first. Review every buyer, seller, phone number, fee and invitation before approving. If the details change, check the new review. If the file was saved but an invitation failed, check the file or chain and resend only the missing invitation.',
    'January MCP pilot. Agency users adding a sale. The party details, duplicate choice and delivery setting belong to one approval.',
    ('3f35c396' || '997c1bf4' || 'd1617b6a' || '2d023046' || 'c9782768' || '24acbd66' || '21044b04' || '634c8a08'),
    ('c2f006a5' || 'a695eefa' || 'bc55f06e' || '6f00decd' || '5d2cc97d' || '8bc5b305' || 'b9eb53ea' || '297d2c5f')),
  ('help.w017', 8, 'retry',
    'If the agency is missing, ask the owner to check its connection. If setup or payment is incomplete, save the draft and ask the owner to check the agreed fee or billing details before you continue.',
    'If an agency is missing, ask the owner to check its connection. If setup or payment is incomplete, save the draft and ask the owner to check fees and billing. Check all buyers, sellers, phone numbers and charges before approving. If a file was created, check it before trying again.',
    'January MCP pilot. Progression businesses adding a client agency sale. A file can exist while setup needs further attention.',
    ('103dd87f' || 'b88a3335' || '1ff1ce64' || 'a2371c38' || '201296c5' || '40f94d6a' || 'baa83d78' || '815a9bac'),
    ('7110802b' || '8a752c6c' || '8c692b95' || '3e1924b9' || '760f76b2' || '3dded678' || '648defb0' || 'a96168e1')),
  ('help.w025', 4, 'retry',
    'If the buyer has changed entirely, check whether the sale needs relisting before overwriting any details.',
    'If this is a replacement buyer, check whether to relist the property before changing any details. After a replacement, choose the current buyer again and check the recipient before sending anything.',
    'January MCP pilot. People editing contacts. Buyer details and recipients must belong to the current sale.',
    ('f046da86' || 'e8da10f4' || '43a2f703' || 'ae2a3244' || '3a2d0938' || '0fc79534' || '872e7267' || '95562b09'),
    ('7568fbc8' || 'cd8da700' || '9fcbc902' || '228fbf04' || '84a5b6b4' || '5023722b' || 'd2ba534b' || 'd8a9e9e7')),
  ('help.w028', 4, 'finish',
    'Check the On hold or Withdrawn list afterwards. Review pending communications separately.',
    'Check the chain positions and reminders affected before approving. A hold date is a reminder to review the sale. Check the On hold or Withdrawn list and any pending messages. Resume only when the same buyer is returning. If the details change, review the new proposal before approving.',
    'January MCP pilot. Eligible file editors. Confirm the status, current buyer and consequences of a change using the latest proposal.',
    ('edf25d60' || 'a13ca612' || 'b910de9c' || 'ce429025' || '619f9b8f' || '8a4de99a' || 'e74eddb2' || 'e91bd010'),
    ('32fb218a' || '34434e93' || 'ac3a6492' || 'f5ffccbf' || '905b38ba' || '9f9b5f6e' || '0340ef3a' || 'ab43e3d5')),
  ('help.w029', 5, 'finish',
    'Use the existing file to add the new buyer, how they’re paying and the revised price. If you started in New sale, check the joint buyers and documents listed under From this draft. Check who received the memorandum. After adding the buyer, review the chain, contacts and any queued messages on the file.',
    'Use the existing file to record the new buyer, payment method and price. If you came from New sale, check the joint buyers and documents under From this draft. Check who received the memorandum. The previous buyer’s introduction notes are archived privately. The seller’s notes stay on the file. Review the new buyer’s email and key date settings, the chain, contacts and queued messages.',
    'January MCP pilot. Eligible file editors. The replacement keeps seller notes and isolates the previous buyer’s notes and timestamp.',
    ('2cc6e541' || 'b88ecfbd' || '51d20d98' || '83db612b' || 'd1de7fed' || '6ea0db45' || 'aa033c24' || '1f31f5da'),
    ('377f82e3' || 'a4aa19a8' || '4d327da1' || '31980a6c' || '54e49e89' || '2ee4cb14' || '6915b27b' || '013c4f44')),
  ('help.w030', 1, 'retry',
    'If the introduction still appears outstanding, check the completion action and which side of the sale you recorded.',
    'If you see Unsaved, keep a copy of your edit. Reopen the introduction and check the current client before entering notes again. If the call still appears outstanding, check which side you recorded and whether you marked it complete.',
    'January MCP pilot. People recording an introduction. A save from an earlier buyer is refused. Notes and completion are separate actions.',
    ('4e7190af' || '92fa8381' || '8c67e42e' || 'bd8801a5' || '7aa63fd8' || 'ee563f24' || 'c9d34892' || '79c6268b'),
    ('72367bcf' || 'e31e7b03' || '313d1bf4' || '102703eb' || '54662497' || '5731b532' || '17b2d3db' || '20f93911')),
  ('help.w031', 1, 'retry',
    'A saved note does not send an email. Check correspondence before assuming a client received an update.',
    'A saved note does not send an email. A message that is held or queued has not yet been delivered. Check correspondence and the recipient before trying again. After a buyer change, choose the current buyer again.',
    'January MCP pilot. Eligible senders. A queued message is distinct from delivery and the recipient must still be current.',
    ('034e5054' || 'afddb740' || 'b4e8dca1' || '7e246e0e' || 'a42192e9' || '247e9ac9' || '3f901cc5' || '867e5844'),
    ('82e168b8' || '3bb1c858' || 'b4257eec' || 'cebbdf91' || 'b8cf618e' || 'aa469846' || 'ddb1ab45' || '95c4bcf2')),
  ('help.w032', 2, 'retry',
    'If the email doesn’t arrive, check for an address error or delivery warning before trying again. Never forward another client’s link.',
    'If the email does not arrive, check the address and delivery warnings. If the buyer has changed, select the current buyer and check the address before sending another invitation. Never forward another client’s link.',
    'January MCP pilot. People inviting clients. A previous buyer cannot receive a new invitation for this sale.',
    ('46d5db05' || 'f7fae378' || 'd35698c4' || '1cbd329f' || 'eb32beef' || '65eea5e8' || '947459e9' || '7764a091'),
    ('02ec82b5' || 'e53ee560' || '741eeb7d' || '7a8cf2a7' || '11982309' || '1ffb359e' || 'd2b2c675' || 'd5c6003a')),
  ('help.w039', 1, 'finish',
    'For a rearrangement, change the booking date. When the appointment has happened, record the outcome supported by the update you received.',
    'Check the existing booking and date before confirming, rearranging or releasing it. If the step is no longer needed, give a reason. Check which messages are held. After the appointment, record the outcome supported by the update you received.',
    'January MCP pilot. Eligible file editors. Confirm the existing booking and review notifications separately from the appointment outcome.',
    ('51ed413d' || '78d92dee' || 'e4d4b4a1' || 'beddccd7' || '0411de3a' || 'c4370b96' || 'cb7c909e' || 'bcd79fb7'),
    ('519478dd' || '6ed80822' || 'cd14d123' || 'fefdf47e' || 'f882d170' || '7f532150' || '0e2f22c4' || '05ae9225')),
  ('help.w062', 2, 'finish',
    'Leave the date blank to put the task in Inbox, or choose today or a later date. Save and check the task in To Do.',
    'To put a task in Inbox, leave the date blank. Otherwise choose today or a later date. Save and check To Do. If you use a connected assistant, give it the sale and a task title. Include a date for a reminder.',
    'January MCP pilot. Task creators. Personal tasks remain in To Do. The assistant requires a file and a date for reminders.',
    ('0aa0d120' || '41a22b49' || '742ff83a' || '819da49d' || '7a86ed6b' || '3974d71f' || '936cca0f' || '2575ad05'),
    ('69782cf9' || 'b228c58e' || '7414a3ff' || 'b931d017' || '768de02f' || '51ac6554' || 'f1f44c2b' || '9f4e1ff7')),
  ('help.w063', 2, 'finish',
    'Choose someone who can access that sale and save. Check the name on the task afterwards.',
    'Choose a colleague who can access the sale, save and check their name on the task. Only the creator can change who is responsible. Reopen a completed task first. If a request has no available recipient, check it in the app.',
    'January MCP pilot. Eligible task creators. The assignee must still have access. Requests with a routing issue need review in the app.',
    ('507e611d' || '37884a2a' || 'e4d26bc6' || '071d68b3' || 'c8ab3521' || '82847802' || 'a11d74af' || '17bd4435'),
    ('c55ec8d6' || 'b2b4e0e1' || 'b60e027a' || '6b3f4fb2' || 'a0c17a52' || '1f6363aa' || 'e1352e85' || '0a266368')),
  ('help.w064', 1, 'retry',
    'If the old date is no longer accepted, choose a valid date. Ask the creator if an unwanted task has no delete option.',
    'If the old date is no longer available, choose a valid one. The person responsible can complete or reopen a task. File reviews are shared checks. Ask the creator to change the wording or remove an unwanted task.',
    'January MCP pilot. Task users. The person responsible and the creator can have different rights. Shared file reviews have their own rules.',
    ('01a7104d' || '6c4e58ac' || '04b6dcee' || '9e7b633e' || 'cb562c16' || '983a8622' || 'e46b1934' || '96fb19c2'),
    ('7b8cc013' || '924d2a57' || '3c09325d' || '2af5387a' || 'b90f4aff' || '7acab0f7' || 'cf379d73' || 'e6d13a2e')),
  ('help.w065', 1, 'finish',
    'For a property task, also check the to-dos on that sale and who is responsible now.',
    'For a property task, check the to-dos on that sale and who is responsible now. Agencies can see a shared sale without seeing a progressor’s private tasks.',
    'January MCP pilot. People following task alerts. Both the task list and the totals respect team visibility on a shared file.',
    ('f6fd044b' || 'd1613682' || '448f0ce4' || 'c6fe5833' || 'd832fbbe' || '79bafb72' || '8b3e2d73' || 'f8d28f59'),
    ('7d10d632' || '24eb5caf' || '241cf436' || 'ad6c4e13' || 'b484b298' || 'c914b32e' || 'f927c9c9' || 'b4d90edc'))
) AS p(id,old_version,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.source='d94e4ab8'
AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
