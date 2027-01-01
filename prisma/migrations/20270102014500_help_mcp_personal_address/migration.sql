-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-personal-address', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w087', 3, 'jan04-personal-sender', 'start',
    'Open Account, choose Connections and find Sending addresses. With Personal settings and drafts, ask which address TSP uses for personal emails on self-managed sales. The sign-in address, a connected sending inbox and verified addresses can differ. Check the route and address together. When the route is the shared address, do not assume clients see your work address. If you turn off sending, the inbox stays connected for incoming mail. A verified domain can still send. Review the inbox and approve in TSP. Turn sending back on and complete verification in Connections.',
    'Open Account, choose Connections and find Sending addresses. With Personal settings and drafts, check the address and route used for personal emails on self-managed sales. Your sign-in address can differ. Test sends only to your own verified address. Acceptance means the email service took the message. Check your inbox for delivery. A held or blocked test sends nothing. Removing an entry cancels any pending verification code and link. It leaves your inbox and company domain in place. Confirm each test or removal separately in TSP when using chat. Turning off IMAP sending still allows incoming mail. A verified domain can still send. Enable sending and complete verification in TSP.',
    'W087 start. Personal tests show provider acceptance or a hold. Remove the selected entry and cancel pending verification. No authorisation details in chat.',
    ('6d65df9b' || 'a8b70cf9' || '27d9fa6a' || 'a199a574' || 'cebba143' || '5dee649b' || '452c8ad2' || '93764689'),
    ('bb2d676d' || '132ee93d' || '8c76813f' || '8fe1f923' || 'fd07387b' || '13108537' || 'cc5d436d' || '46af7eda'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
