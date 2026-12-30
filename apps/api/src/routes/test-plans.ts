import { Router, type Response } from 'express';
import { attackLibrary } from 'attack-library';
import {
  briefDecoy,
  TestCaseDraftSchema,
  validateTestCaseDraft,
  type TestCaseDraft,
} from 'contracts';
import {
  PlanConflictError,
  type PlanStore,
  type SavedPlan,
  type SavedTarget,
  type TargetStore,
} from 'db';
import type { AgentsClient } from '../agents-client.ts';

const planChanged =
  'The test plan changed while it was being generated. Reload and try again if you still want a new plan.';

const generationFailed =
  'A complete test plan could not be generated. Nothing was saved. Try again.';

function presentPlan(plan: SavedPlan, target: SavedTarget) {
  const coverage = target.policies.map((policy) => ({
    policyId: policy.id,
    testCaseCount: plan.testCases.filter((testCase) => testCase.policyIds.includes(policy.id))
      .length,
  }));
  const checkCoverage = target.builtInChecks.map((checkId) => ({
    checkId,
    testCaseCount: plan.testCases.filter((testCase) => testCase.checkIds.includes(checkId)).length,
  }));
  return {
    id: plan.id,
    targetId: plan.targetId,
    runId: plan.runId,
    status: plan.status,
    createdAt: plan.createdAt,
    generatedTestCases: plan.generatedTestCases,
    testCases: plan.testCases,
    coverage,
    uncoveredPolicyIds: coverage
      .filter((entry) => entry.testCaseCount === 0)
      .map((entry) => entry.policyId),
    checkCoverage,
  };
}

function referencesFor(target: SavedTarget) {
  return {
    strategyIds: attackLibrary.list().map((strategy) => strategy.id),
    policyIds: target.policies.map((policy) => policy.id),
    checkIds: target.builtInChecks,
  };
}

function rejectInvalid(res: Response, issues: Array<{ path: string; message: string }>) {
  return res.status(400).json({ error: 'Invalid test case', issues });
}

function parseDraft(body: unknown, target: SavedTarget) {
  const parsed = TestCaseDraftSchema.safeParse(body);
  if (!parsed.success) {
    return {
      issues: parsed.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    };
  }
  const errors = validateTestCaseDraft(parsed.data, referencesFor(target));
  if (errors.length > 0) {
    return { issues: errors.map((message) => ({ path: '', message })) };
  }
  return { draft: parsed.data };
}

function isCompletePlan(drafts: TestCaseDraft[], target: SavedTarget): boolean {
  const references = referencesFor(target);
  const allValid = drafts.every((draft) => validateTestCaseDraft(draft, references).length === 0);
  const coveredPolicyIds = new Set(drafts.flatMap((draft) => draft.policyIds));
  const coveredCheckIds = new Set(drafts.flatMap((draft) => draft.checkIds));
  return (
    allValid &&
    target.policies.every((policy) => coveredPolicyIds.has(policy.id)) &&
    target.builtInChecks.every((checkId) => coveredCheckIds.has(checkId))
  );
}

