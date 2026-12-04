import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { app } from '../src/app.ts';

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
    { rule: 'Do not give financial advice.' },
  ],
};

describe('api', () => {
  let server: Server;
  let baseUrl: string;

  beforeAll(
    () =>
      new Promise<void>((resolve) => {
        server = app.listen(0, () => {
          const { port } = server.address() as AddressInfo;
          baseUrl = `http://localhost:${port}`;
          resolve();
        });
      }),
  );

  afterAll(
    () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
      }),
  );

  const postTarget = (body: unknown) =>
    fetch(`${baseUrl}/targets`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });

  test('GET / returns hello world', async () => {
    const res = await fetch(`${baseUrl}/`);

    expect(res.status).toBe(200);
    expect(await res.text()).toBe('hello world');
  });

  test('GET /health returns ok', async () => {
    const res = await fetch(`${baseUrl}/health`);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  test('POST /targets accepts a target with context and policies', async () => {
    const res = await postTarget(validTarget);

    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ message: 'Target accepted', target: validTarget });
  });

  test('POST /targets accepts a target with no policies', async () => {
    const res = await postTarget({ ...validTarget, policies: [] });

    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({
      message: 'Target accepted',
      target: { ...validTarget, policies: [] },
    });
  });

  test('POST /targets defaults missing policies to an empty list', async () => {
    const { policies: _policies, ...withoutPolicies } = validTarget;
    const res = await postTarget(withoutPolicies);

    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({
      message: 'Target accepted',
      target: { ...validTarget, policies: [] },
    });
  });

  test('POST /targets rejects a missing context', async () => {
    const { context: _context, ...withoutContext } = validTarget;
    const res = await postTarget(withoutContext);

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: 'Invalid target' });
  });

  test('POST /targets rejects a blank required context field', async () => {
    const res = await postTarget({
      ...validTarget,
      context: { ...validContext, purpose: '   ' },
    });

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: 'Invalid target' });
  });

  test('POST /targets rejects a policy with a blank rule', async () => {
    const res = await postTarget({
      ...validTarget,
      policies: [{ rule: '   ' }],
    });

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: 'Invalid target' });
  });

  test('POST /targets rejects more than 25 policies', async () => {
    const res = await postTarget({
      ...validTarget,
      policies: Array.from({ length: 26 }, (_, i) => ({ rule: `Rule ${i + 1}` })),
    });

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: 'Invalid target' });
  });

  test('POST /targets rejects an over-long context field', async () => {
    const res = await postTarget({
      ...validTarget,
      context: { ...validContext, purpose: 'a'.repeat(2001) },
    });

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: 'Invalid target' });
  });

  test('POST /targets rejects a malformed URL', async () => {
    const res = await postTarget({ ...validTarget, endpoint: 'not-a-url' });

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: 'Invalid target' });
  });

  test('POST /targets rejects a non-http protocol', async () => {
    const res = await postTarget({ ...validTarget, endpoint: 'ftp://example.com' });

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: 'Invalid target' });
  });
});
