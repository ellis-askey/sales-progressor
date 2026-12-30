-- Existing sales connections intentionally have no optional permissions.
ALTER TABLE "McpOAuthGrant" ADD COLUMN IF NOT EXISTS "accountBinding" TEXT;
