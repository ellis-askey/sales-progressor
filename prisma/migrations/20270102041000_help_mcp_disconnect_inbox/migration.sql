-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-disconnect-inbox', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w085', 5, 'jan04-personal-sender', 'finish',
    'Connect and repair your mailbox in TSP. With Personal settings and drafts, ask your assistant to check your own filing addresses, last sync and any problems. Keep passwords, verification codes and sign-in in TSP. An inbox connected in Account belongs to you. You do not need to link it to a separate client. Check your own address and the last successful sync. A saved address can still need reconnection. With permission to make changes, ask for Check now on one personal inbox. Confirm the address in TSP each time. TSP can file mail and attachments, including sent mail when enabled. Check Needs filing for uncertain matches. Your assistant receives counts only. You can also ask to turn off sending from one personal IMAP inbox. Check the address and approve it in TSP. The inbox stays connected for incoming mail. Turn sending back on in Connections.',
    'Connect or repair an inbox in TSP. Keep sign-in, passwords and codes there. With Personal settings and drafts, check your own filing addresses, last sync and problems. With permission to make changes, approve one address and action at a time in TSP. Check now can file mail and attachments, including sent items when enabled. Your assistant receives counts. Check Needs filing for uncertain matches. Turn off sending keeps an IMAP inbox connected for incoming mail. Disconnect removes one Outlook or IMAP connection, stopping filing and any sending through it. Filed messages stay. Check your sender afterwards. Turn sending back on or reconnect in Connections.',
    'Personal mailbox disconnection requires separate approval. Distinguish removing the connection from turning off sending, provider setup and client mailbox controls.',
    ('1e0fdf63' || '01bd3851' || 'c8ed276d' || 'c6cc002d' || '8b8dff36' || 'e555aa6b' || '663c15b3' || 'e5305be8'),
    ('0d24bc0b' || 'd82589f3' || '4c17a9cc' || '38ed0659' || 'cfa50636' || 'c36531ef' || '1b8a7f8a' || 'fa294943')),
  ('help.w104', 5, 'jan04-personal-sender', 'finish',
    'Connect and repair your mailbox in TSP. With Personal settings and drafts, ask your assistant to check your own filing addresses, last sync and any problems. Keep passwords, verification codes and sign-in in TSP. The personal list keeps client-specific inboxes separate. An owner can check their own reply mailbox for an active client with both Personal settings and drafts and Business administration. With permission to make changes, ask for Check now on one personal inbox. Confirm the address in TSP each time. TSP can file mail and attachments, including sent mail when enabled. Check Needs filing for uncertain matches. Your assistant receives counts only. You can also ask to turn off sending from one personal IMAP inbox. Check the address and approve it in TSP. The inbox stays connected for incoming mail. Turn sending back on in Connections.',
    'Connect or repair an inbox in TSP. Keep sign-in, passwords and codes there. With Personal settings and drafts, check your own filing addresses, last sync and problems. Client inboxes are separate. Owners with Business administration too can check their reply mailbox for an active client. With permission to make changes, approve one address and action at a time in TSP. Check now can file mail and attachments, including sent items when enabled. Your assistant receives counts. Check Needs filing for uncertain matches. Turn off sending keeps an IMAP inbox connected for incoming mail. Disconnect removes one Outlook or IMAP connection, stopping filing and any sending through it. Filed messages stay. Check your sender afterwards. Turn sending back on or reconnect in Connections.',
    'Personal mailbox disconnection requires separate approval. Distinguish removing the connection from turning off sending, provider setup and client mailbox controls.',
    ('4ae2e710' || 'c135741a' || 'ff4f0255' || '71407e9e' || 'dfe5a5dd' || '70d3c4c7' || '6095b2ce' || 'a2a475e6'),
    ('0e7ad3b9' || 'ffa18316' || '95f30f04' || 'c8edbd78' || 'e9889ea0' || 'caa561b9' || '17e39394' || '4942b328'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
