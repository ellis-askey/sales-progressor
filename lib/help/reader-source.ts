import "server-only";
import { Prisma } from "@prisma/client";
import stagingVersions from "./staging-review.json";

// Only the agreed review set on the staging branch. Never infer access from
// the request host. A later edit or rejection removes the preview immediately.
export function readerSource(allowPreview = true) {
  const published = Prisma.sql`
    SELECT r.guide, r.version, r.copy, r.fingerprint
    FROM "HelpRelease" l JOIN "HelpRevision" r USING (guide, version)
    WHERE r.decision = 'approved'`;
  if (!allowPreview || process.env.VERCEL_ENV !== "preview" || process.env.VERCEL_GIT_COMMIT_REF !== "staging") {
    return published;
  }
  return Prisma.sql`${published}
    UNION ALL
    SELECT r.guide, r.version, r.copy, r.fingerprint
    FROM "HelpRevision" r
    JOIN jsonb_each_text(${JSON.stringify(stagingVersions)}::jsonb) expected
      ON expected.key = r.guide AND expected.value::int = r.version
    WHERE r.decision = 'draft' AND r.actor IS NULL
      AND NOT EXISTS (SELECT FROM "HelpRelease" l WHERE l.guide = r.guide)
      AND NOT EXISTS (SELECT FROM "HelpRevision" later
                      WHERE later.guide = r.guide AND later.version > r.version)`;
}
