-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-checked-sync', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w072', 3, 'jan04-unfiled-mail', 'finish',
    'On the Hub, choose the matching sale in Needs filing. With a connected assistant, ask for your list and choose one message or one conversation. Check every person, subject and sale in TSP before approving. Dismissing removes the item from this list. Use TSP for connected Outlook originals and attachments. Check the sale history before trying again.',
    'On the Hub, choose the matching sale in Needs filing. With a connected assistant, ask for your list and choose one message or one conversation. Check every person, subject and sale in TSP before approving. Dismissing removes the item from this list. Use TSP for connected Outlook originals and attachments. Check the sale history before trying again. If you use Check now through chat, review the inbox in TSP. TSP may file messages and attachments on sales you can access. Other matches may need your help. Your assistant receives counts. An unfinished check may already have filed some mail.',
    'Explain the separate approval for one mailbox, file access checks, what stays in TSP and how to handle an uncertain result. Personal settings and draft access plus write permission required. Provider setup stays in TSP.',
    ('acbeba4c' || 'f5aa184e' || 'f6a6fda9' || '091c212a' || '3b6fbbbc' || 'ca471ee5' || '35dd81bb' || 'd909bc38'),
    ('bc02a22a' || '9b1b9a30' || '3513aae1' || '3de5c3f8' || '21947501' || 'f917b03f' || 'a0e888d0' || 'f5e75ef1')),
  ('help.w085', 3, 'jan04-client-reply-inbox', 'finish',
    'Connect and repair your mailbox in TSP. With Personal settings and drafts, ask your assistant to check your own filing addresses, last sync and any problems. Keep passwords, verification codes and sign-in in TSP. An inbox connected in Account belongs to you. You do not need to link it to a separate client. Check your own address and the last successful sync. A saved address can still need reconnection.',
    'Connect and repair your mailbox in TSP. With Personal settings and drafts, ask your assistant to check your own filing addresses, last sync and any problems. Keep passwords, verification codes and sign-in in TSP. An inbox connected in Account belongs to you. You do not need to link it to a separate client. Check your own address and the last successful sync. A saved address can still need reconnection. With permission to make changes, ask for Check now on one personal inbox. Confirm the address in TSP each time. TSP can file mail and attachments, including sent mail when enabled. Check Needs filing for uncertain matches. Your assistant receives counts only. If the result is unclear, review your sale history before trying again.',
    'Explain the separate approval for one mailbox, file access checks, what stays in TSP and how to handle an uncertain result. Personal settings and draft access plus write permission required. Provider setup stays in TSP.',
    ('ec03893f' || '0038daef' || '397c79ee' || 'a4f0b75f' || '82086bee' || 'f7c51f96' || '046acc16' || 'fc016132'),
    ('0088fdb7' || 'cd366d35' || 'dcf73e1c' || 'a978ee62' || '44e1508a' || '377e9f93' || '4c36b346' || '3fe965c6')),
  ('help.w104', 3, 'jan04-client-reply-inbox', 'finish',
    'Connect and repair your mailbox in TSP. With Personal settings and drafts, ask your assistant to check your own filing addresses, last sync and any problems. Keep passwords, verification codes and sign-in in TSP. The personal list keeps client-specific inboxes separate. An owner can check their own reply mailbox for an active client with both Personal settings and drafts and Business administration.',
    'Connect and repair your mailbox in TSP. With Personal settings and drafts, ask your assistant to check your own filing addresses, last sync and any problems. Keep passwords, verification codes and sign-in in TSP. The personal list keeps client-specific inboxes separate. An owner can check their own reply mailbox for an active client with both Personal settings and drafts and Business administration. With permission to make changes, ask for Check now on one personal inbox. Confirm the address in TSP each time. TSP can file mail and attachments, including sent mail when enabled. Check Needs filing for uncertain matches. Your assistant receives counts only. If the result is unclear, review your sale history before trying again.',
    'Explain the separate approval for one mailbox, file access checks, what stays in TSP and how to handle an uncertain result. Personal settings and draft access plus write permission required. Provider setup stays in TSP.',
    ('29a3ca3a' || '33465aa0' || '718e5359' || '2bc4c538' || 'ed1ffd84' || 'fb6e66d6' || 'db329a46' || '59f95223'),
    ('e74209de' || '07982bcc' || 'c0c82b10' || 'a358b7ff' || '429cd638' || 'b37cbcb7' || 'b045d77b' || 'd4612819'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
