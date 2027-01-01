-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-support-file', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w108', 5, 'jan04-support-read', 'finish',
    'With Support access, a connected assistant can show your organisation’s conversations. Approve each new conversation or reply in TSP. Marking a conversation read affects your team and needs separate approval. A reply that arrives after your review stays unread. If the conversation changes, check it again. Use TSP for attachments.',
    'With Support access, a connected assistant can show your organisation’s conversations and attachment names. Approve each new conversation or reply in TSP. Marking a conversation read affects your team and needs separate approval. Later replies stay unread. With permission to make changes, you can choose one PDF, JPEG or PNG up to 3 MB. Check the file and destination in TSP. Each transfer needs separate approval. The provider may keep a copy. Keep payment details and sign-in codes private. Upload and open other files in TSP.',
    'Members of the same organisation can request a single approved attachment from a visible conversation. Reading leaves the shared count unchanged. No upload, internal note, private link or storage key.',
    ('a1566c10' || 'f4b1499e' || 'ca67b205' || '1e54f010' || '4984ba8a' || '9e81eaaf' || '506ffa67' || 'd42d5e19'),
    ('1e95b480' || '56e0594d' || 'efe88ded' || '04843f85' || '1727cb2e' || '9b42b161' || '06df8ddd' || 'a3aacb0d')),
  ('help.w114', 30, 'jan04-invoice-settings', 'finish',
    'Personal settings covers private tasks, colleague requests, progress, sale drafts, preferences, templates, sending addresses, inbox status, filing suggestions and writing style. Business administration can share team settings, partners, notes, fees, clients, connection requests, invoices, layout options, schedules, credits and billing totals by role. Support shares team conversations and agency CRM requests. Reconnect to change permissions. Write access lets an assistant add activity notes and change file tasks directly. Review sensitive changes in TSP, including new clients, buyer changes and automatic invoice email. Check the file and connection. Every document needs separate approval, including memoranda. Providers may keep copies. Use each approval once. Finish account and device steps in TSP. Open invitations in email. Never paste a private link, password or payment details in chat.',
    'Personal settings covers private tasks, colleague requests, progress, sale drafts, preferences, templates, sending addresses, inbox status, filing suggestions and writing style. Business administration can share team settings, partners, notes, fees, clients, connection requests, invoices, layout, schedules, credits and totals by role. Support shares team conversations, attachment names and agency CRM requests. Reconnect to change permissions. Write access lets an assistant add activity notes and change file tasks directly. Review sensitive changes in TSP, including new clients, buyer changes and automatic invoice email. Every document needs separate approval, including memoranda and support attachments. Check the file and connection. Providers may keep copies. Use each approval once. Finish account and device steps in TSP. Never paste private links, passwords or payment details in chat.',
    'Require a new opt-in for support file names and a new, file-specific signed-in decision before each read. Permissions for other features stay separate.',
    ('045ba5af' || '4da054e2' || '22126e49' || 'a8042972' || '7a9e333f' || '682227b3' || 'e84a542b' || '5628b86f'),
    ('2420b19d' || 'a8d5c5b9' || '8188fa20' || 'a6ec3d70' || '3b2fdefe' || 'f1935b39' || '765e8449' || 'e6a0b4b2'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
