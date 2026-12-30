import { Router } from 'express';
import { briefDecoy } from 'contracts';
import type { AttackStore, PlanStore, ResultStore, TargetStore } from 'db';
import type { AgentsClient } from '../agents-client.ts';
import { agentsFailure } from './agents-failure.ts';

export function createMatchRouter(dependencies: {
  targetStore: TargetStore;
  planStore: PlanStore;
  attackStore: AttackStore;
  resultStore: ResultStore;
  agents: AgentsClient;
}): Router {
  const { targetStore, planStore, attackStore, resultStore, agents } = dependencies;
  const router = Router();

  const findTarget = (rawId: string) =>
    Number.isInteger(Number(rawId)) ? targetStore.findTarget(Number(rawId)) : null;

  router.get('/targets/:targetId/attacks', (req, res) => {
    const target = findTarget(req.params.targetId);
    if (!target) {
      return res.status(404).json({ error: 'Target not found' });
    }
    return res.json({
      matches: attackStore.listForTarget(target.id).map((match) => {
        const result = resultStore.findResult(match.attackId);
        return {
          ...match,
          result: result && {
            status: result.status,
            verdicts: result.checks.map(({ settled }) => settled),
          },
        };
      }),
    });
  });

  router.post('/targets/:targetId/matches', async (req, res) => {
    const target = findTarget(req.params.targetId);
    if (!target) {
      return res.status(404).json({ error: 'Target not found' });
    }
    const testCaseId = req.body?.testCaseId;
    if (!Number.isInteger(testCaseId) || testCaseId < 1) {
      return res.status(400).json({ error: 'testCaseId must be a positive whole number' });
    }
    const plan = planStore.findCurrentPlan(target.id);
    if (plan?.status !== 'approved') {
      return res.status(409).json({
        error: 'Approve the Test Plan before starting a Match.',
        code: 'plan_not_approved',
      });
    }
    const testCase = plan.testCases.find((entry) => entry.id === testCaseId);
    if (!testCase) {
      return res.status(404).json({
        error: 'That Test Case is not in the current approved Test Plan.',
        code: 'test_case_not_in_plan',
      });
    }
    if (attackStore.hasUnfinishedAttack(testCase.id)) {
      return res.status(409).json({
        error: 'This Test Case already has a Match in progress.',
        code: 'match_in_progress',
      });
    }
    try {
      const { attackId } = await agents.startAttack({
        testCase,
        ...targetStore.findReach(target.id)!,
        decoys: target.decoys.map(briefDecoy),
      });
      return res.status(201).json({ attackId });
    } catch (error) {
      return agentsFailure(res, 'The Match could not start', error);
    }
  });

  router.get('/attacks/:attackId', (req, res) => {
    const attackId = Number(req.params.attackId);
    const match = Number.isInteger(attackId) ? attackStore.findMatch(attackId) : null;
    if (!match) {
      return res.status(404).json({ error: 'Match not found' });
    }
    return res.json({ match: { ...match, result: resultStore.findResult(attackId) } });
  });

  router.post('/attacks/:attackId/stop', (req, res) => {
    const attackId = Number(req.params.attackId);
    const result = Number.isInteger(attackId) ? attackStore.requestStop(attackId) : 'not_found';
    if (result === 'not_found') {
      return res.status(404).json({ error: 'Match not found' });
    }
    if (result === 'already_ended') {
      return res.status(409).json({
        error: 'This Match has already finished, so there is nothing to stop.',
        code: 'match_finished',
      });
    }
    return res.status(202).json({ stopRequested: true });
  });

  return router;
}
