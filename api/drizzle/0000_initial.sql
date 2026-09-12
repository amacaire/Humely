CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(255) NOT NULL,
  slug varchar(120) NOT NULL UNIQUE,
  created_at timestamp NOT NULL DEFAULT now(),
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id),
  email varchar(255) NOT NULL UNIQUE,
  name varchar(255) NOT NULL,
  password_hash text NOT NULL,
  role varchar(50) NOT NULL DEFAULT 'admin',
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS employees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id),
  email varchar(255) NOT NULL,
  first_name varchar(120) NOT NULL,
  last_name varchar(120) NOT NULL,
  status varchar(50) NOT NULL DEFAULT 'ACTIVE',
  group_ids text NOT NULL DEFAULT '[]',
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id),
  tracking_token uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  name varchar(255) NOT NULL,
  objective text NOT NULL,
  audience varchar(255) NOT NULL,
  status varchar(50) NOT NULL DEFAULT 'DRAFT',
  template text NOT NULL DEFAULT 'general',
  created_at timestamp NOT NULL DEFAULT now(),
  scheduled_for timestamp
);

CREATE TABLE IF NOT EXISTS campaign_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES campaigns(id),
  organization_id uuid NOT NULL REFERENCES organizations(id),
  employee_id uuid REFERENCES employees(id),
  event_type varchar(30) NOT NULL,
  metadata text NOT NULL DEFAULT '{}',
  occurred_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS training_modules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id),
  title varchar(255) NOT NULL,
  category varchar(100) NOT NULL,
  lessons integer NOT NULL DEFAULT 1,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id),
  actor_email varchar(255) NOT NULL,
  action varchar(255) NOT NULL,
  meta text NOT NULL DEFAULT '{}',
  created_at timestamp NOT NULL DEFAULT now()
);

INSERT INTO organizations (id, name, slug)
VALUES ('00000000-0000-0000-0000-000000000001', 'PhishAware Demo', 'phishaware-demo')
ON CONFLICT (id) DO NOTHING;

INSERT INTO users (id, organization_id, email, name, password_hash, role)
VALUES (
  '00000000-0000-0000-0000-000000000002',
  '00000000-0000-0000-0000-000000000001',
  'clara@phishaware.fr',
  'Clara Dupont',
  '$2b$10$YyTzJl867WlXqVvDW0c67u.nZE.vaqPFiYZfBqrrSXg4mQ2qGfRrG',
  'admin'
)
ON CONFLICT (id) DO NOTHING;

CREATE UNIQUE INDEX IF NOT EXISTS employees_org_email_idx ON employees (organization_id, email);
CREATE INDEX IF NOT EXISTS campaigns_org_created_idx ON campaigns (organization_id, created_at);
CREATE INDEX IF NOT EXISTS campaign_events_campaign_idx ON campaign_events (campaign_id, event_type);
