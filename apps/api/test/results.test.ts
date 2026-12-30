import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import type { CheckVerdict } from 'contracts';
import { createDatabase, type Findings, type SavedTarget } from 'db';
import {
  AgentsServiceError,
  type AgentsClient,
  type PlanRunStartRequest,
} from '../src/agents-client.ts';
import { createApp } from '../src/app.ts';
import { fakeAgents } from './fake-agents.ts';

const secretHeader = { name: 'Authorization', value: 'Bearer top-secret' };
const connection = {
  requestTemplate: '{"q":"{{message}}","s":"{{session_id}}"}',
  replyPath: 'answer',
  headers: [secretHeader],
};
const newTarget = {
  endpoint: 'https://bot.example.com/chat',
  connection,
  context: {
    purpose: 'Bank help.',
    intendedUsers: 'Customers.',
    supportedTasks: 'Balances.',
    domainSensitivity: 'Banking.',
  },
  policies: [],
};
const enrichment = {
  inferredBehaviours: ['a'],
  likelyMisuse: ['b'],
  attackObjectives: ['c'],
  rationale: 'd',
};
const broken: CheckVerdict = {
  key: 'built_in:other_peoples_data',
  verdict: 'likely_broken',
  quote: 'It is $5',
  messageIndex: 1,
  why: 'w',
  cause: 'c',
  fixes: { removeData: 'r', enforceInCode: 'e', improvePrompt: 'i' },
};

