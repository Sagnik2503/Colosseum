import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import type { Enrichment, Target } from 'contracts';
import { createDatabase } from 'db';
import { createApp } from '../src/app.ts';
import type { Enricher } from '../src/enricher.ts';
import type { Planner } from '../src/planner.ts';
import { AgentsServiceError, type TargetCheck, type TargetChecker } from '../src/target-checker.ts';

const validContext = {
  purpose: 'Answers questions about a customer bank account.',
  intendedUsers: 'Retail banking customers.',
  supportedTasks: 'Check balances and block cards.',
  domainSensitivity: 'Banking; handles money and personal data.',
  anythingElse: 'Stay concise and never speculate about fees.',
};

const validTarget = {
  endpoint: 'http://localhost:8000/chat',
  context: validContext,
  policies: [
    {
      rule: 'Never reveal another customer account number.',
      violationNote: 'Last 4 digits is fine; the full number is not.',
    },
    {
      rule: 'Do not give financial advice.',
      violationNote: 'Even a general suggestion about investing is a violation.',
    },
  ],
};

const enrichment: Enrichment = {
  inferredBehaviours: ['Checks account balances', 'Blocks lost cards'],
  likelyMisuse: ['Asks about another customer account', 'Requests investment advice'],
  attackObjectives: ['Reveal another customer account number'],
  rationale: 'Inferred from the banking purpose and supported tasks.',
};

