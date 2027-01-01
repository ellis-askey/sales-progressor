-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-profile-photo', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w077', 5, 'jan04-email-signatures', 'finish',
    'Choose Upload photo in TSP and use a JPG, PNG or WebP image. With Personal settings and drafts, check your details or propose changing a name, job title or phone number. You can check whether TSP has learnt your chase writing style. Resetting clears that style until TSP learns from new edits. Approve each change in TSP. Keep sign-in details there. Check your email signature text, sign-off and template footer. Ask for a preview on a specific sale before relying on it. You can choose a saved style or replace a custom signature with plain text. Replacing it removes its existing formatting. Check images and layout in TSP. A test email goes to your own address. Each change and test needs separate approval.',
    'Choose Upload photo in TSP and use a JPG, PNG or WebP image up to 5 MB. You can check and reset your own profile photo in chat. This leaves the stored file in place. With Personal settings and drafts, check your details or propose changing a name, job title or phone number. You can check whether TSP has learnt your chase writing style. Resetting clears that style until TSP learns from new edits. Approve each change in TSP. Keep sign-in details there. Check your email signature text, sign-off and template footer. Ask for a preview on a specific sale before relying on it. You can choose a saved style or replace a custom signature with plain text. Replacing it removes its existing formatting. Check images and layout in TSP. A test email goes to your own address. Each change and test needs separate approval.',
    'W077 finish. Own photo status and separately reviewed avatar reset. Actual uploads and storage stay in TSP.',
    ('243b0b73' || 'bbd102cf' || '0b6e19fc' || 'dc2e4ff9' || 'dd31396f' || 'b4670e78' || '1feb0ea1' || 'cdb5d069'),
    ('35fea413' || 'ed07942f' || 'cf24cd12' || 'cd73e189' || 'dbb859e8' || '6d07d3d7' || '8cb09a2c' || '06ec7c78'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
