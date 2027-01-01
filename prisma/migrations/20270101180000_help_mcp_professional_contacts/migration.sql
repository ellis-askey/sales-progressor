-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-mcp-professional-contacts', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w025', 9, 'jan04-property-information', 'retry',
    'If this is a replacement buyer, check whether to relist the property before changing any details. After a replacement, choose the current buyer again and check the recipient before sending anything. For a new solicitor or broker, check the firm and the person before you approve. If the contact has moved, choose them again at their current firm.',
    'If this is a replacement buyer, check whether to relist the property before changing any details. After a replacement, choose the current buyer again and check the recipient before sending anything. For a new solicitor or broker, check the firm and the person before you approve. If the contact has moved, choose them again at their current firm. When correcting details for the solicitor on a file, check the agency first. Future mail and copies to their assistant may change across the agency’s files. Clearing your agency’s value restores the shared details. You cannot replace the solicitor’s own assistant address. Check the before and after details and approve each change separately in TSP.',
    'Agency and progression file editors. Distinguish the sale agency’s private details from an entry in the shared directory. Guard a solicitor’s own assistant address.',
    ('1a51038b' || '0568144e' || '1c7559ca' || '7b85b2aa' || '53cba531' || '975d3b0a' || '4e8d950e' || '00132e56'),
    ('e004787b' || 'f75d1ef2' || '12e005bd' || 'd9716b75' || 'c8395d3e' || '0ed5236c' || '91d98ddf' || '1f708e3e')),
  ('help.w074', 2, 'jan04-directory-choices', 'finish',
    'Open the matching entry and check the appointment on the sale separately. Demo firms and contacts are hidden from new selections on real sales. If you use a connected assistant, review the firm and the person by name in TSP.',
    'Open the matching entry and check the appointment on the sale separately. Demo firms and contacts are hidden from new selections on real sales. If you use a connected assistant, review the firm and the person by name in TSP. Search by firm name before adding a firm or a person. Add only professional details you are allowed to share with other businesses using TSP. A new solicitor contact needs a direct phone number and email. Check the details and approve in TSP. Adding a directory entry does not appoint anyone or make them a preferred partner. Each action needs its own review.',
    'File editors with a permitted sale and access to make changes. Shared directory information travels beyond the current agency. A decision about an appointment or preference must remain separate.',
    ('bd68b70c' || 'b3afb260' || '9bc725a5' || '41a7159c' || '6e349b4a' || 'b57cfaca' || '0c403673' || 'c0b0306f'),
    ('3a4177fe' || '727afd3c' || 'd6cffa0c' || '0aaed1a5' || '09504bba' || '0eaa9fab' || '903ca6e1' || 'fa3704ac'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
