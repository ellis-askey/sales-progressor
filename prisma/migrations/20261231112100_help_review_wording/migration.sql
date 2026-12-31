-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-trial-checks', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w053', 3, 'jan04-manual-chase', 'finish',
    'On a self-managed sale, agency users with file access can ask a connected assistant for the Chase timeline. Compare recorded actions with planned chases. “Manual chase recorded” means someone logged contact. It does not send an email. Check correspondence for delivery evidence.',
    'On a self-managed sale, agency users with file access can ask a connected assistant for the Chase timeline. A team chase can be a phone call. “Manual chase recorded” means someone logged contact. It does not send an email. Check correspondence for delivery evidence.',
    'Agency users on self-managed sales. The heading distinguishes team activity from automatic chases. No change to stored counts.',
    ('966f2fab' || '70ff019c' || '6ca52d83' || 'f15ccc52' || '59901271' || 'd9e6180c' || '0c19cbab' || '44f066c1'),
    ('8358753f' || '6c41d59d' || '5bcebfa3' || '2e9735bd' || 'f0e2a176' || 'a6d71a4d' || 'f371c707' || 'b135375e')),
  ('help.w061', 2, 'jan04-care-details', 'finish',
    'Give each person a name and at least one way to reach them. If you use an assistant, check the named buyer or seller and both contact fields in TSP before approving. Ask only for the fields you want changed. Check any removal carefully. Review joint clients together and check the saved details before sending an email.',
    'Check the buyer or seller and everyone listed on the review. Look for Keep unchanged beside any email address or phone number you want to keep. Check any removal carefully. Each person needs a name and at least one way to contact them. Review the saved details before sending an email.',
    'Client Care users with access to the current side. Check the changed fields in the signed-in review. A phone-only edit keeps the email address.',
    ('f1111267' || 'f468697c' || '55f4f86c' || 'aa76ddca' || '4bd196b7' || 'd0a0a891' || '235ec706' || 'd5470fa8'),
    ('def7f0cd' || '6d78ee04' || 'd3bff816' || '05813334' || 'b10b984b' || '2f39d8c7' || 'bdd54e7e' || 'f356d87c'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
