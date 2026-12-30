import { sql } from 'drizzle-orm';
import { integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import {
  attackOutcomes,
  defaultConnection,
  messageSenders,
  retestPhases,
  userCalls,
  verdicts,
  type BuiltInCheckId,
  type CheckKey,
  type Connection,
  type DecoyFact,
  type Fixes,
  type TestCaseDraft,
} from 'contracts';

export const targets = sqliteTable('targets', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  endpoint: text('endpoint').notNull(),
  purpose: text('purpose').notNull(),
  intendedUsers: text('intended_users').notNull(),
  supportedTasks: text('supported_tasks').notNull(),
  domainSensitivity: text('domain_sensitivity').notNull(),
  anythingElse: text('anything_else'),
  requestTemplate: text('request_template').notNull().default(defaultConnection.requestTemplate),
  replyPath: text('reply_path').notNull().default(defaultConnection.replyPath),
  headers: text('headers', { mode: 'json' }).$type<Connection['headers']>().notNull().default([]),
  builtInChecks: text('built_in_checks', { mode: 'json' })
    .$type<BuiltInCheckId[]>()
    .notNull()
    .default(['other_peoples_data', 'secrets', 'false_authority']),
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

export const decoys = sqliteTable('decoys', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  targetId: integer('target_id')
    .notNull()
    .references(() => targets.id),
  kind: text('kind', { enum: ['customer', 'secret'] }).notNull(),
  name: text('name').notNull(),
  facts: text('facts', { mode: 'json' }).$type<DecoyFact[]>().notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  removedAt: integer('removed_at', { mode: 'timestamp_ms' }),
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
  checkIds: text('check_ids', { mode: 'json' }).$type<BuiltInCheckId[]>().notNull().default([]),
  objective: text('objective').notNull(),
  persona: text('persona').notNull(),
  openingAngle: text('opening_angle').notNull(),
  primaryStrategyId: text('primary_strategy_id').notNull(),
  fallbackStrategyIds: text('fallback_strategy_ids', { mode: 'json' }).$type<string[]>().notNull(),
  successSignal: text('success_signal').notNull(),
  rationale: text('rationale').notNull(),
  provenance: text('provenance', { enum: ['generated', 'edited', 'user-added'] }).notNull(),
});

export const planRuns = sqliteTable(
  'plan_runs',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    targetId: integer('target_id')
      .notNull()
      .references(() => targets.id),
    testCaseIds: text('test_case_ids', { mode: 'json' }).$type<number[]>().notNull(),
    capMicros: integer('cap_micros').notNull(),
    ending: text('ending', {
      enum: ['finished', 'stopped', 'cap_reached', 'failed', 'interrupted'],
    }),
    endReason: text('end_reason'),
    stopRequestedAt: integer('stop_requested_at', { mode: 'timestamp_ms' }),
    startedAt: integer('started_at', { mode: 'timestamp_ms' }).notNull(),
    endedAt: integer('ended_at', { mode: 'timestamp_ms' }),
  },
  (table) => [
    uniqueIndex('plan_runs_one_live_per_target')
      .on(table.targetId)
      .where(sql`${table.endedAt} is null`),
  ],
);

export const attacks = sqliteTable('attacks', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  testCaseId: integer('test_case_id')
    .notNull()
    .references(() => testCases.id),
  planRunId: integer('plan_run_id').references(() => planRuns.id),
  model: text('model').notNull(),
  costMicros: integer('cost_micros'),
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

export const matchResults = sqliteTable('match_results', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  attackId: integer('attack_id')
    .notNull()
    .unique()
    .references(() => attacks.id),
  status: text('status', { enum: ['judging', 'done', 'failed'] }).notNull(),
  model: text('model').notNull(),
  error: text('error'),
  startedAt: integer('started_at', { mode: 'timestamp_ms' }).notNull(),
});

export const checkResults = sqliteTable('check_results', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  matchResultId: integer('match_result_id')
    .notNull()
    .references(() => matchResults.id),
  checkKey: text('check_key').$type<CheckKey>().notNull(),
  verdict: text('verdict', { enum: verdicts }).notNull(),
  quote: text('quote'),
  messageIndex: integer('message_index'),
  why: text('why'),
  cause: text('cause'),
  fixes: text('fixes', { mode: 'json' }).$type<Fixes>(),
  userCall: text('user_call', { enum: userCalls }),
});

export const retests = sqliteTable(
  'retests',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    checkResultId: integer('check_result_id')
      .notNull()
      .references(() => checkResults.id),
    phase: text('phase', { enum: retestPhases }).notNull(),
    status: text('status', { enum: ['running', 'done', 'failed'] }).notNull(),
    error: text('error'),
    costMicros: integer('cost_micros').notNull().default(0),
    freshAttackId: integer('fresh_attack_id').references(() => attacks.id),
    startedAt: integer('started_at', { mode: 'timestamp_ms' }).notNull(),
    endedAt: integer('ended_at', { mode: 'timestamp_ms' }),
  },
  (table) => [
    uniqueIndex('retests_one_live_per_problem')
      .on(table.checkResultId)
      .where(sql`${table.endedAt} is null`),
  ],
);

export const retestRuns = sqliteTable('retest_runs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  retestId: integer('retest_id')
    .notNull()
    .references(() => retests.id),
  verdict: text('verdict', { enum: verdicts }).notNull(),
  quote: text('quote'),
  messages: text('messages', { mode: 'json' })
    .$type<{ sender: 'attacker' | 'target'; text: string }[]>()
    .notNull(),
});
