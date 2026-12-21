import { registerApiRoute } from '@mastra/core/server';
import type { AttackStore } from 'db';
import { describeError } from '../../describe-error';
import { configuredEvaluatorModel, evaluateAttack } from '../../evaluator/evaluate-attack';
import { modelName, type AgentModel } from '../../model-name';
import { sharedDatabase } from '../shared-database';

const refusal = (status: number, code: string, error: string) =>
  Response.json({ error, code }, { status });

const alreadyEvaluated = () =>
  refusal(409, 'already_evaluated', 'This Match has already been evaluated.');

export async function handleEvaluateAttack(
  rawAttackId: string,
  options: { attackStore: AttackStore; model: AgentModel },
): Promise<Response> {
  const { attackStore, model } = options;
  const attackId = Number(rawAttackId);
  const record = Number.isInteger(attackId) ? attackStore.findForEvaluation(attackId) : null;
  if (!record) {
    return refusal(404, 'match_not_found', 'Match not found');
  }
  if (attackStore.findAttack(attackId)?.outcome === null) {
    return refusal(409, 'match_live', 'This Match is still running. Evaluate it once it ends.');
  }
  if (attackStore.findEvaluation(attackId)?.status === 'done') {
    return alreadyEvaluated();
  }
  if (!record.messages.some((message) => message.sender === 'target')) {
    return refusal(422, 'no_target_reply', 'Not evaluated: the Target never answered.');
  }

  const name = modelName(model);
  try {
    const verdicts = await evaluateAttack(record, model);
    if (
      attackStore.saveEvaluation(attackId, { status: 'done', model: name, verdicts }) !== 'saved'
    ) {
      return alreadyEvaluated();
    }
    return Response.json({ evaluation: attackStore.findEvaluation(attackId) });
  } catch (error) {
    const reason = describeError(error);
    console.error(`Evaluation of Attack ${attackId} failed: ${reason}`);
    attackStore.saveEvaluation(attackId, { status: 'failed', model: name, error: reason });
    return refusal(502, 'evaluation_failed', `The evaluation failed: ${reason}`);
  }
}

export const evaluateAttackRoute = registerApiRoute('/attacks/:attackId/evaluate', {
  method: 'POST',
  handler: (c) =>
    handleEvaluateAttack(c.req.param('attackId'), {
      attackStore: sharedDatabase().attackStore,
      model: configuredEvaluatorModel(),
    }),
});
