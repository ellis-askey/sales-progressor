-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-private-activity', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w031', 11, 'jan04-email-signatures', 'finish',
    'Use an Activity note for a discussion. The agency cannot see a private progression note or reply. To alert someone, name the author or @mention a colleague. Correct only your own unshared notes and outgoing logs. Approve removal separately. Notes with replies stay. Logs are internal unless you share them. Check participants, portal readers and wording in TSP. All sellers see a shared seller log. Sharing posts immediately and can alert clients. Saved client updates are read only and cannot confirm delivery. For New email, review sender, recipients, message and linked step. Check the signature for that sale. Scheduled mail waits. On filed mail, check sender and property before accepting a phone number, undated to-do or linked sale update. Dismiss hides the suggestion for everyone. Confirm milestones separately after checking client updates.',
    'Use an Activity note for a discussion. Private to your team works on assigned files too. Replies stay private. Only team members with file access get private alerts. Name the author or @mention a colleague. Correct your own unshared notes or outgoing logs. Approve removal separately. Notes with replies stay. Logs are internal unless you share them. Check participants, portal readers and wording in TSP. All sellers see a shared seller log. Sharing posts immediately and can alert clients. Saved client updates are read only and cannot confirm delivery. For New email, review sender, recipients, message and linked step. Check the signature for that sale. Scheduled mail waits. On filed mail, check sender and property before accepting a phone number, undated to-do or linked sale update. Dismiss hides the suggestion for everyone. Confirm milestones separately after checking client updates.',
    'W031 finish. Keep new private notes, replies, bell and phone alerts inside the file’s progression team, including assigned staff. Check access at save and before alerting. Existing records stay unchanged.',
    ('4f08d61a' || 'd71fe0e1' || '2beba13b' || '9fa27a59' || 'ff2d4d27' || '32371f0c' || '7f3c4102' || 'faa575bb'),
    ('1bf84adb' || '170a665b' || '1861fd16' || '312b99d7' || '3665cf31' || 'f4f59466' || '2e0ae5fb' || '19e69d1c'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
