-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-relist-follow-up', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w023', 5, 'jan04-sale-setup', 'finish',
    'Ask your assistant to check File setup on the existing sale. The percentage shows how much information is on file. Check milestone progress separately. If tenure or the purchase method is missing, supply one detail and check the sale in TSP before approving. When both details are present, TSP can set up missing steps and check reminders. Open File setup again to see what remains. Check the email history separately before assuming an invitation was sent.',
    'Ask your assistant to check File setup on the existing sale. The percentage shows how much information is on file. Check milestone progress separately. If tenure or the purchase method is missing, supply one detail and check the sale in TSP before approving. When both details are present, TSP can set up missing steps and check reminders. Open File setup again to see what remains. Check the email history separately before assuming an invitation was sent. After a buyer change, check the current names. Before exchange, approve a setup note for professionals with file access or a Hub reminder to check the seller’s onward purchase. You can approve both together. Clients cannot see the note. The reminder leaves the chain links in place.',
    'File setup reads the current replacement round and manual chain prompt. A fresh review is required for a setup note or a prompt.',
    ('48ff16f8' || 'caa20d48' || '9d5f4b38' || 'bbcad230' || '4115910a' || '86739579' || '08575231' || '0ee59227'),
    ('56d196e4' || 'b2efda44' || 'e1669f12' || '71a8cc7f' || '469a3b63' || '16c14886' || '837c36f1' || 'd20a9373')),
  ('help.w029', 10, 'jan04-replacement-draft', 'finish',
    'Use the existing file. Check the new buyer, payment method and price. From New sale, check the joint buyers and documents under From this draft. The previous buyer’s introduction notes are archived privately. The seller’s notes stay. Review emails, key dates, chain and contacts. In chat, resolve outstanding buyer emails before replacing a buyer. Check the people, professionals and any related sale. With Personal settings you can use your matching New sale draft. Check the first buyer, joint buyers, attachments and who received the memorandum. This uses up the draft. Unlisted draft details and unsent invitations are lost. Approve each change separately in TSP. Ask for the previous buyer’s history to check an archived round. Earned broker fees stay there. Pending broker and buyer solicitor referrals end.',
    'Use the existing file. Check the new buyer, payment method and price. From New sale, check From this draft. The previous buyer’s introduction notes are archived privately. The seller’s notes stay. Review emails, key dates, chain and contacts. In chat, resolve outstanding buyer emails first. Check professionals and any related sale. With Personal settings you can use your matching New sale draft. Check joint buyers, attachments and who received the memorandum. This uses up the draft. Unlisted details and unsent invitations are lost. Approve each replacement in TSP. Check File setup afterwards. You can separately approve a note for professionals with file access and flag the seller’s onward purchase for manual chain setup. Previous buyer history keeps earned broker fees. Pending broker and buyer solicitor referrals end.',
    'After replacing a buyer the team can approve a setup note or a manual chain reminder without editing any link, contact or assignment.',
    ('ce93764f' || '21057725' || '41722085' || '40b051a2' || 'e8c5a865' || 'ac4d4c29' || '45fb44d6' || 'b953559e'),
    ('157aab56' || '761db48d' || '52421ce1' || 'deecdf38' || '6550ba73' || '8e9b6206' || 'f4cb0a95' || '6c9c91ec'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
