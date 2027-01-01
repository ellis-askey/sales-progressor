-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-billing-pages', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w082', 6, 'jan04-agency-billing', 'start',
    'Open Account › Billing. Compare Current invoice with Invoice history. With Business administration, ask for the agency’s current month and pending credits. Compare the running amount with recorded invoices, which can update later. A charge on a file and a payment are separate. Keep payment details and acceptance of terms in TSP.',
    'Open Account › Billing. Compare Current invoice with Invoice history. With Business administration, ask for the agency’s current month and pending credits. Compare the running amount with recorded invoices, which can update later. A charge on a file and a payment are separate. Keep payment details and acceptance of terms in TSP. Ask for older records in batches. Only issued, paid and failed bills appear in Invoice history. Follow the signed-in link to check the current preview, download a bill or review the terms yourself. The preview appears when there is a billed sale, a trial exchange or a pending credit.',
    'Offer only the appropriate signed-in billing page. Owners and directors have distinct billing documents. PDF content, tax information, agreement and payments stay in TSP.',
    ('2daa6829' || '5c39b745' || 'cf5e08dc' || 'b5241bed' || '56e5875a' || '22de6aa3' || '31af7298' || 'e35cdfba'),
    ('2098ac66' || '533ca8aa' || '22563f1e' || '9bcf5cd9' || 'a5c44c7e' || '2fccca1c' || 'fe292532' || 'e538e98b')),
  ('help.w097', 3, 'jan04-invoice-settings', 'finish',
    'With Business administration, ask a connected assistant to propose changes to the business name, short name, time shown to agents or the month used for client invoices. Choose exchange or completion for the billing point. Check sales where the dates are in different months. Approve each change in TSP. Review VAT and enter tax information in TSP.',
    'With Business administration, ask a connected assistant to propose changes to the business name, short name, time shown to agents or the month used for client invoices. Choose exchange or completion for the billing point. Check sales where the dates are in different months. Approve each change in TSP. Review VAT and enter tax information in TSP. Ask for invoice settings and use the VAT link. Only a signed-in business owner can update VAT in TSP.',
    'Offer only the appropriate signed-in billing page. Owners and directors have distinct billing documents. PDF content, tax information, agreement and payments stay in TSP.',
    ('d8e1e392' || '47f514ac' || '672e0898' || 'f4deb12c' || '84d78217' || 'f3db8484' || '3753ef63' || '3a73f034'),
    ('e543e76c' || 'a3353ca5' || 'e639e1c9' || '73f2c6b1' || 'bf223fa2' || 'bdfd2819' || '9bb432d0' || '3a148217')),
  ('help.w098', 3, 'jan04-agency-billing', 'finish',
    'An owner can ask the assistant for this month’s plan calculation, including extra team members and sales. It is an estimate. Open Settings › Billing in TSP to check the next payment, current status and dates. If it says No payment yet, you can see what the plan would cost. Review the terms and make any changes there.',
    'An owner can ask the assistant for this month’s plan calculation, including extra team members and sales. It is an estimate. Open Settings › Billing in TSP to check the next payment, current status and dates. If it says No payment yet, you can see what the plan would cost. Review the terms and make any changes there. The assistant can give you the link to this page. For bills you send to clients, ask for your client invoice list instead.',
    'Offer only the appropriate signed-in billing page. Owners and directors have distinct billing documents. PDF content, tax information, agreement and payments stay in TSP.',
    ('ad347fb6' || '76ae37c4' || '5cae3180' || '9d7cf683' || 'bceea3cc' || '5e381b7f' || '5aa5267f' || '95567cef'),
    ('ed18db18' || '37fe2549' || 'a4e543d4' || 'e056856d' || '740902f8' || '192fe7ac' || '1a7aa977' || 'eb7b9e4c')),
  ('help.w099', 5, 'jan04-invoice-issue', 'start',
    'Open Invoices in Settings and check the client, invoice number, period and amount. With Business administration an owner can ask a connected assistant to check the list, totals and schedule or prepare a change. Automatic monthly sending can issue and email the previous month’s invoices on the first. Completion reminders are a separate choice. For the layout you can choose a template, font, colour, logo visibility and sale price or exchange date columns. Review and approve each change separately in TSP. Preview the result there. Keep logo uploads, wording and all payment details in TSP. For this month’s bill ask about one active client. With write access, check the director, amount, email and PDF description in TSP. Approve each send separately, including a copy where available. A test hold sends nothing. Check the ledger before trying again.',
    'Open the Invoices link in Settings and check the client, invoice number, period and amount. With Business administration an owner can ask a connected assistant to check the list, totals and schedule or prepare a change. Automatic monthly sending can issue and email the previous month’s invoices on the first. Completion reminders are a separate choice. For the layout you can choose a template, font, colour, logo visibility and sale price or exchange date columns. Review and approve each change separately in TSP. Follow the link to check PDFs in TSP. Keep logo uploads, wording and payment details there. For this month’s bill ask about one active client. With write access, check the director, amount, email and PDF description in TSP. Approve each send separately, including a copy where available. A test hold sends nothing. Check the ledger before trying again.',
    'Offer only the appropriate signed-in billing page. Owners and directors have distinct billing documents. PDF content, tax information, agreement and payments stay in TSP.',
    ('bfdd5319' || '72ecc568' || '14660952' || '47771a70' || 'f612bab7' || '0c557dfe' || 'a6ce6b08' || 'edbc96a0'),
    ('1003f10b' || '010d9aaa' || '50c4b3b9' || 'e257a7f7' || 'ebb4cd5c' || 'f9dafee4' || 'a4380483' || '608be55a'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
