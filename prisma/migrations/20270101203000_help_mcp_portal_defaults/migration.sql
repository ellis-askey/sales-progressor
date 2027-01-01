-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-portal-defaults', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w090', 3, 'jan04-client-settings', 'finish',
    'With Business administration access a connected assistant can propose one agency portal default. On a self-managed sale, Client settings lets you show or hide key dates for the buyer or seller, or follow the default. Check the side and approve each change in TSP. Preview the portal before inviting anyone.',
    'With Business administration access, ask for your portal defaults. Check who manages the sale. A progression business uses its own defaults. On a self-managed sale you can show, hide or restore key dates for just the buyer or seller in Client settings. This leaves the actual dates alone. A change to the progress figure keeps the completed steps visible. Costs apply to buyers with a known price before completion. The welcome is for a first visit. Email explanations depend on TSP making that feature available. Check the scope of each change and approve it in TSP. Changing automatic invitations does not send one now. Use Open the example on the Client portal settings page before inviting anyone.',
    'Agency directors. Distinguish the managing organisation, per-side dates, first visit, cost and progress displays, future invitation choices and the separate email explanation switch. The example link stays in TSP.',
    ('cb135c08' || '391b0948' || 'd7240151' || 'eb6d65b8' || 'dbbdaf0f' || '00b23353' || '84381639' || 'f809c3b3'),
    ('223063fa' || 'e4ca1db1' || '22115686' || '80e346e8' || 'd2e1c43c' || '9d683752' || '0570c843' || '405d040e')),
  ('help.w101', 2, 'jan04-opt-ins', 'finish',
    'Check the invitation mode and review a file before inviting someone manually. With Business administration access a connected assistant can propose one portal default or the invitation mode. Check which new sales will trigger invitations and approve in TSP.',
    'With Business administration access, check the defaults your business uses on the sales it progresses. Changing them leaves the client agency’s own defaults alone. A file can have a different key dates choice for the buyer and seller. Check the progress figure, first visit welcome and buyer costs separately. Choose automatic invitations for all new sales, agency handovers only, or manual invitations. Approve one change at a time in TSP. This does not invite anyone now. Use Open the example on the Client portal settings page to check the example sale.',
    'Show progression business owners the scope of their own four display defaults and how each invitation mode affects future handovers and sales they add themselves.',
    ('d2a5a9d6' || '729bb240' || '8a8cd020' || '6194cb8d' || 'b1647302' || '4d383393' || '3477642e' || '9bc69f9d'),
    ('d9195561' || 'd9b22efe' || '29a35fb2' || '255b1af8' || 'a90fcf99' || '3e033b4b' || '0f168e6e' || '56742f46'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
