-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-mcp-portal-invitations', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w032', 3, 'bcb841e2a505', 'finish',
    'Add & send portal invite saves a new contact and sends their link. If the contact is already listed, use the invitation or resend option beside their name.',
    'Add & send portal invite saves a new contact and sends their link. If the contact is already listed, use the invitation or resend option beside their name. In chat, add a missing client first. Review the current address and message in TSP and approve each invitation separately. Resending uses the existing link. Resetting a link is a separate choice that stops the old one working. A change to the link, recipient or message needs a fresh review. If the approval expires, review again. A held invite has not been sent. If the send fails, check the file before trying again.',
    'For professional file users. Separate adding a client, inviting, resending and resetting access. A failed or held attempt must never be reported as sent. Keep private links out of chat.',
    ('02ec82b5' || 'e53ee560' || '741eeb7d' || '7a8cf2a7' || '11982309' || '1ffb359e' || 'd2b2c675' || 'd5c6003a'),
    ('0c4ec715' || 'fa6510ae' || '80d74811' || '60eeca2c' || 'ac5a721c' || '752b6263' || '915711d0' || '11e1921e'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
