-- Review only the four untouched drafts that reference WelcomeStage. Preserve
-- all wording, owner decisions, edited versions and releases.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy, p.reason, r.source, p.new_hash
FROM "HelpRevision" r JOIN (VALUES
('help.w016', 7, ('a88aab46' || 'e94e76f9' || '00e17976' || '6b28fc22' || 'e48b8e4d' || '28d21734' || 'd75f5b17' || 'f9702e91'), ('3f35c396' || '997c1bf4' || 'd1617b6a' || '2d023046' || 'c9782768' || '24acbd66' || '21044b04' || '634c8a08'), 'The preview note was removed in Canonical. The handover to New sale is unchanged.'),
('help.w019', 9, ('00ae3185' || 'b05c8b8e' || '93dc4d6e' || 'd00822cd' || '27a1d610' || '587f0013' || 'e306ba75' || '0c1fb3f0'), ('a5d23b0d' || '68e6a914' || 'e90fe264' || 'cbba0dda' || '30676433' || '55b9b436' || 'ac1406ce' || '323042cc'), 'The email preview layout does not change memorandum selection or review.'),
('help.w089', 7, ('ad35970d' || 'e59465b3' || 'd662987e' || 'be956eff' || '5f5c84d4' || '65d4c166' || 'c345e304' || '563e37da'), ('19a046cb' || '939070f0' || '980fb1ef' || '9def1049' || 'f3720683' || '3a26ec59' || '95286fc9' || '9f14eec9'), 'The row spacing and idle Canonical message do not change personal tests or confirmation for directors.'),
('help.w100', 6, ('5dbbe1fd' || '0a3a4f69' || 'c93ef05a' || '564a009d' || '37e5b2ef' || '70762d48' || 'e25312ab' || '954792b9'), ('ce6dbb92' || '7921ee5e' || '1f1a4544' || '30fa5a85' || 'afa852f2' || 'baef9703' || '3fceea9b' || 'f41ea143'), 'Owner controls, recipients and confirmation are unchanged after the layout review.')
) AS p(id,old_version,old_hash,new_hash,reason)
ON r.guide=p.id AND r.version=p.old_version AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.source='d94e4ab8'
AND NOT EXISTS (SELECT 1 FROM "HelpRevision" later WHERE later.guide=r.guide AND later.version>r.version)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
