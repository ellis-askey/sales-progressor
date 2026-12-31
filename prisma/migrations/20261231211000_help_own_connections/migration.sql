-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-own-connections', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w008', 1, 'd94e4ab8', 'finish',
    'Add a personal to-do for work you can start now. Use New sale when you have a real instruction and the right agency is available.',
    'Ask your assistant about setup with Personal settings and drafts. The agency checklist uses sales you work on. A contact email does not prove the portal was shared. After 14 days the theme and email steps can count as complete automatically. Check the sending address separately in TSP. Use New sale when you have a real instruction.',
    'Verify the first owned or assigned non-draft sale on the agency checklist. Check age, the local skip and the actual verification separately. Business members keep their own setup route.',
    ('55f4e81e' || 'fb4f6320' || '9e874665' || 'be362960' || 'e92e18b5' || '597e4b46' || 'b9f2203b' || '4b694a18'),
    ('3992dcc5' || 'd71c552e' || '34fb1f4e' || '45f1658e' || 'df11d40a' || '92c8bcae' || 'd0ce1e84' || '8bc28b6a')),
  ('help.w085', 1, 'd94e4ab8', 'finish',
    'Complete the provider’s permission steps and return to check the connection and latest sync.',
    'Connect and repair your mailbox in TSP. With Personal settings and drafts, ask your assistant to check your own filing addresses, last sync and any problems. Keep passwords, verification codes and sign-in in TSP.',
    'Agency users can check their own inbox status. Exclude outreach accounts, team lists, raw provider errors and credentials.',
    ('5ac7dc65' || 'f962e2c1' || 'a9c03731' || 'cd29290c' || 'cdc87325' || '6a2be7c9' || '7646c633' || 'a0c794c8'),
    ('35fbb23c' || 'f521f4e5' || '4675253c' || '17e63dee' || '13bfc9d3' || '9b863788' || '15e32e5d' || '54b18fa3')),
  ('help.w104', 1, 'd94e4ab8', 'finish',
    'Complete the connection and return to check the status.',
    'Connect and repair your mailbox in TSP. With Personal settings and drafts, ask your assistant to check your own filing addresses, last sync and any problems. Keep passwords, verification codes and sign-in in TSP.',
    'Progression business members can check their own mailbox. No client inboxes, colleagues’ details or credentials.',
    ('ef1036f1' || 'b69e281c' || 'df995527' || '53011b72' || '367b530d' || '3ec24961' || '6bccbf93' || '159d6afb'),
    ('23c190d3' || 'fe4ddb9f' || '9c20f8d8' || '9d9c8f9e' || 'd5fbef40' || 'fdc87792' || '3cd68948' || 'a07f32ba')),
  ('help.w077', 3, 'jan04-opt-ins', 'finish',
    'Choose Upload photo in TSP to change your picture. Use a JPG, PNG or WebP image. With Personal settings access, a connected assistant can show your details and propose one change to your name, job title or phone numbers. Check and approve it in TSP. Keep sign-in details in TSP.',
    'Choose Upload photo in TSP and use a JPG, PNG or WebP image. With Personal settings and drafts, check your details or propose changing a name, job title or phone number. You can check whether TSP has learnt your chase writing style. Resetting clears that style until TSP learns from new edits. Approve each change in TSP. Keep sign-in details there.',
    'Own profile only. Read whether a style has been learned, never its contents. Confirm each reset separately and reject any changed profile before saving.',
    ('fbde95de' || 'c29a9f5e' || 'b18afa1f' || '4225070c' || '121d778c' || 'c3202e6b' || '8a7f1a51' || '2ea221e5'),
    ('7c9a727b' || '523da8f9' || '351cb4ee' || 'afbf75f8' || 'd28df9c7' || '317e9f9d' || 'c2b5cfcc' || 'fcdbd1d0')),
  ('help.w105', 2, 'jan04-opt-ins', 'finish',
    'With Personal settings access, a connected assistant can show your profile and propose a change to your name, phone numbers or job title. Approve each change in TSP. Use TSP for your photo or sign-in details. Check the account menu afterwards.',
    'With Personal settings and drafts, check your profile or change your name, phone numbers or job title. You can also check whether TSP has learnt your chase writing style. Resetting clears that style until TSP learns from new edits. Approve each change in TSP. Use TSP for your photo and sign-in details. Check the account menu afterwards.',
    'Own profile only. Read whether a style has been learned, never its contents. Confirm each reset separately and reject any changed profile before saving.',
    ('d10b5db1' || '8a5afa07' || 'b2d6e209' || '8559dc5c' || 'e80badf9' || '39452750' || '3d58d5e1' || '4fabfde9'),
    ('a869db41' || '81e50cca' || '4fec7fe5' || '791e15c3' || 'ac410cbe' || '6b2b55cc' || '1c47666c' || 'b602d556')),
  ('help.w114', 25, 'jan04-task-requests', 'finish',
    'Choose only the extras you need and allow access. Personal settings and drafts includes private tasks, colleague requests and progress, sale drafts, preferences, templates, sending addresses and mail awaiting filing. Business administration can share team settings, partners, private notes, fees, clients and invoices, depending on your role. Support shares team conversations and agency CRM requests. Reconnect to change permissions. With write access an assistant can add activity notes and change file tasks directly. Check each sensitive change in TSP, including emails, replacing a buyer, filing mail and changes in the extra areas. Every document, including a draft memorandum, needs separate approval. Check the file and connection first. The provider may retain a copy. Approvals work once while you have access. Keep passwords and payment details in TSP.',
    'Choose only the extras you need and allow access. Personal settings and drafts includes private tasks, colleague requests and progress, sale drafts, preferences, templates, sending addresses, inbox status, filing suggestions and writing style. Business administration can share team settings, partners, private notes, fees, clients and invoices, by role. Support shares team conversations and agency CRM requests. Reconnect to change permissions. With write access it can add activity notes and change file tasks directly. Check each sensitive change in TSP, including emails, replacing a buyer, filing mail and changes in the extra areas. Every document, including a draft memorandum, needs separate approval. Check the file and connection first. The provider may retain a copy. Approvals work once while you have access. Keep passwords and payment details in TSP.',
    'Professionals with Personal settings and drafts. Reconnect for own inbox status, setup and writing style. Keep credentials, verification and provider setup in TSP. Require separate approval for each change.',
    ('65ed9d4d' || '4fb2ccc5' || 'd29e2fe1' || '5194dbf3' || '2f633fa3' || '5f15452e' || 'a075b91c' || 'cfa76987'),
    ('de5b0b72' || '9e7ea29b' || 'f65522a2' || '4663cd67' || 'a0a45aef' || '845d56f5' || '801d33d4' || 'e2e902ad'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
