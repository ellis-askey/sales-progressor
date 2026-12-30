-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-pending-mail', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('mail.pending.move', 1, 'd94e4ab8', 'retry',
    'If the email has already been sent or cancelled, you can’t move it. Refresh the list and check the latest status before trying again.',
    'If the email has been sent or cancelled, you cannot move it. With a connected assistant, pick a future pending email and check the new working day before approving. Check messages that are due or held in Auto emails.',
    'January MCP pending mail. Professionals with Auto emails access. Check working days, stale reviews and already due or held emails.',
    ('bc91194f' || 'ecc5a8d0' || '27ad8965' || '24192650' || '90cb1cc2' || '9acfdce9' || '5957e52c' || 'b4dcf29e'),
    ('102f4ae0' || 'df114158' || '835e84d7' || '89e8d42e' || '48089681' || '65176897' || 'be3a5ebd' || 'eec7f6e8')),
  ('help.w068', 2, 'd94e4ab8', 'finish',
    'Open the entry to see its details. A predicted chase can change as the sale progresses.',
    'Open an entry for details. A predicted chase can still change. A connected assistant can list pending emails in your Auto emails view. Check History separately to find past sends.',
    'January MCP pending mail. Professionals with Auto emails access. Verify role and file access, scheduled entries and forecast separation.',
    ('26daf8de' || '0f3f31bd' || 'e6cb58b0' || '5b46e475' || '71b2d2ca' || '3b2db5df' || '4f8123ce' || '98d23b6d'),
    ('72c38e4a' || '7c558873' || '7e94fd8d' || '22622c3b' || '7b61104b' || '5f90060d' || '07497a95' || '369cd53b')),
  ('help.w113', 1, 'd94e4ab8', 'retry',
    'If the message has already left the queue, check History. Cancelling cannot recall an email already sent.',
    'If the message has left the queue, check History. You cannot recall an email already sent. With a connected assistant, check the property, recipient and schedule before approving cancellation. Check held messages in Auto emails.',
    'January MCP pending mail. Professionals with Auto emails access. Check eligible cancellation, a concurrent send, changed recipients and holds.',
    ('78e6c9bc' || '02bb231d' || '11c3824b' || '46ef19bb' || '167faffd' || 'd28fcdd2' || '2c71aba2' || 'a1fc7f32'),
    ('ee16e8d4' || 'e0af86db' || '39f75e6d' || '673bd7cb' || '1ba6690e' || '9373f262' || '2a9aca6b' || '5ce5ce27')),
  ('help.w114', 3, 'jan04-file-handover', 'finish',
    'Choose Allow access to continue. With permission to make changes, the assistant can add notes and change tasks directly. Approve sending email, sharing documents, updating introductions and recording key collection separately in Sales Progressor. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once.',
    'Choose Allow access to continue. With permission to make changes, the assistant can add notes and change tasks directly. Approve sending or changing queued email, sharing documents, updating introductions and recording key collection separately in Sales Progressor. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once.',
    'January MCP pending mail. Enabled professionals. Distinguish a held email from an eligible pending message and check independent approval.',
    ('291502ba' || '1ccdd518' || '7b3fa30c' || '7b0a6616' || '4683e147' || 'b76134fc' || '69842369' || '1a8caa6f'),
    ('6269d03a' || 'c8a48442' || '3303233f' || '76d29f87' || 'fe82a5f2' || 'fb5bfb7f' || '4c6162fd' || '1220974f'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
