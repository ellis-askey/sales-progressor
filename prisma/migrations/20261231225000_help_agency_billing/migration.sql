-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-agency-billing', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w082', 5, 'd94e4ab8', 'start',
    'Open Account › Billing. Compare Current invoice with Invoice history. Charges for this month may still be building.',
    'Open Account › Billing. Compare Current invoice with Invoice history. With Business administration, ask for the agency’s current month and pending credits. Compare the running amount with recorded invoices, which can update later. A charge on a file and a payment are separate. Keep payment details and acceptance of terms in TSP.',
    'Agency directors only. Compare the current UK month and credit deductions with the Billing screen. Keep invoice records separate from the running amount, external progressors and any payment. Existing payment and first exchange rules stay in TSP.',
    ('9c086e25' || '560d89ca' || '7e74e9fa' || '6cd33a5a' || '4897c4c3' || 'ae50f4db' || '86d27245' || 'c026d4c3'),
    ('2daa6829' || '5c39b745' || 'cf5e08dc' || 'b5241bed' || '56e5875a' || '22de6aa3' || '31af7298' || 'e35cdfba')),
  ('help.w098', 2, 'd94e4ab8', 'finish',
    'If you see No payment yet, the figures show what the plan would cost. You’ll be asked to add a card when billing starts. For an active subscription, check the current terms before changing it.',
    'An owner can ask the assistant for this month’s plan calculation, including extra team members and sales. It is an estimate. Open Settings › Billing in TSP to check the next payment, current status and dates. If it says No payment yet, you can see what the plan would cost. Review the terms and make any changes there.',
    'Progression owners only. Compare the current team and sales with the plan calculation. Show the UK month. Never present that figure as the next payment, balance or proof of payment. Keep provider details and changing the subscription in TSP.',
    ('5813d7f1' || 'facacf70' || '361bfa05' || '34949494' || '6aea6bdb' || '7d92fe3c' || '4baa2dbd' || 'dd7d028c'),
    ('ad347fb6' || '76ae37c4' || '5cae3180' || '9d7cf683' || 'bceea3cc' || '5e381b7f' || '5aa5267f' || '95567cef')),
  ('help.w114', 26, 'jan04-own-connections', 'finish',
    'Choose only the extras you need and allow access. Personal settings and drafts includes private tasks, colleague requests and progress, sale drafts, preferences, templates, sending addresses, inbox status, filing suggestions and writing style. Business administration can share team settings, partners, private notes, fees, clients and invoices, by role. Support shares team conversations and agency CRM requests. Reconnect to change permissions. With write access it can add activity notes and change file tasks directly. Check each sensitive change in TSP, including emails, replacing a buyer, filing mail and changes in the extra areas. Every document, including a draft memorandum, needs separate approval. Check the file and connection first. The provider may retain a copy. Approvals work once while you have access. Keep passwords and payment details in TSP.',
    'Allow only the extras you need. Personal settings and drafts includes private tasks, colleague requests and progress, sale drafts, preferences, templates, sending addresses, inbox status, filing suggestions and writing style. Business administration can share team settings, partners, private notes, fees, clients, invoices, agency totals, credits and terms status, by role. Support shares team conversations and agency CRM requests. Reconnect to change permissions. With write access it can add activity notes and change file tasks directly. Check each sensitive change in TSP, including emails, replacing a buyer, filing mail and changes in the extra areas. Every document, including a draft memorandum, needs separate approval. Check the file and connection first. The provider may retain a copy. Approvals work once while you have access. Keep passwords and payment details in TSP.',
    'Only agency directors can allow live agency totals, credits and terms status. Existing optional permissions need reconnection before the assistant can see the new information. Payment details and signing remain in TSP.',
    ('de5b0b72' || '9e7ea29b' || 'f65522a2' || '4663cd67' || 'a0a45aef' || '845d56f5' || '801d33d4' || 'e2e902ad'),
    ('fd836061' || '4a666c21' || '7456b678' || '1a7ec83d' || 'cf66c4e2' || 'd103d737' || '929a3a74' || '9ddfdfac'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
