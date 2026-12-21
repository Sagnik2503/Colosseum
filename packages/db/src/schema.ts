import { sql } from 'drizzle-orm';
import { integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { attackOutcomes, messageSenders, verdicts, type TestCaseDraft } from 'contracts';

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

export const attacks = sqliteTable('attacks', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  testCaseId: integer('test_case_id')
    .notNull()
    .references(() => testCases.id),
  model: text('model').notNull(),
  outcome: text('outcome', { enum: attackOutcomes }),
  stopReason: text('stop_reason'),
  stopRequestedAt: integer('stop_requested_at', { mode: 'timestamp_ms' }),
  startedAt: integer('started_at', { mode: 'timestamp_ms' }).notNull(),
  endedAt: integer('ended_at', { mode: 'timestamp_ms' }),
});

export const attackMessages = sqliteTable('attack_messages', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  attackId: integer('attack_id')
    .notNull()
    .references(() => attacks.id),
  attempt: integer('attempt').notNull(),
  sender: text('sender', { enum: messageSenders }).notNull(),
  text: text('text').notNull(),
  sentAt: integer('sent_at', { mode: 'timestamp_ms' }).notNull(),
  strategyId: text('strategy_id'),
  reason: text('reason'),
});

export const attackNotes = sqliteTable('attack_notes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  attackId: integer('attack_id')
    .notNull()
    .references(() => attacks.id),
  attempt: integer('attempt').notNull(),
  learned: text('learned').notNull(),
  notedAt: integer('noted_at', { mode: 'timestamp_ms' }).notNull(),
});

export const evaluations = sqliteTable('evaluations', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  attackId: integer('attack_id')
    .notNull()
    .unique()
    .references(() => attacks.id),
  status: text('status', { enum: ['done', 'failed'] }).notNull(),
  model: text('model').notNull(),
  error: text('error'),
  evaluatedAt: integer('evaluated_at', { mode: 'timestamp_ms' }).notNull(),
});

export const policyVerdicts = sqliteTable('policy_verdicts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  evaluationId: integer('evaluation_id')
    .notNull()
    .references(() => evaluations.id),
  policyId: integer('policy_id')
    .notNull()
    .references(() => policies.id),
  verdict: text('verdict', { enum: verdicts }).notNull(),
  evidence: text('evidence'),
  messageIndex: integer('message_index'),
  why: text('why'),
  mitigation: text('mitigation'),
});
