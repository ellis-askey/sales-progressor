-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-cancel-invitation', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w080', 5, 'jan04-agency-member', 'finish',
    'With Business administration, ask about current or removed colleagues, a negotiator’s work details or an outstanding invitation. Check role and expiry. Send, resend or cancel invitations in TSP. Directors can review an agency rename, a change of file access, name, job title or direct mobile, or a photo reset. Upload photos in TSP. Removing a negotiator ends access and keeps history. Reinstating restores their previous file access. Check the person and access before approving each change in TSP.',
    'With Business administration, ask about current or removed colleagues, a negotiator’s work details or an outstanding invitation. Check role and expiry. Send or resend invitations in TSP. To cancel in chat, check the name, email address, role and date. Approve one cancellation at a time. You can clear expired invitations too. Cancellation stops the link working and leaves existing accounts unchanged. Directors can review an agency rename, a change of file access, name, job title or direct mobile, or a photo reset. Upload photos in TSP. Removing a negotiator ends access and keeps history. Reinstating restores their previous file access. Check the person and access before approving each change in TSP.',
    'W080 finish. Agency directors can cancel pending invitations to either role with separate review, including expired invitations. No email or membership change.',
    ('88fed7c1' || '0654b7ce' || 'eb898685' || 'dca2e2a1' || '8cd4f4cb' || '896ab390' || '96f6d668' || '114fd711'),
    ('2d427265' || 'edaeb205' || 'a5341357' || '48aac745' || '1036f300' || '251d5a2a' || 'a65fe391' || '1a8c2de8'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
