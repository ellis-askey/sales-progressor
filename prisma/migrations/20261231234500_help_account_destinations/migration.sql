-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-account-destinations', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w114', 27, 'jan04-agency-billing', 'finish',
    'Allow only the extras you need. Personal settings and drafts includes private tasks, colleague requests and progress, sale drafts, preferences, templates, sending addresses, inbox status, filing suggestions and writing style. Business administration can share team settings, partners, private notes, fees, clients, invoices, agency totals, credits and terms status, by role. Support shares team conversations and agency CRM requests. Reconnect to change permissions. With write access it can add activity notes and change file tasks directly. Check each sensitive change in TSP, including emails, replacing a buyer, filing mail and changes in the extra areas. Every document, including a draft memorandum, needs separate approval. Check the file and connection first. The provider may retain a copy. Approvals work once while you have access. Keep passwords and payment details in TSP.',
    'Personal settings and drafts covers private tasks, colleague requests, progress, sale drafts, preferences, templates, sending addresses, inbox status, filing suggestions and writing style. Business administration can share team settings, partners, notes, fees, clients, invoices, agency totals, credits and terms status, by role. Support shares team conversations and agency CRM requests. Reconnect to change permissions. Write access lets an assistant add activity notes and change file tasks directly. Review emails, replacing a buyer, filing and other sensitive changes in TSP. Check the file and connection. Every document needs separate approval, including draft memoranda. The provider may keep a copy. Use each approval once. Ask where to continue in TSP for account and device steps. Use invitations in email. Never paste a private link, password or payment details in chat.',
    'W114 finish for connected professionals. Where sign-in, private invitations, account recovery, data rights or browser and device permissions are involved, the assistant can direct you to TSP. Never submit forms or read the original link through the assistant.',
    ('fd836061' || '4a666c21' || '7456b678' || '1a7ec83d' || 'cf66c4e2' || 'd103d737' || '929a3a74' || '9ddfdfac'),
    ('6b754a1a' || 'b2c32324' || '8a6d3326' || 'a0d98866' || 'c7b9e4c8' || 'bd4d14ca' || 'e342ff96' || '00460271'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