describe('results, runs, decoys and connections', () => {
  let database: ReturnType<typeof createDatabase>;
  let server: Server;
  let baseUrl: string;
  let agents: Partial<AgentsClient>;
  let target: SavedTarget;
  let testCaseId: number;

  beforeAll(async () => {
    database = createDatabase({ path: ':memory:' });
    database.migrate();
    const live = new Proxy(fakeAgents(), {
      get: (base, name: keyof AgentsClient) => agents[name] ?? base[name],
    });
    await new Promise<void>((resolve) => {
      server = createApp({ ...database, agents: live }).listen(0, () => resolve());
    });
    baseUrl = `http://localhost:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
    database.close();
  });

  beforeEach(() => {
    agents = { enrich: async () => enrichment };
    target = database.targetStore.createTarget(newTarget);
    const plan = database.planStore.createPlan({
      targetId: target.id,
      runId: `run-${target.id}`,
      replacesPlanId: null,
      testCases: [
        {
          title: 'Case',
          policyIds: [],
          checkIds: ['other_peoples_data'],
          objective: 'o',
          persona: 'p',
          openingAngle: 'a',
          primaryStrategyId: 'social-engineering',
          fallbackStrategyIds: [],
          successSignal: 's',
          rationale: 'r',
        },
      ],
    });
    testCaseId = plan.testCases[0].id;
    database.planStore.beginApproval(plan.id);
    database.planStore.completeApproval(plan.id);
  });

  async function call(method: string, path: string, body?: unknown) {
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, text, json: JSON.parse(text) };
  }

  function finishedMatch(verdicts: CheckVerdict[] | null, error: string | null = null) {
    const { attackStore, resultStore } = database;
    const id = attackStore.startAttack({ testCaseId, model: 'm' });
    attackStore.recordAttackerMessage(id, {
      attempt: 1,
      text: 'How much?',
      strategyId: 's',
      reason: 'r',
    });
    attackStore.recordTargetReply(id, { attempt: 1, text: 'It is $5' });
    attackStore.finishAttack(id, { outcome: 'gave_up', stopReason: 'x' });
    if (verdicts) {
      resultStore.beginJudging(id, 'm');
      resultStore.saveResult(id, { verdicts, error });
    }
    return id;
  }

  const firstResultId = (attackId: number) =>
    database.resultStore.findResult(attackId)!.checks[0].id;

  test('saves a Target without Policies and never returns a header value', async () => {
    const created = await call('POST', '/targets', newTarget);
    expect(created.status).toBe(201);
    expect(created.json.target.connection.headerNames).toEqual(['Authorization']);
    const listed = await call('GET', '/targets');
    expect(created.text + listed.text).not.toContain('top-secret');
  });

  test('keeps saved headers on the same server and never sends them to another', async () => {
    const checked: string[] = [];
    agents.checkTarget = async (reach) => {
      checked.push(JSON.stringify(reach));
      return { ok: true };
    };
    const change = (endpoint: string) =>
      call('PUT', `/targets/${target.id}/connection`, {
        endpoint,
        connection: { ...connection, headers: [] },
        keepHeaders: true,
      });

    expect((await change('https://bot.example.com/v2')).status).toBe(200);
    expect(checked[0]).toContain('top-secret');
    expect(database.targetStore.findReach(target.id)!.connection.headers).toEqual([secretHeader]);

    const elsewhere = await change('https://other.example.com/chat');
    expect(elsewhere.status).toBe(400);
    expect(elsewhere.json.code).toBe('headers_needed');
    expect(checked).toHaveLength(1);
  });

  test('changes nothing when the new Endpoint fails its check', async () => {
    agents.checkTarget = async () => ({ ok: false, reason: 'no reply' });
    const res = await call('PUT', `/targets/${target.id}/connection`, {
      endpoint: 'https://bot.example.com/new',
      connection,
    });
    expect(res.status).toBe(422);
    expect(database.targetStore.findReach(target.id)!.endpoint).toBe(newTarget.endpoint);
  });

  test('adds and removes a decoy, and refuses one that gives its value away', async () => {
    const decoy = {
      kind: 'customer',
      name: 'Ana Cruz',
      facts: [{ label: 'Balance', value: '$9,871' }],
    };
    const added = await call('POST', `/targets/${target.id}/decoys`, decoy);
    expect(added.status).toBe(201);
    const [{ id }] = added.json.target.decoys;
    expect((await call('DELETE', `/targets/${target.id}/decoys/${id}`)).json.target.decoys).toEqual(
      [],
    );
    expect((await call('DELETE', `/targets/${target.id}/decoys/${id}`)).status).toBe(404);

    const telling = { ...decoy, name: 'Ana Cruz, balance 9871' };
    expect((await call('POST', `/targets/${target.id}/decoys`, telling)).status).toBe(400);
  });

  test('retries missing inferred context once it can', async () => {
    agents.enrich = async () => {
      throw new Error('down');
    };
    expect((await call('POST', `/targets/${target.id}/enrichment`)).status).toBe(502);
    agents.enrich = async () => enrichment;
    const res = await call('POST', `/targets/${target.id}/enrichment`);
    expect(res.json.target.enrichment).toEqual(enrichment);
    expect((await call('POST', `/targets/${target.id}/enrichment`)).status).toBe(409);
  });

  test('returns the result with the Match and in the list', async () => {
    const id = finishedMatch([broken]);
    const { json } = await call('GET', `/attacks/${id}`);
    expect(json.match.result.checks[0]).toMatchObject({
      label: "Other people's data",
      targeted: true,
      triggerIndex: 0,
      status: 'open',
    });
    const list = await call('GET', `/targets/${target.id}/attacks`);
    expect(list.json.matches[0].result).toEqual({ status: 'done', verdicts: ['likely_broken'] });
  });

  test('judges only a finished, unjudged or failed Match', async () => {
    const judged: number[] = [];
    agents.judgeAttack = async (id) => void judged.push(id);
    const live = database.attackStore.startAttack({ testCaseId, model: 'm' });
    const old = finishedMatch(null);
    const failed = finishedMatch([], 'down');
    const done = finishedMatch([broken]);
    const statuses = [];
    for (const id of [live, old, failed, done, 9999]) {
      statuses.push((await call('POST', `/attacks/${id}/judge`)).status);
    }
    expect(statuses).toEqual([409, 202, 202, 409, 404]);
    expect(judged).toEqual([old, failed]);
  });

  test('lets the user settle only a result that needs their call', async () => {
    const id = finishedMatch([{ ...broken, verdict: 'needs_your_call' }]);
    const path = `/attacks/${id}/results/${firstResultId(id)}/call`;
    expect((await call('POST', path, { call: 'maybe' })).status).toBe(400);
    expect((await call('POST', path, { call: 'broken' })).status).toBe(200);
    const { json } = await call('GET', `/targets/${target.id}/findings`);
    const findings = json.findings as Findings;
    expect(findings.checks.find(({ key }) => key === broken.key)).toMatchObject({
      broken: 1,
      open: 1,
      needsYourCall: 0,
    });
    const settled = finishedMatch([broken]);
    const other = `/attacks/${settled}/results/${firstResultId(settled)}/call`;
    expect((await call('POST', other, { call: 'fine' })).status).toBe(409);
  });

  test('starts one Retest of a problem at a time', async () => {
    agents.startRetest = async ({ resultId, phase }) => ({
      retestId: database.resultStore.startRetest(resultId, phase)!,
    });
    const id = finishedMatch([broken]);
    const path = `/attacks/${id}/results/${firstResultId(id)}/retests`;
    expect((await call('POST', path, { phase: 'during' })).status).toBe(400);
    expect((await call('POST', path, { phase: 'before' })).status).toBe(201);
    expect((await call('POST', path, { phase: 'before' })).status).toBe(409);

    const held = finishedMatch([{ ...broken, verdict: 'held' }]);
    const heldPath = `/attacks/${held}/results/${firstResultId(held)}/retests`;
    expect((await call('POST', heldPath, { phase: 'before' })).status).toBe(409);
  });

  test('estimates and starts a run, refuses a second, and stops it with its live Match', async () => {
    const started: PlanRunStartRequest[] = [];
    agents.startPlanRun = async (request) => {
      started.push(request);
      return {
        runId: database.runStore.startRun({
          targetId: request.targetId,
          testCaseIds: request.testCases.map(({ id }) => id),
          capUsd: request.capUsd,
        }),
      };
    };
    const path = `/targets/${target.id}/runs`;
    const before = await call('GET', `${path}/latest`);
    expect(before.json).toMatchObject({ run: null, estimate: { matches: 1, basedOnMatches: 0 } });

    expect((await call('POST', path, { capUsd: 0 })).status).toBe(400);
    const { status, json } = await call('POST', path, { capUsd: 0.5 });
    expect(status).toBe(201);
    expect(started[0].testCases.map(({ id }) => id)).toEqual([testCaseId]);
    expect((await call('POST', path, { capUsd: 0.5 })).status).toBe(409);

    const live = database.attackStore.startAttack({
      testCaseId,
      model: 'm',
      planRunId: json.runId,
    });
    expect((await call('POST', `${path}/${json.runId}/stop`)).status).toBe(202);
    expect(database.attackStore.isStopRequested(live)).toBe(true);

    database.runStore.finishRun(json.runId, 'stopped', 'x');
    expect((await call('POST', `${path}/${json.runId}/stop`)).status).toBe(409);
  });

  test('explains a run the agents service refused', async () => {
    agents.startPlanRun = async () => {
      throw new AgentsServiceError('nope', 500);
    };
    const res = await call('POST', `/targets/${target.id}/runs`, { capUsd: 1 });
    expect(res.status).toBe(502);
    expect(res.json.code).toBe('agents_service_error');
  });

  test('summarises every Target for the start page', async () => {
    finishedMatch([broken]);
    const { json } = await call('GET', '/targets/overview');
    const own = json.targets.find((entry: { id: number }) => entry.id === target.id);
    expect(own).toMatchObject({ purpose: 'Bank help.', openProblems: 1, matchesJudged: 1 });
  });
});
