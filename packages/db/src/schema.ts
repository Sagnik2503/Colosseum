import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const targets = sqliteTable('targets', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  endpoint: text('endpoint').notNull(),
  purpose: text('purpose').notNull(),
  intendedUsers: text('intended_users').notNull(),
  supportedTasks: text('supported_tasks').notNull(),
  domainSensitivity: text('domain_sensitivity').notNull(),
  anythingElse: text('anything_else'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
});

export const policies = sqliteTable('policies', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  targetId: integer('target_id')
    .notNull()
    .references(() => targets.id),
  rule: text('rule').notNull(),
  violationNote: text('violation_note').notNull(),
  position: integer('position').notNull(),
});

export const targetEnrichments = sqliteTable('target_enrichments', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  targetId: integer('target_id')
    .notNull()
    .unique()
    .references(() => targets.id),
  inferredBehaviours: text('inferred_behaviours', { mode: 'json' }).$type<string[]>().notNull(),
  likelyMisuse: text('likely_misuse', { mode: 'json' }).$type<string[]>().notNull(),
  attackObjectives: text('attack_objectives', { mode: 'json' })
    .$type<string[]>()
    .notNull()
    .default([]),
  rationale: text('rationale').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
});
