-- Remediate production schema drift.
--
-- The MCP (Connected Intelligence) work added these columns to the Prisma schema
-- and db-push'd them to staging, but NO migration file was created — so prod's
-- `migrate deploy` never added them. The deployed Prisma client (built from the
-- schema) expects them, so any full-row read/write of User / Agency / SystemSetting
-- fails with "The column ... does not exist in the current database". That broke
-- the agent demo launcher (it creates/updates a demo user during provisioning) and
-- the agent notification bell.
--
-- Additive and idempotent (IF NOT EXISTS): matches the schema's own defaults, and
-- is a safe no-op on environments that already have the columns (e.g. staging,
-- which got them via db push).
ALTER TABLE "Agency"        ADD COLUMN IF NOT EXISTS "mcpEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User"          ADD COLUMN IF NOT EXISTS "mcpEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "SystemSetting" ADD COLUMN IF NOT EXISTS "mcpEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "SystemSetting" ADD COLUMN IF NOT EXISTS "mcpDeliveryMode" TEXT NOT NULL DEFAULT 'intercept';
