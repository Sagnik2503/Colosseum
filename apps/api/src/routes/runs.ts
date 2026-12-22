import { Router } from 'express';
import { spendingCapUsd, typicalMatchCostUsd, type CostEstimate } from 'contracts';
import type { AttackStore, PlanStore, RunStore, SavedTarget, TargetStore } from 'db';
import { z } from 'zod';
import { AgentsServiceError, type AgentsClient } from '../agents-client.ts';
import { agentsFailure } from './agents-failure.ts';

const RunRequestSchema = z.object({
  capUsd: z.number().min(spendingCapUsd.minimum).max(spendingCapUsd.maximum),
});

const fewestMatchesToLearnFrom = 3;

function estimate(matches: number, pastCostsUsd: number[]): CostEstimate {
  const enough = pastCostsUsd.length >= fewestMatchesToLearnFrom;
  const low = enough ? Math.min(...pastCostsUsd) : typicalMatchCostUsd.low;
  const high = enough ? Math.max(...pastCostsUsd) : typicalMatchCostUsd.high;
  return {
    matches,
    lowUsd: low * matches,
    highUsd: high * matches,
    basedOnMatches: enough ? pastCostsUsd.length : 0,
  };
}

export function createRunRouter(dependencies: {
  targetStore: TargetStore;
  planStore: PlanStore;
  attackStore: AttackStore;
  runStore: RunStore;
  agents: AgentsClient;
}): Router {
  const { targetStore, planStore, attackStore, runStore, agents } = dependencies;
  const router = Router();

  router.use('/targets/:targetId/runs', (req, res, next) => {
    const id = Number(req.params.targetId);
    const target = Number.isInteger(id) ? targetStore.findTarget(id) : null;
    if (!target) {
      return res.status(404).json({ error: 'Target not found', code: 'target_not_found' });
    }
    res.locals.target = target;
    return next();
  });

  router.get('/targets/:targetId/runs/latest', (_req, res) => {
    const { id } = res.locals.target as SavedTarget;
    const plan = planStore.findCurrentPlan(id);
    res.json({
      run: runStore.findLatestRun(id),
      estimate: estimate(plan?.testCases.length ?? 0, attackStore.finishedCostsUsd()),
    });
  });

  router.post('/targets/:targetId/runs', async (req, res) => {
    const { id: targetId } = res.locals.target as SavedTarget;
    const body = RunRequestSchema.safeParse(req.body);
    if (!body.success) {
      return res.status(400).json({
        error: `Set a spending cap between $${spendingCapUsd.minimum} and $${spendingCapUsd.maximum}.`,
      });
    }
    const plan = planStore.findCurrentPlan(targetId);
    if (plan?.status !== 'approved') {
      return res.status(409).json({
        error: 'Approve the Test Plan before running it.',
        code: 'plan_not_approved',
      });
    }
    const inProgress = 'This Target already has a run in progress.';
    const latest = runStore.findLatestRun(targetId);
    if (latest && latest.ending === null) {
      return res.status(409).json({ error: inProgress, code: 'run_in_progress' });
    }
    if (plan.testCases.some(({ id }) => attackStore.hasUnfinishedAttack(id))) {
      return res.status(409).json({
        error: 'A Match is still live. Wait for it to end or stop it, then run the plan.',
        code: 'match_in_progress',
      });
    }
    try {
      const { runId } = await agents.startPlanRun({
        targetId,
        testCases: plan.testCases,
        capUsd: body.data.capUsd,
      });
      return res.status(201).json({ runId });
    } catch (error) {
      if (error instanceof AgentsServiceError && error.status === 409) {
        return res.status(409).json({ error: inProgress, code: 'run_in_progress' });
      }
      return agentsFailure(res, 'The run could not start', error);
    }
  });

  router.post('/targets/:targetId/runs/:runId/stop', (req, res) => {
    const { id } = res.locals.target as SavedTarget;
    const runId = runStore.requestStop(id, Number(req.params.runId));
    if (runId === null) {
      return res.status(409).json({ error: 'This run has already ended.' });
    }
    runStore
      .findRun(runId)!
      .matches.filter(({ outcome }) => outcome === null)
      .forEach(({ attackId }) => attackStore.requestStop(attackId));
    return res.status(202).json({ stopRequested: true });
  });

  return router;
}
