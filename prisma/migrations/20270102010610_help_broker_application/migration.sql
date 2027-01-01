-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-broker-application', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w026', 7, 'jan04-referral-fees', 'finish',
    'Record each referral against the right partner. On an accessible file, agency directors and negotiators can ask a connected assistant to record a fixed selling fee or percentage. Review the amount and VAT in TSP. Removing a fee also needs approval. This leaves invoices and referrals alone. Only agency directors can check or change a referral fee in chat. Choose the current solicitor, the buyer’s broker or the seller’s onward broker. Check the firm, amount, VAT and receipt in TSP and approve each change separately. Marking a fee received records it without moving money. When replacing a buyer, review the effects first. Earned and received broker fees stay with the previous buyer. Agency directors can check the amount and VAT in the preview and previous buyer history. Seller referrals stay on the file.',
    'Check the partner first. On your files, agency directors and negotiators can ask a connected assistant to record a fixed selling fee or percentage. Review the amount and VAT in TSP. Removing a fee also needs approval. This leaves invoices and referrals alone. Only agency directors can check or change a referral fee in chat. Choose the current solicitor, the buyer’s broker or the seller’s onward broker. Check the firm, amount, VAT and receipt in TSP and approve each change separately. The buyer’s broker fee is earned on mortgage application. Skipping that step earns nothing. Only mark a fee received if it has been paid. No money moves. When replacing a buyer, review the effects first. Earned and received broker fees stay with the previous buyer. Agency directors can check the amount and VAT in the preview and previous buyer history. Seller referrals stay on the file.',
    'W026 finish. A skipped mortgage application cannot earn a new broker referral. A recorded receipt stays distinct. No changes to past entries.',
    ('ea1bb003' || 'f6eb7604' || '90e08a25' || '784a09ef' || 'c642ffd2' || 'fa7eb4a8' || '0009dc78' || '4ad9eb86'),
    ('343617c2' || '33a7769b' || 'a291ef09' || '01c33a2f' || '88438849' || 'abf82593' || 'e67b3644' || '58b30f50'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
