-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-client-reply-inbox', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w085', 2, 'jan04-own-connections', 'finish',
    'Connect and repair your mailbox in TSP. With Personal settings and drafts, ask your assistant to check your own filing addresses, last sync and any problems. Keep passwords, verification codes and sign-in in TSP.',
    'Connect and repair your mailbox in TSP. With Personal settings and drafts, ask your assistant to check your own filing addresses, last sync and any problems. Keep passwords, verification codes and sign-in in TSP. An inbox connected in Account belongs to you. You do not need to link it to a separate client. Check your own address and the last successful sync. A saved address can still need reconnection.',
    'Separate personal filing connections from per-client reply mailbox status. Use both opt-ins and an active relationship for the owner. Never share stored provider errors or credentials.',
    ('35fbb23c' || 'f521f4e5' || '4675253c' || '17e63dee' || '13bfc9d3' || '9b863788' || '15e32e5d' || '54b18fa3'),
    ('ec03893f' || '0038daef' || '397c79ee' || 'a4f0b75f' || '82086bee' || 'f7c51f96' || '046acc16' || 'fc016132')),
  ('help.w095', 3, 'jan04-client-agencies', 'finish',
    'Save the rate for new assignments. Existing sales keep their agreed terms. With Business administration access a connected assistant can prepare a rate change. Check the agency and every amount before approving in TSP. Keep setup links and mailbox sign-in in TSP.',
    'Save the rate for new assignments. Existing sales keep their agreed terms. With Business administration access a connected assistant can prepare a rate change. Check the agency and every amount before approving in TSP. Keep setup links and mailbox sign-in in TSP. To check where replies for one active client arrive, enable Personal settings and drafts as well. Ask about that client’s inbox. Compare the connected address with the sending address. Only your own connection is visible. Check the last successful sync and reconnect in Clients if needed.',
    'Separate personal filing connections from per-client reply mailbox status. Use both opt-ins and an active relationship for the owner. Never share stored provider errors or credentials.',
    ('a49d88fa' || '5353157e' || '14cdbd1a' || '9b32726d' || '7880486a' || 'b0f3d819' || '40f789d7' || '2b02f4b9'),
    ('29c93b64' || '63df357b' || 'bf7fea73' || '8642a465' || '7c394188' || 'b28c5958' || '0e70d617' || '8fae497c')),
  ('help.w104', 2, 'jan04-own-connections', 'finish',
    'Connect and repair your mailbox in TSP. With Personal settings and drafts, ask your assistant to check your own filing addresses, last sync and any problems. Keep passwords, verification codes and sign-in in TSP.',
    'Connect and repair your mailbox in TSP. With Personal settings and drafts, ask your assistant to check your own filing addresses, last sync and any problems. Keep passwords, verification codes and sign-in in TSP. The personal list keeps client-specific inboxes separate. An owner can check their own reply mailbox for an active client with both Personal settings and drafts and Business administration.',
    'Separate personal filing connections from per-client reply mailbox status. Use both opt-ins and an active relationship for the owner. Never share stored provider errors or credentials.',
    ('23c190d3' || 'fe4ddb9f' || '9c20f8d8' || '9d9c8f9e' || 'd5fbef40' || 'fdc87792' || '3cd68948' || 'a07f32ba'),
    ('29a3ca3a' || '33465aa0' || '718e5359' || '2bc4c538' || 'ed1ffd84' || 'fb6e66d6' || 'db329a46' || '59f95223'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
