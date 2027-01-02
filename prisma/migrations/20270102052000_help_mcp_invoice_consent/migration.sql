-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-invoice-consent', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w082', 7, 'jan04-billing-pages', 'start',
    'Open Account › Billing. Compare Current invoice with Invoice history. With Business administration, ask for the agency’s current month and pending credits. Compare the running amount with recorded invoices, which can update later. A charge on a file and a payment are separate. Keep payment details and acceptance of terms in TSP. Ask for older records in batches. Only issued, paid and failed bills appear in Invoice history. Follow the signed-in link to check the current preview, download a bill or review the terms yourself. The preview appears when there is a billed sale, a trial exchange or a pending credit.',
    'Open Account › Billing. Compare Current invoice with Invoice history. Choose Business administration to ask for recorded invoices, the current month and pending credits. Compare the running amount with recorded invoices, which can update later. A charge on a file and a payment are separate. Keep payment details and acceptance of terms in TSP. Ask for older records in batches. Only issued, paid and failed bills appear in Invoice history. Follow the signed-in link to check the current preview, download a bill or review the terms yourself. The preview appears when there is a billed sale, a trial exchange or a pending credit.',
    'W082 start. Agency directors. Both recorded invoices and the live preview require Business administration.',
    ('2098ac66' || '533ca8aa' || '22563f1e' || '9bcf5cd9' || 'a5c44c7e' || '2fccca1c' || 'fe292532' || 'e538e98b'),
    ('00d2f746' || '675a08d4' || 'f04e0575' || '8bf2a1ec' || 'c1e172d7' || '2b046695' || '65bb4245' || '54a82e71')),
  ('help.w098', 4, 'jan04-billing-pages', 'finish',
    'An owner can ask the assistant for this month’s plan calculation, including extra team members and sales. It is an estimate. Open Settings › Billing in TSP to check the next payment, current status and dates. If it says No payment yet, you can see what the plan would cost. Review the terms and make any changes there. The assistant can give you the link to this page. For bills you send to clients, ask for your client invoice list instead.',
    'An owner with Business administration can ask the assistant for this month’s plan calculation, including extra team members and sales. It is an estimate. Open Settings › Billing in TSP to check the next payment, current status and dates. If it says No payment yet, you can see what the plan would cost. Review the terms and make any changes there. The assistant can give you the link to this page. For bills you send to clients, ask for your client invoice list instead.',
    'W098 finish. A progression owner needs Business administration to check the platform bill.',
    ('ed18db18' || '37fe2549' || 'a4e543d4' || 'e056856d' || '740902f8' || '192fe7ac' || '1a7aa977' || 'eb7b9e4c'),
    ('7410fd53' || 'b9b84e88' || 'ea25b98f' || '85b9905c' || '76cc1960' || 'a2996b7c' || '22b7d389' || 'cec8e4be')),
  ('help.w114', 57, 'jan04-progression-team', 'finish',
    'Personal settings shares drafts, tasks, preferences, alerts, templates, signatures, senders, inbox status, filing tips and writing style. Business administration covers teams, invites, email wording, partners, fees, clients, signatures, requests, invoices, schedules and credits by role. Directors reconnect for removed members and negotiator details. Owners reconnect for team invitations. Extra seats can cost money immediately. Review each change in TSP. Support shares chats, attachment names and CRM requests. Approve feedback, notes, tasks, transfers, handovers, group mail, sharing, contacts, tests, imports, new clients, buyer changes and invoice emails in TSP. Refresh replaces the summary. Each document needs separate approval, including memos and support files. Providers may retain data. Keep private links, passwords and payment details in TSP.',
    'Sales access includes your bell alerts, including names and titles on to-dos without a sale. Choose Personal settings for tasks, drafts, preferences, templates, signatures, senders, inbox status, filing tips and writing style. Business administration covers teams, invites, email wording, partners, fees, clients, signatures, requests, invoices, schedules and credits by role. Directors reconnect for removed members and negotiator details. Owners reconnect for team invitations. Extra seats can cost money immediately. Review each change in TSP. Support shares chats, attachment names and CRM requests. Approve feedback, notes, tasks, transfers, handovers, group mail, sharing, contacts, tests, imports, new clients, buyer changes and invoice emails in TSP. Refresh replaces the summary. Each document needs separate approval, including memos and support files. Providers may retain data. Keep private links, passwords and payment details in TSP.',
    'W114 finish. All professional roles. Bell alerts stay visible under sales access. Only eligible directors and owners can share invoice records.',
    ('57b8c052' || '3f711a57' || '59bd6e46' || '752d445e' || '9e2f0545' || '8ee9042a' || '35bd1dc1' || 'be9d8402'),
    ('9929baef' || 'ded313fc' || '22fb02c6' || 'f0856fa4' || 'c1da270e' || 'b3eeedd1' || 'd8a30b56' || 'ac06d830'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
