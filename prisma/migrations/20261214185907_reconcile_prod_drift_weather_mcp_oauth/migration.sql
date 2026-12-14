-- Prod drift reconcile (additive, idempotent). Objects in schema.prisma / deployed client
-- that reached staging via db push but never prod via migrate deploy. No drops.

-- (1) CRITICAL: unblocks registration + every full-row Agency read (Hub weather feature).
ALTER TABLE "Agency" ADD COLUMN IF NOT EXISTS "weatherPostcode" TEXT;

-- (2) McpApproval.grant_id + its index (MCP approvals; gated feature).
ALTER TABLE "McpApproval" ADD COLUMN IF NOT EXISTS "grant_id" TEXT;
CREATE INDEX IF NOT EXISTS "mcp_approval_grant_idx" ON "McpApproval"("grant_id", "status");

-- (3) MCP OAuth client/grant tables (gated feature).
CREATE TABLE IF NOT EXISTS "McpOAuthClient" (
    "id" TEXT NOT NULL,
    "realm" TEXT NOT NULL DEFAULT 'tsp',
    "redirectUris" TEXT[],
    "tokenEndpointAuthMethod" TEXT NOT NULL DEFAULT 'none',
    "grantTypes" TEXT[],
    "responseTypes" TEXT[],
    "clientName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3),

    CONSTRAINT "McpOAuthClient_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "McpOAuthGrant" (
    "id" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "realm" TEXT NOT NULL DEFAULT 'tsp',
    "clientId" TEXT NOT NULL,
    "codeHash" TEXT,
    "codeChallenge" TEXT NOT NULL,
    "redirectUri" TEXT NOT NULL,
    "scopes" TEXT[],
    "resource" TEXT,
    "state" TEXT,
    "userId" TEXT,
    "sessionVersion" INTEGER,
    "refreshHash" TEXT,
    "refreshGen" INTEGER NOT NULL DEFAULT 0,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),

    CONSTRAINT "McpOAuthGrant_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "McpOAuthClient_createdAt_idx" ON "McpOAuthClient"("createdAt");
CREATE INDEX IF NOT EXISTS "McpOAuthClient_lastUsedAt_idx" ON "McpOAuthClient"("lastUsedAt");
CREATE UNIQUE INDEX IF NOT EXISTS "McpOAuthGrant_codeHash_key" ON "McpOAuthGrant"("codeHash");
CREATE UNIQUE INDEX IF NOT EXISTS "McpOAuthGrant_refreshHash_key" ON "McpOAuthGrant"("refreshHash");
CREATE INDEX IF NOT EXISTS "McpOAuthGrant_clientId_idx" ON "McpOAuthGrant"("clientId");
CREATE INDEX IF NOT EXISTS "McpOAuthGrant_userId_idx" ON "McpOAuthGrant"("userId");
CREATE INDEX IF NOT EXISTS "McpOAuthGrant_status_expiresAt_idx" ON "McpOAuthGrant"("status", "expiresAt");
CREATE INDEX IF NOT EXISTS "McpOAuthGrant_expiresAt_idx" ON "McpOAuthGrant"("expiresAt");
CREATE INDEX IF NOT EXISTS "McpOAuthGrant_revokedAt_idx" ON "McpOAuthGrant"("revokedAt");

-- FK McpOAuthGrant.clientId -> McpOAuthClient.id (guarded: skip if present).
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'McpOAuthGrant_clientId_fkey') THEN
    ALTER TABLE "McpOAuthGrant" ADD CONSTRAINT "McpOAuthGrant_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "McpOAuthClient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
