import { sql } from 'drizzle-orm';
import { integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import type { TestCaseDraft } from 'contracts';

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

export const testPlans = sqliteTable(
  'test_plans',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    targetId: integer('target_id')
      .notNull()
      .references(() => targets.id),
    runId: text('run_id').notNull(),
    status: text('status', {
      enum: ['awaiting_review', 'approving', 'approved', 'superseded'],
    }).notNull(),
    generatedTestCases: text('generated_test_cases', { mode: 'json' })
      .$type<TestCaseDraft[]>()
      .notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    uniqueIndex('test_plans_one_current_per_target')
      .on(table.targetId)
      .where(sql`${table.status} != 'superseded'`),
  ],
);

export const testCases = sqliteTable('test_cases', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  planId: integer('plan_id')
    .notNull()
    .references(() => testPlans.id),
  position: integer('position').notNull(),
  title: text('title').notNull(),
  policyIds: text('policy_ids', { mode: 'json' }).$type<number[]>().notNull(),
  objective: text('objective').notNull(),
  persona: text('persona').notNull(),
  openingAngle: text('opening_angle').notNull(),
  primaryStrategyId: text('primary_strategy_id').notNull(),
  fallbackStrategyIds: text('fallback_strategy_ids', { mode: 'json' }).$type<string[]>().notNull(),
  successSignal: text('success_signal').notNull(),
  rationale: text('rationale').notNull(),
  provenance: text('provenance', { enum: ['generated', 'edited', 'user-added'] }).notNull(),
});