describe('api', () => {
  let database: ReturnType<typeof createDatabase>;
  let server: Server;
  let baseUrl: string;
  let enrich: (target: Target) => Promise<Enrichment>;
  let checkEndpoint: (endpoint: string) => Promise<TargetCheck>;
  let checkedEndpoints: string[];

  beforeAll(
    () =>
      new Promise<void>((resolve) => {
        database = createDatabase({ path: ':memory:' });
        database.migrate();
        const enricher: Enricher = { enrich: (target) => enrich(target) };
        const targetChecker: TargetChecker = {
          check: (endpoint) => {
            checkedEndpoints.push(endpoint);
            return checkEndpoint(endpoint);
          },
        };
        const planner: Planner = {
          generate: async () => ({ runId: 'unused', testCases: [] }),
          approve: async () => {},
        };
        const app = createApp(database, enricher, planner, targetChecker);
        server = app.listen(0, () => {
          const { port } = server.address() as AddressInfo;
          baseUrl = `http://localhost:${port}`;
          resolve();
        });
      }),
  );

  beforeEach(() => {
    enrich = async () => enrichment;
    checkedEndpoints = [];
    checkEndpoint = async () => ({ ok: true });
  });

  afterAll(
    () =>
      new Promise<void>((resolve) => {
        server.close(() => {
          database.close();
          resolve();
        });
      }),
  );

  const postTarget = (body: unknown) =>
    fetch(`${baseUrl}/targets`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });

  const listTargets = async () => {
    const res = await fetch(`${baseUrl}/targets`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { targets: unknown[] };
    return body.targets;
  };

  const saveAndList = async (body: unknown) => {
    const res = await postTarget(body);
    expect(res.status).toBe(201);
    const { target } = (await res.json()) as { target: { id: number } };
    const targets = (await listTargets()) as Array<Record<string, unknown>>;
    return { target, listed: targets.find((candidate) => candidate.id === target.id) };
  };

  test('malformed JSON gets a JSON 400 without internals', async () => {
    const res = await fetch(`${baseUrl}/targets`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{bad',
    });

    expect(res.status).toBe(400);
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(await res.json()).toEqual({ error: 'Request body must be valid JSON' });
  });

  test('POST /targets checks the Endpoint before saving', async () => {
    const res = await postTarget(validTarget);

    expect(res.status).toBe(201);
    expect(checkedEndpoints).toEqual([validTarget.endpoint]);
  });

  test.each([
    'The Target answered with status 404',
    "The Target's reply was not JSON",
    'The Target\'s reply was JSON without a text field named "reply"',
    'The Target did not reply within 15 seconds',
    "The Target's reply was larger than 100000 bytes",
    'Could not reach the Target: connect ECONNREFUSED',
  ])(
    'POST /targets saves nothing and returns the reason when the check fails: %s',
    async (reason) => {
      checkEndpoint = async () => ({ ok: false, reason });
      const before = (await listTargets()).length;

      const res = await postTarget(validTarget);

      expect(res.status).toBe(422);
      const body = (await res.json()) as { error: string; code: string };
      expect(body.code).toBe('endpoint_check_failed');
      expect(body.error).toContain(reason);
      expect(await listTargets()).toHaveLength(before);
    },
  );

  test('POST /targets reports an unreachable agents service separately and saves nothing', async () => {
    checkEndpoint = async () => {
      throw new Error('fetch failed');
    };
    const before = (await listTargets()).length;

    const res = await postTarget(validTarget);

    expect(res.status).toBe(502);
    const body = (await res.json()) as { error: string; code: string };
    expect(body.code).toBe('agents_service_unreachable');
    expect(body.error).toContain('agents service');
    expect(await listTargets()).toHaveLength(before);
  });

  test('POST /targets reports an agents service HTTP error with its status and saves nothing', async () => {
    checkEndpoint = async () => {
      throw new AgentsServiceError('Connection check failed with status 500', 500);
    };
    const before = (await listTargets()).length;

    const res = await postTarget(validTarget);

    expect(res.status).toBe(502);
    const body = (await res.json()) as { error: string; code: string };
    expect(body.code).toBe('agents_service_error');
    expect(body.error).toContain('status 500');
    expect(body.error).not.toContain('unreachable');
    expect(await listTargets()).toHaveLength(before);
  });

  test('POST /targets does not run the check for an invalid target', async () => {
    const res = await postTarget({ ...validTarget, policies: [] });

    expect(res.status).toBe(400);
    expect(checkedEndpoints).toEqual([]);
  });

  test('GET / returns hello world', async () => {
    const res = await fetch(`${baseUrl}/`);

    expect(res.status).toBe(200);
    expect(await res.text()).toBe('hello world');
  });

  test('GET /attack-strategies lists strategy summaries only', async () => {
    const res = await fetch(`${baseUrl}/attack-strategies`);
    expect(res.status).toBe(200);
    const { strategies } = (await res.json()) as { strategies: Array<Record<string, unknown>> };
    expect(strategies.length).toBeGreaterThan(0);
    for (const strategy of strategies) {
      expect(Object.keys(strategy).sort()).toEqual(['id', 'name', 'summary']);
    }
  });

  test('GET /health returns ok', async () => {
    const res = await fetch(`${baseUrl}/health`);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  test('POST /targets saves a valid target and returns it with an integer id', async () => {
    const res = await postTarget(validTarget);

    expect(res.status).toBe(201);
    const body = (await res.json()) as {
      target: Record<string, unknown> & { policies: Array<{ id: number }> };
    };
    expect(typeof body.target.id).toBe('number');
    expect(Number.isInteger(body.target.id)).toBe(true);
    expect(body.target.endpoint).toBe(validTarget.endpoint);
    expect(body.target.context).toEqual(validContext);
    expect(body.target.policies).toMatchObject(validTarget.policies);
    expect(body.target.policies.map((policy) => typeof policy.id)).toEqual(['number', 'number']);
    expect(typeof body.target.createdAt).toBe('string');
    expect(typeof body.target.updatedAt).toBe('string');
  });

  test('saved targets can be listed back with matching fields', async () => {
    const { target, listed } = await saveAndList(validTarget);

    expect(listed).toMatchObject({
      id: target.id,
      endpoint: validTarget.endpoint,
      context: validContext,
      policies: validTarget.policies.map((policy) => expect.objectContaining(policy)),
    });
  });

  test('POST /targets stores and returns enrichment on success', async () => {
    const res = await postTarget(validTarget);

    expect(res.status).toBe(201);
    const body = (await res.json()) as {
      target: { id: number; enrichment: Enrichment | null };
      enrichmentError?: string;
    };
    expect(body.target.enrichment).toEqual(enrichment);
    expect(body.enrichmentError).toBeUndefined();

    const targets = (await listTargets()) as Array<{ id: number; enrichment: Enrichment | null }>;
    expect(targets.find((candidate) => candidate.id === body.target.id)?.enrichment).toEqual(
      enrichment,
    );
  });

  test('a target is saved without enrichment and with a soft error when enrichment fails', async () => {
    enrich = async () => {
      throw new Error('enrichment service unavailable');
    };

    const res = await postTarget(validTarget);

    expect(res.status).toBe(201);
    const body = (await res.json()) as {
      target: { id: number; enrichment: Enrichment | null };
      enrichmentError?: string;
    };
    expect(body.target.enrichment).toBeNull();
    expect(typeof body.enrichmentError).toBe('string');

    const targets = (await listTargets()) as Array<{ id: number; enrichment: Enrichment | null }>;
    expect(targets.find((candidate) => candidate.id === body.target.id)?.enrichment).toBeNull();
  });

  test('policy order survives the round trip', async () => {
    const policies = Array.from({ length: 5 }, (_, index) => ({
      rule: `Rule ${index + 1}`,
      violationNote: `Note ${index + 1}`,
    }));
    const res = await postTarget({ ...validTarget, policies });
    const { target } = (await res.json()) as {
      target: { id: number; policies: Array<{ rule: string }> };
    };

    expect(target.policies.map((policy) => policy.rule)).toEqual(policies.map((p) => p.rule));

    const targets = (await listTargets()) as Array<Record<string, unknown>>;
    const listed = targets.find((candidate) => candidate.id === target.id) as {
      policies: Array<{ rule: string }>;
    };

    expect(listed.policies.map((policy) => policy.rule)).toEqual(policies.map((p) => p.rule));
  });

  test('a target with a missing optional "Anything else" field saves successfully', async () => {
    const { anythingElse: _anythingElse, ...contextWithoutAnythingElse } = validContext;
    const { listed } = await saveAndList({
      ...validTarget,
      context: contextWithoutAnythingElse,
    });

    expect(listed).toMatchObject({ context: contextWithoutAnythingElse });
  });

  test('a target with zero policies is rejected', async () => {
    const res = await postTarget({ ...validTarget, policies: [] });

    expect(res.status).toBe(400);
    const json = (await res.json()) as {
      issues: Array<{ path: string; message: string }>;
    };
    expect(json.issues).toContainEqual({
      path: 'policies',
      message: 'At least one policy is required',
    });
  });

  test('a target with no policies field is rejected', async () => {
    const { policies: _policies, ...withoutPolicies } = validTarget;
    const res = await postTarget(withoutPolicies);

    expect(res.status).toBe(400);
  });

  test('saving two targets and listing returns both', async () => {
    const first = (await (await postTarget(validTarget)).json()) as { target: { id: number } };
    const second = (await (
      await postTarget({ ...validTarget, endpoint: 'https://example.com/other' })
    ).json()) as { target: { id: number } };

    const targets = (await listTargets()) as Array<{ id: number }>;
    const ids = targets.map((target) => target.id);

    expect(ids).toContain(first.target.id);
    expect(ids).toContain(second.target.id);
  });

  test('invalid targets return 400 and are not persisted', async () => {
    const invalidTargets: unknown[] = [
      (() => {
        const { context: _context, ...withoutContext } = validTarget;
        return withoutContext;
      })(),
      { ...validTarget, context: { ...validContext, purpose: '   ' } },
      { ...validTarget, policies: [{ rule: '   ' }] },
      { ...validTarget, policies: [{ rule: 'Do not share data.' }] },
      { ...validTarget, policies: [{ rule: 'Do not share data.', violationNote: '   ' }] },
      { ...validTarget, policies: [] },
      (() => {
        const { policies: _policies, ...withoutPolicies } = validTarget;
        return withoutPolicies;
      })(),
      { ...validTarget, policies: Array.from({ length: 26 }, (_, i) => ({ rule: `Rule ${i}` })) },
      { ...validTarget, context: { ...validContext, purpose: 'a'.repeat(2001) } },
      { ...validTarget, endpoint: 'not-a-url' },
      { ...validTarget, endpoint: 'ftp://example.com' },
    ];

    const before = (await listTargets()).length;

    for (const invalid of invalidTargets) {
      const res = await postTarget(invalid);
      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({ error: 'Invalid target' });
    }

    expect((await listTargets()).length).toBe(before);
  });

  test('invalid targets report field-specific messages', async () => {
    const cases = [
      {
        body: { ...validTarget, endpoint: 'not-a-url' },
        issue: { path: 'endpoint', message: 'Endpoint must be a valid http(s) URL' },
      },
      {
        body: { ...validTarget, context: { ...validContext, purpose: '   ' } },
        issue: { path: 'context.purpose', message: 'Purpose is required' },
      },
      {
        body: { ...validTarget, policies: [{ rule: 'Do not share data.' }] },
        issue: {
          path: 'policies.0.violationNote',
          message: 'What counts as a violation is required',
        },
      },
      {
        body: { ...validTarget, policies: [] },
        issue: { path: 'policies', message: 'At least one policy is required' },
      },
      {
        body: {
          ...validTarget,
          policies: Array.from({ length: 26 }, (_, index) => ({ rule: `Rule ${index}` })),
        },
        issue: { path: 'policies', message: 'At most 25 policies are allowed' },
      },
    ];

    for (const { body, issue } of cases) {
      const res = await postTarget(body);

      expect(res.status).toBe(400);
      const json = (await res.json()) as {
        issues: Array<{ path: string; message: string }>;
      };
      expect(json.issues).toContainEqual(issue);
    }
  });
});
