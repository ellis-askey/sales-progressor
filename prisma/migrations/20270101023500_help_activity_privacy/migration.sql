-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-activity-privacy', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w022', 3, 'jan04-onward-mail', 'start',
    'From Files, open the sale and check the address and current buyer. In Overview, check the linked move. A seller can be asked to set up or update their onward purchase. A buyer can be asked about their own sale. Check that the client has portal access, then review the message for that person in TSP.',
    'From Files, open the sale and check the address and current buyer. In Overview, check the linked move. A seller can be asked to set up or update their onward purchase. A buyer can be asked about their own sale. Check that the client has portal access, then review the message for that person in TSP. If you ask a connected assistant for the latest activity, check that it concerns the current buyer. An agency can see shared updates. A note marked private to the progression team stays within that team.',
    'W022. Agency staff and progressors with file access see only their permitted current activity in the file overview. Check replacement buyers, restricted files and team-only updates.',
    ('5dc3df7e' || '25db2c92' || '74f4cfa4' || 'eaa2ac5b' || '145e2cc2' || '3f6fc0c8' || '993e084e' || '1bc3903f'),
    ('0e255d0a' || 'dba026fc' || '7b9f6dfe' || 'ecb61363' || '258980e1' || '0361b26b' || '8c27321f' || 'd7e69e4b')),
  ('help.w031', 5, 'jan04-email-suggestions', 'finish',
    'To write to someone, choose New email and check the sale and recipients. If you use a connected assistant, review the sender, message and any linked step in TSP before approving. A scheduled message waits in your list until it is processed. A filed email can have suggestions. Check the sender and property first. A connected assistant can prepare a missing phone number, a to-do without a due date or an update on a linked sale. Review one decision at a time in TSP. Dismiss hides the suggestion for everyone on that file. Confirm a milestone on your own sale separately and check for client updates before approving. Reading the email changes nothing.',
    'To write to someone, choose New email and check the sale and recipients. If you use a connected assistant, review the sender, message and any linked step in TSP before approving. A scheduled message waits in your list until it is processed. A filed email can have suggestions. Check the sender and property first. A connected assistant can prepare a missing phone number, a to-do without a due date or an update on a linked sale. Review one decision at a time in TSP. Dismiss hides the suggestion for everyone on that file. Confirm a milestone on your own sale separately and check for client updates before approving. Reading the email changes nothing. Reading activity through a connected assistant uses your file permissions. Agency staff cannot see a note marked private to the progression team or replies to it, even on a shared sale.',
    'W031. Clarify team-only notes and replies for agency staff and progressors. A shared sale never creates additional rights for the assistant.',
    ('68631e9d' || 'bfc59764' || '8473ea3d' || '96e0d043' || 'b81a6d9a' || 'ffe5f268' || 'ad700097' || '3abfa328'),
    ('f2b02cd3' || '386bc047' || '4c756000' || '55cf2f32' || 'eb4001b4' || '9a6acd53' || 'cfd599ac' || 'd68c7f1e'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