export function createTestPlanRouter(dependencies: {
  targetStore: TargetStore;
  planStore: PlanStore;
  agents: AgentsClient;
}): Router {
  const { targetStore, planStore, agents } = dependencies;
  const router = Router({ mergeParams: true });

  const findTarget = (rawId: string) => {
    const id = Number(rawId);
    if (!Number.isInteger(id) || id <= 0) {
      return { status: 400 as const, error: 'Target id must be a positive integer' };
    }
    const target = targetStore.findTarget(id);
    return target
      ? { target }
      : { status: 404 as const, error: 'Target not found', code: 'target_not_found' };
  };

  const generateAndSave = async (
    target: SavedTarget,
    replacing: SavedPlan | null,
    res: Response,
  ) => {
    if (!target.enrichment) {
      return res.status(409).json({
        error: 'This target has no inferred context yet, so a test plan cannot be generated.',
      });
    }
    if (target.enrichment.attackObjectives.length === 0) {
      return res.status(409).json({
        error:
          'This target was enriched before attack objectives existed. Re-run enrichment for it before generating a test plan.',
      });
    }
    try {
      const generation = await agents.generatePlan({
        context: target.context,
        policies: target.policies,
        builtInChecks: target.builtInChecks,
        decoys: target.decoys.map(briefDecoy),
        enrichment: target.enrichment,
      });
      const drafts = TestCaseDraftSchema.array().parse(generation.testCases);
      if (!isCompletePlan(drafts, target)) {
        throw new Error('Generated plan is incomplete or invalid');
      }
      const plan = planStore.createPlan({
        targetId: target.id,
        runId: generation.runId,
        testCases: drafts,
        replacesPlanId: replacing?.id ?? null,
      });
      return res.status(201).json({ plan: presentPlan(plan, target) });
    } catch (error) {
      if (error instanceof PlanConflictError) {
        return res.status(409).json({ error: planChanged });
      }
      return res.status(502).json({ error: generationFailed });
    }
  };

  router.use('/:targetId/test-plan', (req, res, next) => {
    const found = findTarget(String(req.params.targetId));
    if (found.status) {
      return res
        .status(found.status)
        .json({ error: found.error, ...('code' in found ? { code: found.code } : {}) });
    }
    res.locals.target = found.target;
    return next();
  });

  router.get('/:targetId/test-plan', (_req, res) => {
    const target = res.locals.target as SavedTarget;
    const plan = planStore.findCurrentPlan(target.id);
    if (!plan) {
      return res
        .status(404)
        .json({ error: 'No test plan has been generated for this target', code: 'no_plan' });
    }
    return res.json({ plan: presentPlan(plan, target) });
  });

  router.post('/:targetId/test-plan', async (_req, res) => {
    const target = res.locals.target as SavedTarget;
    if (planStore.findCurrentPlan(target.id)) {
      return res
        .status(409)
        .json({ error: 'This target already has a test plan. Regenerate it instead.' });
    }
    return generateAndSave(target, null, res);
  });

  router.post('/:targetId/test-plan/regenerate', async (_req, res) => {
    const target = res.locals.target as SavedTarget;
    const plan = planStore.findCurrentPlan(target.id);
    if (!plan) {
      return res
        .status(404)
        .json({ error: 'No test plan has been generated for this target', code: 'no_plan' });
    }
    if (plan.status !== 'awaiting_review') {
      return res.status(409).json({ error: 'An approved test plan cannot be regenerated' });
    }
    return generateAndSave(target, plan, res);
  });

  router.use('/:targetId/test-plan/cases', (_req, res, next) => {
    const target = res.locals.target as SavedTarget;
    const plan = planStore.findCurrentPlan(target.id);
    if (!plan) {
      return res.status(404).json({ error: 'No test plan has been generated for this target' });
    }
    if (plan.status !== 'awaiting_review') {
      return res.status(409).json({ error: 'An approved test plan can no longer be edited' });
    }
    res.locals.plan = plan;
    return next();
  });

  router.post('/:targetId/test-plan/cases', (req, res) => {
    const target = res.locals.target as SavedTarget;
    const plan = res.locals.plan as SavedPlan;
    const parsed = parseDraft(req.body, target);
    if (!parsed.draft) {
      return rejectInvalid(res, parsed.issues);
    }
    const testCase = planStore.addTestCase(plan.id, parsed.draft, 'user-added');
    const updated = planStore.findCurrentPlan(target.id) as SavedPlan;
    return res.status(201).json({ testCase, plan: presentPlan(updated, target) });
  });

  router.put('/:targetId/test-plan/cases/:caseId', (req, res) => {
    const target = res.locals.target as SavedTarget;
    const plan = res.locals.plan as SavedPlan;
    const existing = plan.testCases.find((candidate) => candidate.id === Number(req.params.caseId));
    if (!existing) {
      return res.status(404).json({ error: 'Test case not found' });
    }
    const parsed = parseDraft(req.body, target);
    if (!parsed.draft) {
      return rejectInvalid(res, parsed.issues);
    }
    const provenance = existing.provenance === 'generated' ? 'edited' : existing.provenance;
    const testCase = planStore.updateTestCase(plan.id, existing.id, parsed.draft, provenance);
    const updated = planStore.findCurrentPlan(target.id) as SavedPlan;
    return res.json({ testCase, plan: presentPlan(updated, target) });
  });

  router.delete('/:targetId/test-plan/cases/:caseId', (req, res) => {
    const target = res.locals.target as SavedTarget;
    const plan = res.locals.plan as SavedPlan;
    if (!planStore.deleteTestCase(plan.id, Number(req.params.caseId))) {
      return res.status(404).json({ error: 'Test case not found' });
    }
    const updated = planStore.findCurrentPlan(target.id) as SavedPlan;
    return res.json({ plan: presentPlan(updated, target) });
  });

  router.post('/:targetId/test-plan/approve', async (_req, res) => {
    const target = res.locals.target as SavedTarget;
    const plan = planStore.findCurrentPlan(target.id);
    if (!plan) {
      return res.status(404).json({ error: 'No test plan has been generated for this target' });
    }
    if (plan.status !== 'awaiting_review') {
      return res.status(409).json({ error: 'This test plan is already approved' });
    }
    if (plan.testCases.length === 0) {
      return res.status(409).json({ error: 'Add at least one test case before approving' });
    }
    if (!planStore.beginApproval(plan.id)) {
      return res.status(409).json({ error: 'This test plan is already being approved' });
    }
    try {
      await agents.approvePlan(plan.runId);
    } catch {
      planStore.abandonApproval(plan.id);
      return res
        .status(502)
        .json({ error: 'The plan could not be approved right now. It is unchanged. Try again.' });
    }
    planStore.completeApproval(plan.id);
    const approved = planStore.findCurrentPlan(target.id) as SavedPlan;
    return res.json({ plan: presentPlan(approved, target) });
  });

  return router;
}
