-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-task-undo', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w064', 4, 'jan04-task-requests', 'retry',
    'Choose today or later for a new date. Only the person responsible can post progress, finish or reopen a task. File reviews are shared checks. Ask the creator to change the wording. Check each request change or personal to-do in TSP before approving. Only the creator can delete a task in TSP. You cannot restore it.',
    'Choose today or later for a new date. If the assistant shows the previous overdue date after moving or clearing it, ask the same assistant to put that date back. Review the to-do and previous date in TSP. It needs separate approval. If someone has since changed the to-do, check it again and choose today or later. Only the person responsible can post progress, finish or reopen a task. File reviews are shared checks. Ask the creator to change the wording. Only the creator can delete a task in TSP. You cannot restore a deleted task.',
    'W064 retry. Give a connected task actor the same date restoration rule on eligible personal tasks, general requests and file handovers after a new review. No new past date or permanent removal in chat.',
    ('59d6f766' || '473ba1d7' || '17a42f87' || '6ef5df69' || '15dbf80d' || '7ff0abe3' || 'a56c97b3' || '2ab6ee01'),
    ('71e2b531' || '1010077d' || '399aa3ec' || '81c4fecb' || 'f8b2ba38' || 'b93939b2' || '0b7ab3ac' || 'e32cc3fa'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
