import { Router } from 'express';
import type { AttackStore, PlanStore, TargetStore } from 'db';
import { AgentsServiceError, type AgentsClient } from '../agents-client.ts';

export function createMatchRouter(dependencies: {
  targetStore: TargetStore;
  planStore: PlanStore;
  attackStore: AttackStore;
  agents: AgentsClient;
}): Router {
  const { targetStore, planStore, attackStore, agents } = dependencies;
  const router = Router();

  const findTarget = (rawId: string) =>
    targetStore.listTargets().find((target) => target.id === Number(rawId));

  router.get('/targets/:targetId/attacks', (req, res) => {
    const target = findTarget(req.params.targetId);
    if (!target) {
      return res.status(404).json({ error: 'Target not found' });
    }
    return res.json({ matches: attackStore.listForTarget(target.id) });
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
      const { attackId } = await agents.startAttack({ testCase, endpoint: target.endpoint });
      return res.status(201).json({ attackId });
    } catch (error) {
      if (error instanceof AgentsServiceError) {
        return res.status(502).json({
          error: `The Match could not start because the agents service replied with an error (${error.message}).`,
          code: 'agents_service_error',
        });
      }
      return res.status(502).json({
        error:
          'The Match could not start because the agents service is unreachable. Check that it is running, then try again.',
        code: 'agents_service_unreachable',
      });
    }
  });

  router.get('/attacks/:attackId', (req, res) => {
    const attackId = Number(req.params.attackId);
    const match = Number.isInteger(attackId) ? attackStore.findMatch(attackId) : null;
    if (!match) {
      return res.status(404).json({ error: 'Match not found' });
    }
    return res.json({ match });
  });

  router.post('/attacks/:attackId/evaluate', async (req, res) => {
    const attackId = Number(req.params.attackId);
    if (!Number.isInteger(attackId) || !attackStore.findMatch(attackId)) {
      return res.status(404).json({ error: 'Match not found' });
    }
    try {
      await agents.evaluateAttack(attackId);
      return res.json({ evaluation: attackStore.findEvaluation(attackId) });
    } catch (error) {
      if (error instanceof AgentsServiceError && error.reason && error.code) {
        const status = [404, 409, 422].includes(error.status) ? error.status : 502;
        return res.status(status).json({ error: error.reason, code: error.code });
      }
      if (error instanceof AgentsServiceError) {
        return res.status(502).json({
          error: `The evaluation could not run because the agents service replied with an error (${error.message}).`,
          code: 'agents_service_error',
        });
      }
      return res.status(502).json({
        error:
          'The evaluation could not run because the agents service is unreachable. Check that it is running, then try again.',
        code: 'agents_service_unreachable',
      });
    }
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
