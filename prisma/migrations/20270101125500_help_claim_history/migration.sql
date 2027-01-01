-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-claim-history', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w023', 6, 'jan04-relist-follow-up', 'finish',
    'Ask your assistant to check File setup on the existing sale. The percentage shows how much information is on file. Check milestone progress separately. If tenure or the purchase method is missing, supply one detail and check the sale in TSP before approving. When both details are present, TSP can set up missing steps and check reminders. Open File setup again to see what remains. Check the email history separately before assuming an invitation was sent. After a buyer change, check the current names. Before exchange, approve a setup note for professionals with file access or a Hub reminder to check the seller’s onward purchase. You can approve both together. Clients cannot see the note. The reminder leaves the chain links in place.',
    'Check File setup for missing information. The percentage measures information on file. Check progress and sent invitations separately. Supply one missing detail at a time and check the sale in TSP before approving. With tenure and purchase method, TSP can set up steps and check reminders. Claim a link yourself in TSP. Before the first completed step, ask the assistant to show past steps. Check any reported suggestions. Confirm the steps, paired events and dates, including unknown dates. Approve in TSP. This closes the history prompt, checks reminders and excludes the sale from timing averages. After changing the buyer, check the names. Before exchange, approve a setup note for professionals with file access or a Hub reminder to check the seller’s onward purchase, or both. Clients cannot see the note. The reminder leaves links in place.',
    'After human claim, record only confirmed history on an eligible sale. No automatic adoption of suggested steps or exposure of the reporter.',
    ('56d196e4' || 'b2efda44' || 'e1669f12' || '71a8cc7f' || '469a3b63' || '16c14886' || '837c36f1' || 'd20a9373'),
    ('2a8bf369' || 'c880ee03' || 'f21f7d2e' || 'deef331c' || 'cca894c5' || 'dbc480bb' || 'cb977039' || '6fdb20b3'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
