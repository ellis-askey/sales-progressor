-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-email-suggestions', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w031', 4, 'jan04-compose-mail', 'finish',
    'To write to someone, choose New email and check the sale and recipients. If you use a connected assistant, review the sender, message and any linked step in TSP before approving. A scheduled message waits in your list until it is processed.',
    'To write to someone, choose New email and check the sale and recipients. If you use a connected assistant, review the sender, message and any linked step in TSP before approving. A scheduled message waits in your list until it is processed. A filed email can have suggestions. Check the sender and property first. A connected assistant can prepare a missing phone number, a to-do without a due date or an update on a linked sale. Review one decision at a time in TSP. Dismiss hides the suggestion for everyone on that file. Confirm a milestone on your own sale separately and check for client updates before approving. Reading the email changes nothing.',
    'Eligible file users can act on existing signature and email suggestions. Explain the shared dismissal, date checks, separate file confirmation and absence of automatic changes.',
    ('91839bad' || '88ac3ef1' || '2a684cd7' || '20d22656' || '1df3b14d' || 'eae24c70' || '86e3573b' || '494ecad1'),
    ('68631e9d' || 'bfc59764' || '8473ea3d' || '96e0d043' || 'b81a6d9a' || 'ffe5f268' || 'ad700097' || '3abfa328')),
  ('help.w114', 33, 'jan04-agency-introductions', 'finish',
    'Personal settings covers tasks, colleague requests, progress, drafts, preferences, templates, sending addresses, inbox status, filing suggestions and writing style. Business administration can share team settings, partners, notes, fees, clients, requests, introductions, invoices, layout, schedules, credits and totals by role. Support shares team conversations, attachment names and agency CRM requests. You can also approve feedback and guide ratings. Reconnect to change permissions. Write access lets an assistant add activity notes and change file tasks directly. Review sensitive changes in TSP, including new clients, buyer changes and automatic invoice email. Every document needs separate approval, including memoranda and support attachments. Check the file and connection. Providers may keep copies. Use each approval once. Keep private links, passwords and payment details in TSP.',
    'Personal settings covers tasks, colleague requests, progress, drafts, preferences, templates, sending addresses, inbox status, filing suggestions and writing style. Business administration can share team settings, partners, notes, fees, clients, requests, introductions, invoices, layout, schedules, credits and totals by role. Support shares team conversations, attachment names and agency CRM requests. You can also approve feedback and guide ratings. Reconnect to change permissions. With write access, assistants can add notes and change file tasks directly. Review sensitive changes in TSP, including email suggestions, new clients, buyer changes and automatic invoice email. Every document needs separate approval, including memoranda and support attachments. Check the file. Providers may keep copies. Use each approval once. Keep private links, passwords and payment details in TSP.',
    'Show connected professional users that acting on a suggestion from a filed email requires approval even when they can add ordinary file tasks directly.',
    ('25f7c615' || '6bc27274' || '078ccdf9' || '70f846c3' || '6af3fb59' || '89c3c75a' || '1cde9f70' || 'dab29953'),
    ('b76c3aeb' || 'f3ecf304' || '5b426b2f' || '6b230963' || '9cfc41c9' || '1f434531' || '09477ca9' || 'cf34b570'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
