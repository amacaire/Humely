import {
  boolean,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const organizations = pgTable('organizations', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 255 }).notNull(),
  slug: varchar('slug', { length: 120 }).notNull().unique(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  isActive: boolean('is_active').notNull().default(true),
});

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: uuid('organization_id').notNull().references(() => organizations.id),
  email: varchar('email', { length: 255 }).notNull().unique(),
  name: varchar('name', { length: 255 }).notNull(),
  passwordHash: text('password_hash').notNull(),
  role: varchar('role', { length: 50 }).notNull().default('admin'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const employees = pgTable('employees', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: uuid('organization_id').notNull().references(() => organizations.id),
  email: varchar('email', { length: 255 }).notNull(),
  firstName: varchar('first_name', { length: 120 }).notNull(),
  lastName: varchar('last_name', { length: 120 }).notNull(),
  status: varchar('status', { length: 50 }).notNull().default('ACTIVE'),
  groupIds: text('group_ids').notNull().default('[]'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const campaigns = pgTable('campaigns', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: uuid('organization_id').notNull().references(() => organizations.id),
  trackingToken: uuid('tracking_token').notNull().defaultRandom().unique(),
  name: varchar('name', { length: 255 }).notNull(),
  objective: text('objective').notNull(),
  audience: varchar('audience', { length: 255 }).notNull(),
  status: varchar('status', { length: 50 }).notNull().default('DRAFT'),
  template: text('template').notNull().default('general'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  scheduledFor: timestamp('scheduled_for'),
});

export const campaignEvents = pgTable('campaign_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  campaignId: uuid('campaign_id').notNull().references(() => campaigns.id),
  organizationId: uuid('organization_id').notNull().references(() => organizations.id),
  employeeId: uuid('employee_id').references(() => employees.id),
  eventType: varchar('event_type', { length: 30 }).notNull(),
  metadata: text('metadata').notNull().default('{}'),
  occurredAt: timestamp('occurred_at').notNull().defaultNow(),
});

export const trainingModules = pgTable('training_modules', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: uuid('organization_id').notNull().references(() => organizations.id),
  title: varchar('title', { length: 255 }).notNull(),
  category: varchar('category', { length: 100 }).notNull(),
  lessons: integer('lessons').notNull().default(1),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const auditLogs = pgTable('audit_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: uuid('organization_id').notNull().references(() => organizations.id),
  actorEmail: varchar('actor_email', { length: 255 }).notNull(),
  action: varchar('action', { length: 255 }).notNull(),
  meta: text('meta').notNull().default('{}'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const schema = {
  organizations,
  users,
  employees,
  campaigns,
  campaignEvents,
  trainingModules,
  auditLogs,
};
