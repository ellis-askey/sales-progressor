-- Doc 31 v2 — evidence chronology: additive evidence facts + the append-only decision log.
-- Additive only: nullable columns + a new table. No backfill. The decision log is born empty, so
-- every existing position is "unclassified legacy" (governed by the current canonical state as-is) and
-- no live position changes. Grant + RLS are applied out-of-band (lib/mcp/db/canonical-rls.ts).

ALTER TABLE "CorrespondenceAction"
  ADD COLUMN "sourceEventAt" timestamptz,
  ADD COLUMN "supersedesKey" text;

CREATE TABLE "EvidencePositionDecision" (
  "id" text NOT NULL,
  "positionKey" text NOT NULL,
  "seq" integer NOT NULL,
  "agencyId" text,
  "sideKey" text,
  "targetKind" text NOT NULL,
  "targetId" text NOT NULL,
  "positionFamily" text NOT NULL,
  "decidedState" text NOT NULL,
  "basisKind" text NOT NULL,
  "basisCorrespondenceKey" text,
  "actorUserId" text NOT NULL,
  "reason" text,
  "approvalRef" text,
  "prevDecisionId" text,
  "auditCorrelationId" text,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "EvidencePositionDecision_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "evidence_decision_posseq_uq" UNIQUE ("positionKey","seq"),
  CONSTRAINT "evidence_decision_basiskind_ck" CHECK ("basisKind" IN ('evidence','manual','reapplication','conflict_unresolved')),
  CONSTRAINT "evidence_decision_evidence_has_basis_ck" CHECK (("basisKind" NOT IN ('evidence','reapplication')) OR "basisCorrespondenceKey" IS NOT NULL),
  CONSTRAINT "evidence_decision_noselfsupersede_ck" CHECK ("prevDecisionId" IS NULL OR "prevDecisionId" <> "id")
);
CREATE INDEX "evidence_decision_current_idx" ON "EvidencePositionDecision" ("positionKey","seq" DESC);
CREATE INDEX "evidence_decision_target_idx"  ON "EvidencePositionDecision" ("targetKind","targetId");
CREATE INDEX "evidence_decision_basis_idx"   ON "EvidencePositionDecision" ("basisCorrespondenceKey");
