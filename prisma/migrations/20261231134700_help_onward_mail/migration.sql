-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-onward-mail', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w022', 2, 'jan04-linked-sales', 'start',
    'Open the property from Files and check the address and buyer. Look at Overview for the current position.',
    'From Files, open the sale and check the address and current buyer. In Overview, check the linked move. A seller can be asked to set up or update their onward purchase. A buyer can be asked about their own sale. Check that the client has portal access, then review the message for that person in TSP.',
    'File readers and eligible senders. Name the correct client and move for setup and update. No reminder to a neighbour’s client.',
    ('f6aa3a40' || 'e5042dc8' || '5138dfee' || 'a8569bb7' || '0ee17777' || 'f7663c9d' || '0ff04017' || 'e9aef4a9'),
    ('5dc3df7e' || '25db2c92' || '74f4cfa4' || 'eaa2ac5b' || '145e2cc2' || '3f6fc0c8' || '993e084e' || '1bc3903f')),
  ('help.w067', 2, 'jan04-compose-mail', 'retry',
    'If a recipient is missing, check for an address already included. If sending was interrupted, check correspondence before sending again.',
    'Check whether a missing address is already included. Before retrying, check scheduled mail and correspondence. For a reminder about a client’s other move, check the client and wording in TSP before approving each message. TSP adds the private link at delivery. If the client’s details change, prepare the reminder again.',
    'Eligible senders. A connected assistant can request a reminder for one portal client. Check queued and withheld mail before retrying. Never copy a private link into chat.',
    ('0182fcaf' || 'fbb58df9' || '069030c5' || 'dd756cdf' || '77592a2f' || 'f3436185' || '0acd2230' || '3070a9a7'),
    ('38179ea6' || '6cb3ccff' || '97e5dcbb' || '3359ba03' || '7f720167' || '04241ef0' || '3d44f90a' || 'cf71e11f'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
