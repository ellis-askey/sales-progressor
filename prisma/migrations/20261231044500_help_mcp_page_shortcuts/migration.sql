-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-page-shortcuts', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w009', 2, 'd94e4ab8', 'start',
    'Open the menu on a phone. On a computer, select Search or use the shortcut shown beside it. Enter a distinctive part of the address.',
    'Open Search and leave it empty to see page shortcuts. On a computer you can also press Ctrl+K or Command+K. To look for a property, enter part of its address. In a connected assistant you can ask for a page shortcut or search your files by address or postcode.',
    'Professionals can find Search destinations and follow the same account checks when opening a page. Keep sale searches within file access. No new permissions.',
    ('8fc0c46a' || '926d5beb' || 'e829b00d' || '6d759f41' || '43c0ecc5' || '80c8852b' || '5c5e2f8f' || 'ea9f559e'),
    ('9049fa5b' || 'fc0a7b92' || '268952a2' || '7fb74a55' || '986f8fa9' || '53fcccfc' || '9defa5d8' || '9bc2fee5')),
  ('help.w049', 1, 'd94e4ab8', 'start',
    'Check whether the agency handles any real sales in-house. A draft or demo alone won’t give you a queue.',
    'Check whether your agency has ever progressed a real sale in-house. Completed and withdrawn sales count. Drafts and demos don’t. You can ask a connected assistant whether this rule affects you. Progression companies don’t need an agency sale for this check. If you can open Reminders but the list is empty, check filters and delayed reminders.',
    'Agency directors and negotiators get their own history check. Progression companies are exempt. A shortcut does not show which work is due.',
    ('1f5d6b6a' || '8329fd00' || '76a6730d' || 'dc14ade2' || 'df7c75be' || 'e99c16bf' || '54a0a6e4' || '326c27dc'),
    ('ba8d6d66' || '177099fa' || '77597fa9' || '17605c31' || '60e40393' || 'aa05b8ea' || '62c15680' || '1bef085c'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
