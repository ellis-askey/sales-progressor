-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-task-requests', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w063', 3, 'bcb841e2a505', 'finish',
    'Choose a colleague who can access the sale, save and check their name on the task. Only the creator can change who is responsible. Reopen a completed task first. If a request has no available recipient, check it in the app.',
    'Only the creator can reassign a named task. Reopen it first if it is complete. Where requests are available, choose a progressor from the list. An open request on a sale follows the file. A general request stays with the named person. Check the name in TSP before approving. Only the creator can remind that person, once in 24 hours.',
    'W063. Compare current routing, active coverage and the creator’s in-app reminder in the task workspace, file and assistant. Keep the rollout switch.',
    ('c55ec8d6' || 'b2b4e0e1' || 'b60e027a' || '6b3f4fb2' || 'a0c17a52' || '1f6363aa' || 'e1352e85' || '0a266368'),
    ('a4dda33e' || '27cfaeee' || '80e82c88' || '5836ab46' || 'fb809c81' || 'bf1f4e20' || '85e99b06' || '0e94e561')),
  ('help.w064', 3, 'jan04-personal-tasks', 'retry',
    'If the old date is no longer available, choose a valid one. The person responsible can complete or reopen a task. File reviews are shared checks. Ask the creator to change the wording or remove an unwanted task. For your own personal to-do, review completion or reopening in TSP each time. Use TSP to remove it.',
    'Choose today or later for a new date. Only the person responsible can post progress, finish or reopen a task. File reviews are shared checks. Ask the creator to change the wording. Check each request change or personal to-do in TSP before approving. Only the creator can delete a task in TSP. You cannot restore it.',
    'W064. Verify progress and completion alerts, changes of assignee, prior approval and permanent removal in TSP only.',
    ('676b1f07' || '8ff883d6' || '1061b9d4' || '97366573' || '591f8cba' || 'f95fbdbd' || '7f2a20fb' || '20bccc01'),
    ('59d6f766' || '473ba1d7' || '17a42f87' || '6ef5df69' || '15dbf80d' || '7ff0abe3' || 'a56c97b3' || '2ab6ee01')),
  ('help.w065', 4, 'jan04-personal-tasks', 'finish',
    'For a property task, check the to-dos on that sale and who is responsible now. Agencies can see a shared sale without seeing a progressor’s private tasks. When you lose access to a file, the assistant also stops showing its linked alerts. With Personal settings and drafts you can also ask for your own personal to-dos by title. Choose one to see its notes and progress.',
    'Check the current assignee on the sale. An agency cannot see the progressor’s private tasks. Losing file access hides its alerts in chat. To find a personal to-do or your general requests, reconnect with Personal settings and drafts. Ask for each list separately. A reminder appears in TSP. Check the time before trying again.',
    'W065. Connected personal consent includes general requests separately from personal tasks. Verify the requester and eligible addressee can read their side and a task reminder does not send an email.',
    ('c947d76e' || 'd8b055fb' || 'eb235b95' || 'a92d9069' || '1a3371a9' || 'f0589d47' || 'f3fec28e' || '0755360c'),
    ('3236c389' || 'b5fcdc0a' || 'b91ec9a7' || '8cab0472' || '69f96413' || '9f992c2c' || '3b75909e' || 'f94c097c')),
  ('help.w114', 24, 'jan04-withdraw-whatsapp', 'finish',
    'Choose only the extras you need and allow access. Personal settings and drafts includes private tasks, sale drafts, preferences, templates, sending addresses and mail awaiting filing. Business administration can share team settings, partners, private notes, fees, clients and invoices, depending on your role. Support shares team conversations and agency CRM requests. Reconnect to change permissions. With write access an assistant can add activity notes and change file tasks directly. Check each sensitive change in TSP, including emails, replacing a buyer, filing mail and changes in the extra areas. Every document, including a draft memorandum, needs separate approval. Check the file and connection first. The provider may retain a copy. Approvals work once while you have access. Keep passwords and payment details in TSP.',
    'Choose only the extras you need and allow access. Personal settings and drafts includes private tasks, colleague requests and progress, sale drafts, preferences, templates, sending addresses and mail awaiting filing. Business administration can share team settings, partners, private notes, fees, clients and invoices, depending on your role. Support shares team conversations and agency CRM requests. Reconnect to change permissions. With write access an assistant can add activity notes and change file tasks directly. Check each sensitive change in TSP, including emails, replacing a buyer, filing mail and changes in the extra areas. Every document, including a draft memorandum, needs separate approval. Check the file and connection first. The provider may retain a copy. Approvals work once while you have access. Keep passwords and payment details in TSP.',
    'Professionals with Personal settings and drafts. Reconnect before sharing general task requests, colleague names, notes and progress. Keep linked tasks within file access and approve each request separately.',
    ('a0476592' || '50dfcde5' || '1596180f' || '9df8a1fb' || '130942b8' || '051c36dc' || '24f1e6e3' || '2bdd7dfd'),
    ('65ed9d4d' || '4fb2ccc5' || 'd29e2fe1' || '5194dbf3' || '2f633fa3' || '5f15452e' || 'a075b91c' || 'cfa76987'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
