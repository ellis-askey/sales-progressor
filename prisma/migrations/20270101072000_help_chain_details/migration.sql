-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-chain-details', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w045', 3, 'jan04-linked-people', 'start',
    'Open the chain on the file and check the adjacent addresses before adding or moving a link. If both files are managed by your team, check any unmatched buyer and seller. With a connected assistant, review and approve each pair separately in TSP only when you know they are the same person. This can give them portal access on both files.',
    'Open the chain on the file and check the adjacent addresses before adding or moving a link. If both files are managed by your team, check any unmatched buyer and seller. With a connected assistant, review and approve each pair separately in TSP only when you know they are the same person. This can give them portal access on both files. For a client still looking or selling, check the stage, brief and client contact. Review changes in TSP. Before adding a property through an assistant, save any details you need and clear the search contact separately. Add the agent against the new address. Check the full list before replacing private labels.',
    'W045 authorised chain editors. Explain the two search lists, approval of a replacement label list and why clients and agents use separate steps.',
    ('7ca3a5f6' || 'be66b824' || '07623c97' || '39a1acfc' || 'c4740f13' || '7fd4bdf8' || '97365548' || '51de24f4'),
    ('45eb9035' || '3ce726da' || '399275a3' || '853f667a' || '093a3f11' || '1fbd0757' || '71cb729e' || 'a3ec2d76')),
  ('help.w046', 3, 'jan04-chain-setup', 'start',
    'Select the neighbouring property in this sale’s chain. Check the agency, recipient address and information to be shared. If your assistant asks you to choose the link again, open the current chain and check both addresses before requesting another preview.',
    'Select the neighbouring property. A person still looking or selling is a client. Add the property and confirm its agent before using an assistant to invite them. Check the agency, property, recipient and information being shared. If the address or agent changes, ask for another preview. Approve the invitation in TSP.',
    'W046 collaborators. Search details cannot be reused to invite the client as an agent. The latest agent details must match the invitation approval.',
    ('a1138a70' || '065810bc' || 'd013144a' || '630fc471' || '334e2718' || 'b5a95189' || 'cf66029b' || '5f4d9ba9'),
    ('19dc6179' || '3769a5d2' || 'e044f295' || '0c6b87ee' || 'c2fb0eff' || 'ca816e1e' || 'dc21f1cb' || '603ff3d4')),
  ('help.w048', 4, 'jan04-chain-agent-chases', 'finish',
    'Check the side and event date. Confirming or undoing a linked step can change its check-in and readiness. Marking a link chased records contact. To email the agent, ask for an update from the unclaimed sale immediately above or below yours. When your buyer and seller are ready, you can also ask another agent in the chain about exchange. Check the property, agent and any clients you want to copy. Approve a TSP draft and the finished email separately. A repeat within six hours needs a new review. A held email leaves the chase time alone. If delivery is uncertain, check before trying again. Open your own email app from TSP. A ready link does not exchange your sale.',
    'Check the side and event date. Confirming or undoing a linked step can change its check-in and readiness. Marking a link chased records contact. To email the agent, ask for an update from the unclaimed sale immediately above or below yours. When your buyer and seller are ready, you can also ask another agent in the chain about exchange. Check the property, agent and any clients you want to copy. Approve a TSP draft and the finished email separately. A repeat within six hours needs a new review. A held email leaves the chase time alone. If delivery is uncertain, check before trying again. Open your own email app from TSP. A ready link does not exchange your sale. Check the buyer or seller side before removing your team’s solicitor note. The appointed solicitor on the sale stays the same. A suggestion from another file may still appear.',
    'W048 authorised professionals. Distinguish private buyer and seller solicitor notes from the contact appointed to a sale and suggestions from another file.',
    ('ddcbfb7d' || 'c847b5fa' || '00f04fbf' || 'b32b709c' || 'b9f8fd89' || '9af52f33' || '9dda5f35' || '3cba9b74'),
    ('084aafbf' || '2d88551d' || '8823a72f' || 'b1693aa0' || 'fb30e4fb' || '9e46b10a' || '5c8be18c' || '730b065d')),
  ('help.w114', 43, 'jan04-chain-agent-chases', 'finish',
    'Personal settings shares tasks, requests, drafts, preferences, templates, signatures, sending addresses, inbox status, filing suggestions and writing style. Business administration covers team settings, automated email wording, partners, notes, fees, clients, client signatures, requests, introductions, invoices, layout, schedules, credits and totals by role. Support shares team conversations, attachment names and CRM requests. Approve feedback and ratings. Reconnect for changes. Review notes, tasks, chain drafts and sends, Hub actions, sharing, replies, alerts, email suggestions, test emails, new clients, buyer changes and automatic invoice emails in TSP. Refreshing replaces the File Summary. Give separate approval per document, including memoranda and support files. Updates cannot prove delivery. Providers may keep copies. Keep private links, passwords and payment details in TSP.',
    'Personal settings shares tasks, requests, drafts, preferences, templates, signatures, sending addresses, inbox status, filing suggestions and writing style. Business administration covers team settings, automated email wording, partners, notes, fees, clients, client signatures, requests, introductions, invoices, layout, schedules, credits and totals by role. Support shares team conversations, attachment names and CRM requests. Approve feedback and ratings. Reconnect for changes. Review notes, tasks, chain edits and mail, Hub actions, sharing, replies, alerts, email suggestions, tests, new clients, buyer changes and automatic invoice emails in TSP. Refreshing replaces the File Summary. Give separate approval per document, including memoranda and support files. Updates cannot prove delivery. Providers may keep copies. Keep private links, passwords and payment details in TSP.',
    'W114 enabled professionals. Keep a separate TSP review for client search details, labels, private solicitor note removal and invitations.',
    ('ec44b3f2' || 'b3ab932d' || 'fe5a5f8f' || '15ff4cf7' || 'c6a17da2' || '60b7ddb5' || '237afdb4' || '22129ab2'),
    ('5c3737a4' || '3e124d56' || 'cc170828' || '86c96d53' || '5aa56b4b' || 'f43818f7' || 'ab50cd25' || '1bb48a5f'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
