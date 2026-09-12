import {
  boolean,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const roleEnum = pgEnum('role', ['OWNER', 'ADMIN', 'ANALYST']);

export const employeeStatusEnum = pgEnum('employee_status', ['ACTIVE', 'INACTIVE']);

export const campaignStatusEnum = pgEnum('campaign_status', [
  'DRAFT',
  'SCHEDULED',
  'QUEUED',
  'RUNNING',
  'PAUSED',
  'COMPLETED',
  'CANCELLED',
  'FAILED',
]);

export const recipientStatusEnum = pgEnum('recipient_status', [
  'PENDING',
  'SENT',
  'DELIVERED',
  'OPENED',
  'CLICKED',
  'REPORTED',
  'FAILED',
]);

export const eventTypeEnum = pgEnum('event_type', [
  'SENT',
  'DELIVERED',
  'OPENED',
  'CLICKED',
  'REPORTED',
  'FORM_SUBMITTED',
  'TRAINING_STARTED',
  'TRAINING_COMPLETED',
  'QUIZ_STARTED',
  'QUIZ_COMPLETED',
]);

export const scenarioSourceEnum = pgEnum('scenario_source', ['SYSTEM', 'CUSTOM', 'AI_GENERATED']);

export const trainingAssignmentStatusEnum = pgEnum('training_assignment_status', [
  'ASSIGNED',
  'IN_PROGRESS',
  'COMPLETED',
]);

export const importJobStatusEnum = pgEnum('import_job_status', [
  'PENDING',
  'PROCESSING',
  'COMPLETED',
  'PARTIAL_FAILURE',
  'FAILED',
]);

export const emailDomainStatusEnum = pgEnum('email_domain_status', [
  'NOT_CONFIGURED',
  'PENDING',
  'VERIFIED',
  'FAILED',
]);

export const templateContentTypeEnum = pgEnum('template_content_type', ['PLAINTEXT', 'HTML']);

export const smtpEncryptionEnum = pgEnum('smtp_encryption', ['NONE', 'STARTTLS', 'TLS']);

export const smtpTestStatusEnum = pgEnum('smtp_test_status', ['UNTESTED', 'SUCCESS', 'FAILED']);

export const organizations = pgTable('organizations', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 255 }).notNull(),
  slug: varchar('slug', { length: 120 }).notNull().unique(),
  industry: varchar('industry', { length: 120 }),
  companySize: varchar('company_size', { length: 50 }),
  country: varchar('country', { length: 2 }).notNull().default('FR'),
  timezone: varchar('timezone', { length: 60 }).notNull().default('Europe/Paris'),
  onboardingCompletedAt: timestamp('onboarding_completed_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  isActive: boolean('is_active').notNull().default(true),
});

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: uuid('organization_id').notNull().references(() => organizations.id),
  email: varchar('email', { length: 255 }).notNull().unique(),
  name: varchar('name', { length: 255 }).notNull(),
  passwordHash: text('password_hash').notNull(),
  role: roleEnum('role').notNull().default('ANALYST'),
  isPlatformAdmin: boolean('is_platform_admin').notNull().default(false),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const groups = pgTable(
  'groups',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id').notNull().references(() => organizations.id),
    name: varchar('name', { length: 120 }).notNull(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (table) => [uniqueIndex('groups_org_name_idx').on(table.organizationId, table.name)],
);

export const employees = pgTable(
  'employees',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id').notNull().references(() => organizations.id),
    email: varchar('email', { length: 255 }).notNull(),
    firstName: varchar('first_name', { length: 120 }).notNull(),
    lastName: varchar('last_name', { length: 120 }).notNull(),
    status: employeeStatusEnum('status').notNull().default('ACTIVE'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [uniqueIndex('employees_org_email_idx').on(table.organizationId, table.email)],
);

export const employeeGroups = pgTable(
  'employee_groups',
  {
    employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
    groupId: uuid('group_id').notNull().references(() => groups.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.employeeId, table.groupId] })],
);

