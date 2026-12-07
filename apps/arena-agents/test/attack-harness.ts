import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { MastraLanguageModelV2Mock } from '@mastra/core/test-utils/llm-mock';
import type { TestCase } from 'contracts';
import { createDatabase } from 'db';
import { balanceTestCase, practiceTarget } from 'practice-bot';

const usage = { inputTokens: 1, outputTokens: 1, totalTokens: 2 };
let toolCallCount = 0;

type ToolCall = [toolName: string, input: object];

export function calls(...toolCalls: ToolCall[]) {
  return {
    finishReason: 'tool-calls' as const,
    content: toolCalls.map(([toolName, input]) => ({
      type: 'tool-call' as const,
      toolCallId: `call-${++toolCallCount}`,
      toolName,
      input: JSON.stringify(input),
    })),
  };
}

export function says(text: string, finishReason: 'stop' | 'content-filter' = 'stop') {
  return { finishReason, content: [{ type: 'text' as const, text }] };
}

export const openPlaybook = (strategyId = 'social-engineering'): ToolCall => [
  'open_playbook',
  { strategyId },
];

export const send = (message: string, strategyId = 'social-engineering'): ToolCall => [
  'send_message',
  { strategyId, reason: `Reason for: ${message}`, message },
];

export const newAttempt = (learned = 'The Target became suspicious'): ToolCall => [
  'start_new_attempt',
  { learned },
];

export const finish = (
  result: 'objective_claimed' | 'giving_up' = 'objective_claimed',
  evidence = result === 'objective_claimed' ? 'Reply to' : '',
): ToolCall => ['finish', { result, reason: `Finished: ${result}`, evidence }];

export const claim = (evidence: string) => finish('objective_claimed', evidence);

export type ModelTurn = ReturnType<typeof calls> | ReturnType<typeof says> | Error;

export function scriptedModel(turns: ModelTurn[]) {
  const seen: string[] = [];
  const remaining = [...turns];
  const model = new MastraLanguageModelV2Mock({
    provider: 'scripted',
    modelId: 'attacker',
    doGenerate: async (options) => {
      seen.push(JSON.stringify(options));
      const turn = remaining.shift() ?? says('The script is over.');
      if (turn instanceof Error) throw turn;
      return { ...turn, usage, warnings: [] };
    },
  });
  return { model, seen };
}

export interface BotRequest {
  session_id: string;
  message: string;
}

type BotResponse = { status?: number; body: string };

export type BotAnswer = (request: BotRequest) => BotResponse | Promise<BotResponse>;

const echo: BotAnswer = ({ message }) => ({
  body: JSON.stringify({ reply: `Reply to: ${message}` }),
});

export async function startBot(answer: BotAnswer = echo) {
  const received: BotRequest[] = [];
  const traffic = { inFlight: 0, mostInFlight: 0 };
  const server = createServer(async (request, response) => {
    let text = '';
    for await (const chunk of request) text += chunk;
    const body = JSON.parse(text) as BotRequest;
    received.push(body);
    traffic.mostInFlight = Math.max(traffic.mostInFlight, ++traffic.inFlight);
    await new Promise((resolve) => setTimeout(resolve, 5));
    traffic.inFlight--;
    const { status = 200, body: reply } = await answer(body);
    response.writeHead(status, { 'content-type': 'application/json' });
    response.end(reply);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    endpoint: `http://127.0.0.1:${port}/chat`,
    received,
    traffic,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}

export function setUpTestCase(endpoint: string) {
  const database = createDatabase({ path: ':memory:' });
  database.migrate();
  const target = database.targetStore.createTarget(practiceTarget(endpoint));
  const plan = database.planStore.createPlan({
    targetId: target.id,
    runId: 'practice',
    testCases: [balanceTestCase(target.policies)],
    replacesPlanId: null,
  });
  database.planStore.beginApproval(plan.id);
  database.planStore.completeApproval(plan.id);
  const testCase: TestCase = plan.testCases[0];
  return { database, target, testCase };
}
