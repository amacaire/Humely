-- Data-only migration (no DDL): the broad "*.manage" permission keys were split into
-- "*.create"/"*.edit"/"*.delete" (docs/audits/permissions-audit.md §J action #15 / SEC-9). Any
-- membership that held one of the old keys as an explicit grant or revoke gets the three
-- equivalent new keys instead, preserving exactly the effective permission set it had before —
-- never a silent regression for an existing custom grant/revoke.
UPDATE organization_members om
SET permission_grants = sub.new_keys
FROM (
  SELECT om2.id, jsonb_agg(DISTINCT new_key) AS new_keys
  FROM organization_members om2
  CROSS JOIN LATERAL jsonb_array_elements_text(om2.permission_grants) AS elem(val)
  CROSS JOIN LATERAL unnest(
    CASE elem.val
      WHEN 'employees.manage' THEN ARRAY['employees.create', 'employees.edit', 'employees.delete']
      WHEN 'training.manage' THEN ARRAY['training.create', 'training.edit', 'training.delete']
      WHEN 'knowledge_base.manage' THEN ARRAY['knowledge_base.create', 'knowledge_base.edit', 'knowledge_base.delete']
      WHEN 'groups.manage' THEN ARRAY['groups.create', 'groups.edit', 'groups.delete']
      ELSE ARRAY[elem.val]
    END
  ) AS new_key
  GROUP BY om2.id
) sub
WHERE om.id = sub.id;
--> statement-breakpoint
UPDATE organization_members om
SET permission_revokes = sub.new_keys
FROM (
  SELECT om2.id, jsonb_agg(DISTINCT new_key) AS new_keys
  FROM organization_members om2
  CROSS JOIN LATERAL jsonb_array_elements_text(om2.permission_revokes) AS elem(val)
  CROSS JOIN LATERAL unnest(
    CASE elem.val
      WHEN 'employees.manage' THEN ARRAY['employees.create', 'employees.edit', 'employees.delete']
      WHEN 'training.manage' THEN ARRAY['training.create', 'training.edit', 'training.delete']
      WHEN 'knowledge_base.manage' THEN ARRAY['knowledge_base.create', 'knowledge_base.edit', 'knowledge_base.delete']
      WHEN 'groups.manage' THEN ARRAY['groups.create', 'groups.edit', 'groups.delete']
      ELSE ARRAY[elem.val]
    END
  ) AS new_key
  GROUP BY om2.id
) sub
WHERE om.id = sub.id;
