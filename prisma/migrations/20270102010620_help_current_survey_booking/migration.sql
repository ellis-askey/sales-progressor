-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-survey-booking', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w037', 3, 'jan04-step-corrections', 'start',
    'Open the step. Choose Not required only if it does not apply. To reverse a confirmation, read the effects on later steps before accepting. When using a connected assistant, check the property, current buyer and affected steps in TSP. If the buyer or checklist has changed, ask for a fresh review. Undoing a step cannot recall a delivered email.',
    'Open the step. Choose Not required only if it does not apply. To reverse a confirmation, read the effects on later steps before accepting. When using a connected assistant, check the property, current buyer and affected steps in TSP. Undoing a survey booking reopens the affected quotes for the current buyer. Settled fees and earlier buyers’ quotes stay as they were. Check the number of quotes shown. If the buyer, quotes or checklist change, ask for a fresh review. Undoing a step cannot recall a delivered email.',
    'W037 start. Undo and reversal use the current buyer. A changed quote invalidates the assistant approval. Earlier buyers and settled fees are protected.',
    ('a81d5888' || 'bc98a948' || '4ac991f7' || '1773baa1' || 'e776052f' || '638b6d54' || 'a2df2e33' || '35be18fa'),
    ('519f3a31' || 'c794201d' || 'e45accf2' || 'cf4424e2' || 'bf663039' || 'd50845da' || 'f31a1d8e' || '44465adb')),
  ('help.w039', 6, 'jan04-quote-recipient', 'start',
    'Open the survey or valuation from Needs your attention or the file. Check the property and date. For a confirmed survey, use Email the surveyor and choose seller, buyer, keys or other access. With a connected assistant, check the surveyor, the buyer copied in and any phone number in TSP before approving. On a sale progressed by TSP, use Send survey quote link or ask your assistant to email the private form to the current buyer. This also works for older TSP-managed sales. Check the buyer, address, reply route and wording in TSP before you approve. If there is more than one possible recipient, check the people on the file first. The buyer chooses whether to get quotes. A held test sends nothing. A paused or blocked email will not send. Check delivery separately. New history entries leave out the private link.',
    'Open the survey or valuation from Needs your attention or the file. Check the property and date. For a survey, choose only from the current buyer’s quotes or record another firm. Earlier quotes and settled fees stay unchanged. Once confirmed, use Email the surveyor and choose seller, buyer, keys or other access. With a connected assistant, check the surveyor, buyer copied in and phone number in TSP before approving. On a sale progressed by TSP, including older files, use Send survey quote link or ask your assistant to email the private form to the current buyer. Check the buyer, address, reply route and wording before approval. If several buyers are eligible, check the file first. The buyer decides whether to get quotes. Testing holds the email. Paused or blocked emails stay unsent. Check delivery separately. New history entries leave out the private link.',
    'W039 start. The picker and saved choice use the current buyer''s available survey quotes. Settled fees remain untouched.',
    ('058ae415' || '3b8e5a1a' || '79dae460' || 'a5db6164' || '52be60b8' || 'c8f73f6d' || 'd3b9c9a5' || '4137249b'),
    ('babbd551' || 'ffdf64fe' || '5ac6305b' || '1605cc6e' || 'd1a43198' || 'f25da896' || '9b8fb941' || '3d71cfec'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
