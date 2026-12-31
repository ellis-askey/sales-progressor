-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-personal-tasks', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w062', 3, 'bcb841e2a505', 'finish',
    'To put a task in Inbox, leave the date blank. Otherwise choose today or a later date. Save and check To Do. If you use a connected assistant, give it the sale and a task title. Include a date for a reminder.',
    'Leave the date blank for Inbox, or choose today or a later date. Check To Do after saving. In a connected assistant, give the sale and task title for a file task. For a personal to-do with no sale, choose Personal settings and drafts and allow changes. Review each save in TSP.',
    'January MCP. Task creators can save an unlinked task with personal consent and separate approval.',
    ('69782cf9' || 'b228c58e' || '7414a3ff' || 'b931d017' || '768de02f' || '51ac6554' || 'f1f44c2b' || '9f4e1ff7'),
    ('898b023e' || '2c60af5d' || 'e3999913' || 'bc17dfd6' || '5b637463' || 'bd2b37e1' || 'bfcff197' || 'e8c91a07')),
  ('help.w064', 2, 'bcb841e2a505', 'retry',
    'If the old date is no longer available, choose a valid one. The person responsible can complete or reopen a task. File reviews are shared checks. Ask the creator to change the wording or remove an unwanted task.',
    'If the old date is no longer available, choose a valid one. The person responsible can complete or reopen a task. File reviews are shared checks. Ask the creator to change the wording or remove an unwanted task. For your own personal to-do, review completion or reopening in TSP each time. Use TSP to remove it.',
    'January MCP. Creators can finish and reopen their own personal tasks with review. No permanent removal through the connector.',
    ('7b8cc013' || '924d2a57' || '3c09325d' || '2af5387a' || 'b90f4aff' || '7acab0f7' || 'cf379d73' || 'e6d13a2e'),
    ('676b1f07' || '8ff883d6' || '1061b9d4' || '97366573' || '591f8cba' || 'f95fbdbd' || '7f2a20fb' || '20bccc01')),
  ('help.w065', 3, 'jan04-file-checks', 'finish',
    'For a property task, check the to-dos on that sale and who is responsible now. Agencies can see a shared sale without seeing a progressor’s private tasks. When you lose access to a file, the assistant also stops showing its linked alerts.',
    'For a property task, check the to-dos on that sale and who is responsible now. Agencies can see a shared sale without seeing a progressor’s private tasks. When you lose access to a file, the assistant also stops showing its linked alerts. With Personal settings and drafts you can also ask for your own personal to-dos by title. Choose one to see its notes and progress.',
    'January MCP. Personal consent covers the author''s tasks with no file, excluding requests and reviews.',
    ('c9b64086' || '720abfd7' || '04634f02' || 'bcca0ac8' || '49ebe158' || '6e527b06' || '21e8cded' || '05418c97'),
    ('c947d76e' || 'd8b055fb' || 'eb235b95' || 'a92d9069' || '1a3371a9' || 'f0589d47' || 'f3fec28e' || '0755360c')),
  ('help.w114', 21, 'jan04-draft-memo', 'finish',
    'Sales access includes linked WhatsApp messages. Tick only the extra areas you want to share, then choose Allow access. Personal settings and drafts covers your own New sale drafts where available, your profile, alerts, Client Care reminders, welcome call script, Hub weather postcode, sending addresses and the personal and shared email templates you can use. Sharing a memorandum from your draft needs a separate approval every time. Business administration covers settings, shared email templates and team access for eligible directors and owners. Agency directors also share preferred partners, referral fees, private firm notes, incoming business requests and the team welcome call script. Owners also share client agencies, eligible contacts, rates, sending addresses, invoice totals, status and schedules. Support includes conversations shared by your organisation and agency CRM requests. Confirm each CRM request or business response separately in TSP. Reconnect to add access. With permission to make changes, the assistant can add activity notes and change tasks directly. Approve each change in the extra areas separately in TSP. Buyer replacement, email, sticky notes, introductions, keys, Client Care and sharing each document also need approval. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once on the same connection while you still have access. Keep passwords and payment details in TSP.',
    'Sales access includes linked WhatsApp messages. Tick only the extra areas you want to share, then choose Allow access. Personal settings and drafts covers your own personal to-dos, notes and progress, your own New sale drafts where available, your profile, alerts, Client Care reminders, welcome call script, Hub weather postcode, sending addresses and the personal and shared email templates you can use. Sharing a memorandum from your draft needs a separate approval every time. Business administration covers settings, shared email templates and team access for eligible directors and owners. Agency directors also share preferred partners, referral fees, private firm notes, incoming business requests and the team welcome call script. Owners also share client agencies, eligible contacts, rates, sending addresses, invoice totals, status and schedules. Support includes conversations shared by your organisation and agency CRM requests. Confirm each CRM request or business response separately in TSP. Reconnect to add access. With permission to make changes, the assistant can add activity notes and change file tasks directly. Approve each change in the extra areas separately in TSP. Buyer replacement, email, sticky notes, introductions, keys, Client Care and sharing each document also need approval. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once on the same connection while you still have access. Keep passwords and payment details in TSP.',
    'January MCP. Reconnect for personal task access. Each change to a personal to-do needs a new TSP decision.',
    ('7f808d7c' || '34c82f70' || '130677d5' || 'e66d771a' || '03bcb255' || 'f502ac37' || '6023a5e4' || '5627b63e'),
    ('5904dead' || '0c1dca4d' || '96eaf737' || '5464f0ac' || '632e31a0' || '4903900f' || 'f503027d' || '4eeb3b48'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
