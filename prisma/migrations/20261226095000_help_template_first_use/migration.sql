-- Follow-up proposal from signed-in checks. Never supersede a human edit.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT guide,2,'draft',copy || jsonb_build_object(
  'manage','Choose Create your first template if the list is empty, or Create template if you already have templates. Enter a template name and write your message. Choose Whole company, then Save template. Choose Only me instead to keep it private.',
  'personal','Choose Create your first template if the list is empty, or Create template if you already have templates. Enter a template name and write your message, then choose Save template. You can also duplicate a template to make a personal copy. Ask the person who manages your account to share a template with the whole team.'
), 'The signed-in empty list says “Create your first template”. The populated list says “Create template”. Both starting points are now covered, and team members get the steps for a personal template.',source,fingerprint
FROM "HelpRevision" AS original
WHERE guide='templates.share' AND version=1 AND decision='draft'
AND NOT EXISTS (SELECT 1 FROM "HelpRevision" WHERE guide=original.guide AND version>1)
ON CONFLICT ("guide","version") DO NOTHING;