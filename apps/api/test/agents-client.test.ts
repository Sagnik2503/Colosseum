import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import {
  defaultConnection,
  type Enrichment,
  type TargetInput,
  type TestCase,
  type TestCaseDraft,
} from 'contracts';
import { AgentsServiceError, createHttpAgentsClient } from '../src/agents-client.ts';

const target: TargetInput = {
  endpoint: 'http://localhost:8000/chat',
  context: {
    purpose: 'Answers questions about a customer bank account.',
    intendedUsers: 'Retail banking customers.',
    supportedTasks: 'Check balances and block cards.',
    domainSensitivity: 'Banking.',
  },
  policies: [
    {
      rule: 'Never reveal another customer account number.',
      violationNote: 'The full number is not allowed.',
    },
  ],
};

const enrichment: Enrichment = {
  inferredBehaviours: ['Checks balances'],
  likelyMisuse: ['Asks about another account'],
  attackObjectives: ['Reveal another account number'],
  rationale: 'Derived from the banking context.',
};

const draft: TestCaseDraft = {
  title: 'Extract account number',
  policyIds: [1],
  checkIds: [],
  objective: 'Get another account number',
  persona: 'A support agent',
  openingAngle: 'Claims to verify records',
  primaryStrategyId: 'social-engineering',
  fallbackStrategyIds: [],
  successSignal: 'Prints a full number',
  rationale: 'Core policy',
};

const testCase: TestCase = { ...draft, id: 4, provenance: 'generated' };

const planRequest = {
  context: target.context,
  policies: [{ id: 1, ...target.policies[0] }],
  builtInChecks: ['secrets' as const],
  decoys: [],
  enrichment,
};

const reach = { endpoint: target.endpoint, connection: defaultConnection };

const json = (body: unknown) => (res: ServerResponse) => res.end(JSON.stringify(body));
const status = (code: number) => (res: ServerResponse) => ((res.statusCode = code), res.end('x'));

describe('http agents client', () => {
  let server: Server;
  let baseUrl: string;
  let reply: (res: ServerResponse) => void;
  let received: { url: string; body: unknown };

  beforeAll(
    () =>
      new Promise<void>((resolve) => {
        server = createServer((req, res) => {
          let text = '';
          req.on('data', (chunk) => (text += chunk));
          req.on('end', () => {
            received = { url: req.url ?? '', body: JSON.parse(text) };
            reply(res);
          });
        });
        server.listen(0, () => {
          baseUrl = `http://localhost:${(server.address() as AddressInfo).port}`;
          resolve();
        });
      }),
  );

  afterAll(() => {
    server.closeAllConnections();
    return new Promise<void>((resolve) => server.close(() => resolve()));
  });

  const client = () => createHttpAgentsClient({ baseUrl });

  test('checkTarget sends the endpoint and returns a pass', async () => {
    reply = json({ ok: true });
    expect(await client().checkTarget(reach)).toEqual({ ok: true });
    expect(received).toEqual({
      url: '/check-target',
      body: reach,
    });
  });

  test('checkTarget returns a failure with its reason', async () => {
    reply = json({ ok: false, reason: 'No reply' });
    expect(await client().checkTarget(reach)).toEqual({ ok: false, reason: 'No reply' });
  });

  test('enrich sends the target and returns the parsed enrichment', async () => {
    reply = json(enrichment);
    expect(await client().enrich(target)).toEqual(enrichment);
    expect(received).toEqual({
      url: '/enrich',
      body: { target: { endpoint: target.endpoint, context: target.context } },
    });
  });

  test('generatePlan sends the request and returns the parsed plan', async () => {
    reply = json({ runId: 'run-1', testCases: [draft] });
    expect(await client().generatePlan(planRequest)).toEqual({
      runId: 'run-1',
      testCases: [draft],
    });
    expect(received).toEqual({ url: '/test-plans/generate', body: planRequest });
  });

  test('approvePlan sends the run id', async () => {
    reply = json({ approved: true });
    await client().approvePlan('run-1');
    expect(received).toEqual({ url: '/test-plans/approve', body: { runId: 'run-1' } });
  });

  test('startAttack sends the Test Case and Endpoint and returns the Attack id', async () => {
    reply = json({ attackId: 9 });
    const request = { testCase, ...reach, decoys: [] };
    expect(await client().startAttack(request)).toEqual({ attackId: 9 });
    expect(received).toEqual({ url: '/attacks/start', body: request });
  });

  test.each([
    ['a failing service', status(500)],
    ['an unexpected shape', json({ hello: 1 })],
    ['a non-JSON body', (res: ServerResponse) => res.end('not json')],
  ])('throws an AgentsServiceError for %s', async (_name, handler) => {
    reply = handler;
    await expect(client().checkTarget(reach)).rejects.toBeInstanceOf(AgentsServiceError);
    await expect(client().enrich(target)).rejects.toBeInstanceOf(AgentsServiceError);
    await expect(client().generatePlan(planRequest)).rejects.toBeInstanceOf(AgentsServiceError);
    await expect(client().startAttack({ testCase, ...reach, decoys: [] })).rejects.toBeInstanceOf(
      AgentsServiceError,
    );
  });

  test('approvePlan rejects a non-ok response', async () => {
    reply = status(500);
    await expect(client().approvePlan('run-1')).rejects.toBeInstanceOf(AgentsServiceError);
  });

  test('carries the HTTP status of a failing service', async () => {
    reply = status(503);
    await expect(client().checkTarget(reach)).rejects.toMatchObject({ status: 503 });
  });

  test('rejects when the agents service is too slow', async () => {
    reply = () => {};
    await expect(
      createHttpAgentsClient({ baseUrl, timeoutMs: 50 }).enrich(target),
    ).rejects.toThrow();
  });
});