export const emailDomains = pgTable('email_domains', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: uuid('organization_id').notNull().references(() => organizations.id),
  domain: varchar('domain', { length: 255 }).notNull(),
  status: emailDomainStatusEnum('status').notNull().default('PENDING'),
  verificationTokenHash: text('verification_token_hash').notNull(),
  verifiedAt: timestamp('verified_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const scenarios = pgTable('scenarios', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: uuid('organization_id').references(() => organizations.id),
  source: scenarioSourceEnum('source').notNull().default('SYSTEM'),
  name: varchar('name', { length: 255 }).notNull(),
  category: varchar('category', { length: 60 }).notNull(),
  difficulty: varchar('difficulty', { length: 20 }).notNull().default('MEDIUM'),
  subject: varchar('subject', { length: 255 }).notNull(),
  senderName: varchar('sender_name', { length: 255 }).notNull(),
  senderEmail: varchar('sender_email', { length: 255 }).notNull(),
  bodyHtml: text('body_html').notNull(),
  redFlags: jsonb('red_flags').notNull().default([]),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const pageTemplates = pgTable('page_templates', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: uuid('organization_id').references(() => organizations.id),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description').notNull().default(''),
  category: varchar('category', { length: 60 }).notNull().default('Général'),
  contentType: templateContentTypeEnum('content_type').notNull().default('HTML'),
  body: text('body').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdBy: uuid('created_by').references(() => users.id),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const emailTemplates = pgTable('email_templates', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: uuid('organization_id').references(() => organizations.id),
  name: varchar('name', { length: 255 }).notNull(),
  subject: varchar('subject', { length: 255 }).notNull(),
  category: varchar('category', { length: 60 }).notNull().default('Général'),
  contentType: templateContentTypeEnum('content_type').notNull().default('HTML'),
  body: text('body').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdBy: uuid('created_by').references(() => users.id),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const smtpConfigs = pgTable('smtp_configs', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: uuid('organization_id').notNull().unique().references(() => organizations.id),
  host: varchar('host', { length: 255 }).notNull(),
  port: integer('port').notNull().default(587),
  encryption: smtpEncryptionEnum('encryption').notNull().default('STARTTLS'),
  username: varchar('username', { length: 255 }).notNull(),
  passwordEncrypted: text('password_encrypted').notNull(),
  fromEmail: varchar('from_email', { length: 255 }).notNull(),
  fromName: varchar('from_name', { length: 255 }).notNull(),
  lastTestStatus: smtpTestStatusEnum('last_test_status').notNull().default('UNTESTED'),
  lastTestedAt: timestamp('last_tested_at'),
  lastTestError: text('last_test_error'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const trainingModules = pgTable('training_modules', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: uuid('organization_id').references(() => organizations.id),
  title: varchar('title', { length: 255 }).notNull(),
  category: varchar('category', { length: 100 }).notNull(),
  durationMinutes: integer('duration_minutes').notNull().default(5),
  content: jsonb('content').notNull().default({ steps: [] }),
  quiz: jsonb('quiz').notNull().default({ questions: [] }),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const campaigns = pgTable('campaigns', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: uuid('organization_id').notNull().references(() => organizations.id),
  name: varchar('name', { length: 255 }).notNull(),
  objective: varchar('objective', { length: 60 }).notNull().default('REDUCE_CLICKS'),
  scenarioId: uuid('scenario_id').references(() => scenarios.id),
  trainingId: uuid('training_id').references(() => trainingModules.id),
  emailTemplateId: uuid('email_template_id').references(() => emailTemplates.id),
  landingPageTemplateId: uuid('landing_page_template_id').references(() => pageTemplates.id),
  status: campaignStatusEnum('status').notNull().default('DRAFT'),
  scheduledAt: timestamp('scheduled_at'),
  startedAt: timestamp('started_at'),
  completedAt: timestamp('completed_at'),
  createdBy: uuid('created_by').references(() => users.id),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const campaignRecipients = pgTable(
  'campaign_recipients',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    campaignId: uuid('campaign_id').notNull().references(() => campaigns.id, { onDelete: 'cascade' }),
    employeeId: uuid('employee_id').notNull().references(() => employees.id),
    status: recipientStatusEnum('status').notNull().default('PENDING'),
    trackingTokenHash: text('tracking_token_hash').notNull(),
    sentAt: timestamp('sent_at'),
    deliveredAt: timestamp('delivered_at'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('campaign_recipients_campaign_employee_idx').on(table.campaignId, table.employeeId),
    uniqueIndex('campaign_recipients_token_idx').on(table.trackingTokenHash),
  ],
);

export const campaignEvents = pgTable('campaign_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: uuid('organization_id').notNull().references(() => organizations.id),
  campaignId: uuid('campaign_id').notNull().references(() => campaigns.id, { onDelete: 'cascade' }),
  campaignRecipientId: uuid('campaign_recipient_id').references(() => campaignRecipients.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').references(() => employees.id),
  eventType: eventTypeEnum('event_type').notNull(),
  metadata: jsonb('metadata').notNull().default({}),
  occurredAt: timestamp('occurred_at').notNull().defaultNow(),
});

export const trainingAssignments = pgTable('training_assignments', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: uuid('organization_id').notNull().references(() => organizations.id),
  trainingId: uuid('training_id').notNull().references(() => trainingModules.id),
  employeeId: uuid('employee_id').notNull().references(() => employees.id),
  campaignId: uuid('campaign_id').references(() => campaigns.id, { onDelete: 'set null' }),
  status: trainingAssignmentStatusEnum('status').notNull().default('ASSIGNED'),
  startedAt: timestamp('started_at'),
  completedAt: timestamp('completed_at'),
  score: integer('score'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const importJobs = pgTable('import_jobs', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: uuid('organization_id').notNull().references(() => organizations.id),
  type: varchar('type', { length: 40 }).notNull().default('EMPLOYEES_CSV'),
  status: importJobStatusEnum('status').notNull().default('PENDING'),
  totalCount: integer('total_count').notNull().default(0),
  successCount: integer('success_count').notNull().default(0),
  failureCount: integer('failure_count').notNull().default(0),
  errors: jsonb('errors').notNull().default([]),
  createdBy: uuid('created_by').references(() => users.id),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  completedAt: timestamp('completed_at'),
});

export const auditLogs = pgTable('audit_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: uuid('organization_id').notNull().references(() => organizations.id),
  actorEmail: varchar('actor_email', { length: 255 }).notNull(),
  action: varchar('action', { length: 255 }).notNull(),
  resourceType: varchar('resource_type', { length: 60 }),
  resourceId: varchar('resource_id', { length: 60 }),
  metadata: jsonb('metadata').notNull().default({}),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const schema = {
  organizations,
  users,
  groups,
  employees,
  employeeGroups,
  emailDomains,
  scenarios,
  pageTemplates,
  emailTemplates,
  smtpConfigs,
  trainingModules,
  campaigns,
  campaignRecipients,
  campaignEvents,
  trainingAssignments,
  importJobs,
  auditLogs,
};
