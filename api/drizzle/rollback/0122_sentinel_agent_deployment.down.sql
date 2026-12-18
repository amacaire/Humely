-- Rollback of 0122_sentinel_agent_deployment.sql (agent 1.2.0: deployment keys, machine identity of agents).
-- Run by hand, ONLY after the API has been rolled back to a build that does not use these columns:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -1 -f drizzle/rollback/0122_sentinel_agent_deployment.down.sql
-- then remove the 0122 row from drizzle.__drizzle_migrations (hash of 0122_sentinel_agent_deployment.sql) so that a later migrate re-applies it.
-- Data lost: deployment keys (agents enrolled with them keep working: they hold their own key) and the host name / machine hash of agents.
DROP INDEX IF EXISTS "sentinel_agents_machine_idx";
ALTER TABLE "sentinel_agents" DROP CONSTRAINT IF EXISTS "sentinel_agents_enrollment_key_id_sentinel_enrollment_keys_id_fk";
ALTER TABLE "sentinel_agents" DROP COLUMN IF EXISTS "revocation_reason";
ALTER TABLE "sentinel_agents" DROP COLUMN IF EXISTS "key_rotated_at";
ALTER TABLE "sentinel_agents" DROP COLUMN IF EXISTS "enrollment_key_id";
ALTER TABLE "sentinel_agents" DROP COLUMN IF EXISTS "machine_id_hash";
ALTER TABLE "sentinel_agents" DROP COLUMN IF EXISTS "hostname";
DROP TABLE IF EXISTS "sentinel_enrollment_keys";
