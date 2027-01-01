-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-personal-sender', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w085', 4, 'jan04-checked-sync', 'finish',
    'Connect and repair your mailbox in TSP. With Personal settings and drafts, ask your assistant to check your own filing addresses, last sync and any problems. Keep passwords, verification codes and sign-in in TSP. An inbox connected in Account belongs to you. You do not need to link it to a separate client. Check your own address and the last successful sync. A saved address can still need reconnection. With permission to make changes, ask for Check now on one personal inbox. Confirm the address in TSP each time. TSP can file mail and attachments, including sent mail when enabled. Check Needs filing for uncertain matches. Your assistant receives counts only. If the result is unclear, review your sale history before trying again.',
    'Connect and repair your mailbox in TSP. With Personal settings and drafts, ask your assistant to check your own filing addresses, last sync and any problems. Keep passwords, verification codes and sign-in in TSP. An inbox connected in Account belongs to you. You do not need to link it to a separate client. Check your own address and the last successful sync. A saved address can still need reconnection. With permission to make changes, ask for Check now on one personal inbox. Confirm the address in TSP each time. TSP can file mail and attachments, including sent mail when enabled. Check Needs filing for uncertain matches. Your assistant receives counts only. You can also ask to turn off sending from one personal IMAP inbox. Check the address and approve it in TSP. The inbox stays connected for incoming mail. Turn sending back on in Connections.',
    'Separate a check for incoming mail from a confirmed change to stop sending. Provider sign-in, enabling sending and verification remain in Connections.',
    ('0088fdb7' || 'cd366d35' || 'dcf73e1c' || 'a978ee62' || '44e1508a' || '377e9f93' || '4c36b346' || '3fe965c6'),
    ('1e0fdf63' || '01bd3851' || 'c8ed276d' || 'c6cc002d' || '8b8dff36' || 'e555aa6b' || '663c15b3' || 'e5305be8')),
  ('help.w104', 4, 'jan04-checked-sync', 'finish',
    'Connect and repair your mailbox in TSP. With Personal settings and drafts, ask your assistant to check your own filing addresses, last sync and any problems. Keep passwords, verification codes and sign-in in TSP. The personal list keeps client-specific inboxes separate. An owner can check their own reply mailbox for an active client with both Personal settings and drafts and Business administration. With permission to make changes, ask for Check now on one personal inbox. Confirm the address in TSP each time. TSP can file mail and attachments, including sent mail when enabled. Check Needs filing for uncertain matches. Your assistant receives counts only. If the result is unclear, review your sale history before trying again.',
    'Connect and repair your mailbox in TSP. With Personal settings and drafts, ask your assistant to check your own filing addresses, last sync and any problems. Keep passwords, verification codes and sign-in in TSP. The personal list keeps client-specific inboxes separate. An owner can check their own reply mailbox for an active client with both Personal settings and drafts and Business administration. With permission to make changes, ask for Check now on one personal inbox. Confirm the address in TSP each time. TSP can file mail and attachments, including sent mail when enabled. Check Needs filing for uncertain matches. Your assistant receives counts only. You can also ask to turn off sending from one personal IMAP inbox. Check the address and approve it in TSP. The inbox stays connected for incoming mail. Turn sending back on in Connections.',
    'Separate a check for incoming mail from a confirmed change to stop sending. Provider sign-in, enabling sending and verification remain in Connections.',
    ('e74209de' || '07982bcc' || 'c0c82b10' || 'a358b7ff' || '429cd638' || 'b37cbcb7' || 'b045d77b' || 'd4612819'),
    ('4ae2e710' || 'c135741a' || 'ff4f0255' || '71407e9e' || 'dfe5a5dd' || '70d3c4c7' || '6095b2ce' || 'a2a475e6')),
  ('help.w087', 2, 'jan04-sender-status', 'start',
    'Open Account, choose Connections and find Sending addresses. Check which address is listed and whether TSP already recognises your agency’s domain.',
    'Open Account, choose Connections and find Sending addresses. With Personal settings and drafts, ask which address TSP uses for personal emails on self-managed sales. The sign-in address, a connected sending inbox and verified addresses can differ. Check the route and address together. When the route is the shared address, do not assume clients see your work address. If you turn off sending, the inbox stays connected for incoming mail. A verified domain can still send. Review the inbox and approve in TSP. Turn sending back on and complete verification in Connections.',
    'Distinguish the sign-in address and the current route for personal mail. Explain approval for stopping mailbox sending and the separate verification boundary.',
    ('8f56b9ac' || '1a09d49c' || '4704d8eb' || '08d96c4b' || 'c168c93f' || '3801b422' || '1696dfba' || '08feb23e'),
    ('6d65df9b' || 'a8b70cf9' || '27d9fa6a' || 'a199a574' || 'cebba143' || '5dee649b' || '452c8ad2' || '93764689')),
  ('help.w102', 4, 'jan04-email-design', 'start',
    'Open Settings › Emails and choose Sender. Check whether you’re verifying an individual email address or a domain. A connected assistant with Business administration access can check the saved sender and domain status for your business or an active client. Complete verification in TSP. Email design and sender verification are separate. A design test uses the Sales Progressor sender and your own account address. Receiving a sample does not verify the address or domain.',
    'Open Settings › Emails and choose Sender. Check whether you’re verifying an address or a domain. With Business administration access, ask a connected assistant to check the saved sender and domain status for your business or an active client. Choose the client to check their own sender. A personal inbox is separate from the sender used for managed sales. Complete verification in TSP. Email design tests use the Sales Progressor sender and your own account address. A sample does not verify the address or domain.',
    'Separate client-facing and business sender checks. Provide the signed-in page only to the current owner.',
    ('a97c1654' || 'd0458c03' || '4064801a' || '3c32dc91' || '843e758d' || 'c478c7bc' || '42cd02a5' || 'fa8f8fdd'),
    ('26847e59' || '8661a354' || 'c7dad436' || '8e58df3b' || 'f3a571bb' || '09bd3af2' || '278c6a48' || 'a95503e0'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
