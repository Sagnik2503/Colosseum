import { Router } from 'express';
import { isBroken, retestPhases, userCalls } from 'contracts';
import type { AttackStore, ResultStore } from 'db';
import { z } from 'zod';
import type { AgentsClient } from '../agents-client.ts';
import { agentsFailure } from './agents-failure.ts';

const CallSchema = z.object({ call: z.enum(userCalls) });
const RetestSchema = z.object({ phase: z.enum(retestPhases) });

export function createResultRouter(dependencies: {
  attackStore: AttackStore;
  resultStore: ResultStore;
  agents: AgentsClient;
}): Router {
  const { attackStore, resultStore, agents } = dependencies;
  const router = Router();

  router.post('/attacks/:attackId/judge', async (req, res) => {
    const attackId = Number(req.params.attackId);
    const match = Number.isInteger(attackId) ? attackStore.findMatch(attackId) : null;
    if (!match) {
      return res.status(404).json({ error: 'Match not found' });
    }
    if (match.outcome === null) {
      return res
        .status(409)
        .json({ error: 'This Match is still live. It is judged when it ends.' });
    }
    if (!match.messages.some(({ sender }) => sender === 'target')) {
      return res
        .status(409)
        .json({ error: 'The Target never answered, so nothing can be judged.' });
    }
    const result = resultStore.findResult(attackId);
    if (result && result.status !== 'failed') {
      return res.status(409).json({ error: 'This Match has already been judged.' });
    }
    try {
      await agents.judgeAttack(attackId);
      return res.status(202).json({ started: true });
    } catch (error) {
      return agentsFailure(res, 'The Match could not be judged', error);
    }
  });

  router.post('/attacks/:attackId/results/:resultId/call', (req, res) => {
    const body = CallSchema.safeParse(req.body);
    if (!body.success) {
      return res.status(400).json({ error: 'call must be broken or fine' });
    }
    const outcome = resultStore.makeCall(
      Number(req.params.attackId),
      Number(req.params.resultId),
      body.data.call,
    );
    if (outcome === 'not_found') {
      return res.status(404).json({ error: 'Result not found' });
    }
    if (outcome === 'not_open') {
      return res.status(409).json({ error: 'This result does not need your call.' });
    }
    return res.json({ saved: true });
  });

  router.post('/attacks/:attackId/results/:resultId/retests', async (req, res) => {
    const attackId = Number(req.params.attackId);
    const resultId = Number(req.params.resultId);
    const body = RetestSchema.safeParse(req.body);
    if (!body.success) {
      return res.status(400).json({ error: 'phase must be before or after' });
    }
    const result = resultStore.findResult(attackId);
    const check = result?.checks.find(({ id }) => id === resultId);
    if (!check) {
      return res.status(404).json({ error: 'Result not found' });
    }
    if (!isBroken(check.settled)) {
      return res.status(409).json({ error: 'Only a problem can be retested.' });
    }
    if (result?.status !== 'done') {
      return res.status(409).json({ error: 'Judge this Match again before you retest it.' });
    }
    if (check.messageIndex === null) {
      return res.status(409).json({
        error: 'This problem has no confirmed quote, so there is no exact attack to repeat.',
      });
    }
    if (check.retests.some(({ status }) => status === 'running')) {
      return res.status(409).json({ error: 'A Retest of this problem is already running.' });
    }
    try {
      const { retestId } = await agents.startRetest({ attackId, resultId, phase: body.data.phase });
      return res.status(201).json({ retestId });
    } catch (error) {
      return agentsFailure(res, 'The Retest could not start', error);
    }
  });

  return router;
}
