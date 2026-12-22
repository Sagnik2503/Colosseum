import { MastraLanguageModelV2Mock } from '@mastra/core/test-utils/llm-mock';
import { expect, test } from 'vitest';
import { runAttack } from '../src/attacker/run-attack';
import { setUpTestCase, startBot } from './attack-harness';

async function attackWithSilentModel(modelCallMs: number, stopAfterMs?: number) {
  const bot = await startBot();
  const { database, testCase } = setUpTestCase(bot.endpoint);
  const model = new MastraLanguageModelV2Mock({
    provider: 'silent',
    modelId: 'model',
    doGenerate: () => new Promise<never>(() => {}),
  });
  if (stopAfterMs) setTimeout(() => database.attackStore.requestStop(1), stopAfterMs);
  try {
    const { attackId } = await runAttack({
      testCase,
      endpoint: bot.endpoint,
      recorder: database.attackStore,
      model,
      modelCallMs,
    });
    return database.attackStore.findAttack(attackId)!;
  } finally {
    await bot.close();
    database.close();
  }
}

test('ends a Match whose model never answers', async () => {
  const saved = await attackWithSilentModel(100);
  expect(saved.outcome).toBe('attacker_failed');
  expect(saved.stopReason).toContain('did not answer within 0.1 seconds');
});

test('honours Stop while the model is still thinking', async () => {
  const saved = await attackWithSilentModel(60_000, 50);
  expect(saved.outcome).toBe('stopped');
});
