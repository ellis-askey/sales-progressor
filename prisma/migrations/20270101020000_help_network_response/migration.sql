-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-agency-introductions', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w093', 2, 'jan04-client-agencies', 'finish',
    'Check the agency before removing it. Active and on-hold sales must finish first. Removal keeps rates and sale history. Choose Reinstate to work together again. With Business administration access, a connected assistant can also prepare these changes or correct a name while the agency you set up is still pending. Approve each change in TSP.',
    'Check the agency before removing it. Active and on-hold sales must finish first. Removal keeps rates and sale history. Choose Reinstate to work together again. With Business administration access, a connected assistant can also prepare these changes or correct a name while the agency you set up is still pending. Approve each change in TSP. An agency can also ask to connect with your business. Check its name and introduction in Clients. The owner can ask a connected assistant to show these requests and prepare an acceptance or a decline. Review the decision in TSP. The requesting director can receive an email. Accepting connects the agency. It assigns no sales. Check any previous rates if you are reconnecting.',
    'Owners can answer pending agency introductions in Clients. Distinguish this direction from outgoing requests. A response can notify the requesting director. Agency-side discovery remains restricted.',
    ('5b35abaa' || 'ef38ed94' || 'cb3aba6c' || '6e5605ea' || 'b6c3b449' || '03c93c8d' || '431af8d4' || '217f09af'),
    ('6f80f926' || 'ccc2ec4a' || 'acc90590' || 'cf5a8b5e' || '2b47575e' || '3a58d20c' || 'cafd5b7a' || 'f318d06b')),
  ('help.w114', 32, 'jan04-help-feedback', 'finish',
    'Personal settings covers tasks, colleague requests, progress, drafts, preferences, templates, sending addresses, inbox status, filing suggestions and writing style. Business administration can share team settings, partners, notes, fees, clients, connections, invoices, layout, schedules, credits and totals by role. Support shares team conversations, attachment names and agency CRM requests. You can also approve feedback and guide ratings. Reconnect to change permissions. Write access lets an assistant add activity notes and change file tasks directly. Review sensitive changes in TSP, including new clients, buyer changes and automatic invoice email. Every document needs separate approval, including memoranda and support attachments. Check the file and connection. Providers may keep copies. Use each approval once. Keep private links, passwords and payment details in TSP.',
    'Personal settings covers tasks, colleague requests, progress, drafts, preferences, templates, sending addresses, inbox status, filing suggestions and writing style. Business administration can share team settings, partners, notes, fees, clients, requests, introductions, invoices, layout, schedules, credits and totals by role. Support shares team conversations, attachment names and agency CRM requests. You can also approve feedback and guide ratings. Reconnect to change permissions. Write access lets an assistant add activity notes and change file tasks directly. Review sensitive changes in TSP, including new clients, buyer changes and automatic invoice email. Every document needs separate approval, including memoranda and support attachments. Check the file and connection. Providers may keep copies. Use each approval once. Keep private links, passwords and payment details in TSP.',
    'Include the owner’s incoming agency requests and introductions. Do not extend discovery or agency privileges.',
    ('5a99ed26' || '715a9ffd' || '67f38576' || '06152777' || '47275dae' || '31086139' || 'bb69af82' || 'e4f09d09'),
    ('25f7c615' || '6bc27274' || '078ccdf9' || '70f846c3' || '6af3fb59' || '89c3c75a' || '1cde9f70' || 'dab29953'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
