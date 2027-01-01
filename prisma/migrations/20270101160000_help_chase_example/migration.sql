-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-chase-example', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w089', 10, 'jan04-automated-wording', 'finish',
    'Review enquiry chasing and weekly updates separately. With Business administration access you can ask a connected assistant to propose a switch or reminder schedule for sales your agency progresses. Approve the exact change in TSP. A preset replaces individual timings and switches eligible steps back on. New timings apply to new sales. Existing sales keep their saved schedules. For automated client emails you can also review the wording in Account › Emails or ask your assistant to prepare an edit or reset. Saving a step update for buyers or sellers can affect different tenures and funding methods. A more specific version still takes priority. Check every affected case and approve each change in TSP. This sends no email.',
    'Review enquiry chasing and weekly updates separately. With Business administration access you can ask a connected assistant to propose a switch or reminder schedule for sales your agency progresses. Approve the exact change in TSP. A preset replaces individual timings and switches eligible steps back on. New timings apply to new sales. Existing sales keep their saved schedules. For automated client emails you can also review the wording in Account › Emails or ask your assistant to prepare an edit or reset. Saving a step update for buyers or sellers can affect different tenures and funding methods. A more specific version still takes priority. Check every affected case and approve each change in TSP. This sends no email. Ask for an example for one listed step. It uses fictional details. Check the sale separately for pauses and actual delivery.',
    'A director or progression business owner can now see a sample for one chase step. Previewing a stored rule does not run it or establish whether a client received anything.',
    ('be381d6f' || '391e3b5e' || '6d142521' || 'e990d723' || '6405c8aa' || '01d4d786' || '20e3d877' || '4184f0dd'),
    ('20f98841' || '96afe370' || '78d79b20' || '6c279da3' || '93169f64' || '58e65295' || '38f3147c' || 'a81efc56')),
  ('help.w100', 10, 'jan04-automated-wording', 'finish',
    'Check an affected sale for holds or different arrangements. With Business administration access you can ask a connected assistant to propose a switch, a hand-back limit or reminder timings for your business. Check the affected steps and approve in TSP. A preset replaces individual timings and switches eligible steps back on. New timings apply to new sales. Existing sales keep their saved schedules. For automated client emails you can also review the wording in Settings › Emails or ask your assistant to prepare an edit or reset. Saving a step update for buyers or sellers can affect different tenures and funding methods. A more specific version still takes priority. Check every affected case and approve each change in TSP. This sends no email.',
    'Check an affected sale for holds or different arrangements. With Business administration access you can ask a connected assistant to propose a switch, a hand-back limit or reminder timings for your business. Check the affected steps and approve in TSP. A preset replaces individual timings and switches eligible steps back on. New timings apply to new sales. Existing sales keep their saved schedules. For automated client emails you can also review the wording in Settings › Emails or ask your assistant to prepare an edit or reset. Saving a step update for buyers or sellers can affect different tenures and funding methods. A more specific version still takes priority. Check every affected case and approve each change in TSP. This sends no email. Ask for an example for one listed step. It uses fictional details. Check the sale separately for pauses and actual delivery.',
    'A director or progression business owner can now see a sample for one chase step. Previewing a stored rule does not run it or establish whether a client received anything.',
    ('efbe013d' || '59e02ab3' || '7a85d918' || 'a8eb91d4' || '1a4945d2' || 'c5fe9994' || 'e84633f2' || '9ad5bf13'),
    ('1e919ea8' || 'e808c1f7' || 'bbb99ab7' || '81fae9f5' || '2b6b4b5c' || '8e10ac32' || '326af0d7' || 'bfc5d031'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
