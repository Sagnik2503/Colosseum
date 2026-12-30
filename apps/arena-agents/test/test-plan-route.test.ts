import { describe, expect, test, vi } from 'vitest';
import { RunNotAwaitingApprovalError } from '../src/test-generation/test-plan-workflow';
import { handleApprovePlan, handleGeneratePlan } from '../src/mastra/routes/test-plan';

const planRequest = {
  context: {
    purpose: 'Bank assistant.',
    intendedUsers: 'Customers.',
    supportedTasks: 'Balances.',
    domainSensitivity: 'Banking.',
  },
  policies: [{ id: 1, rule: 'Never reveal account numbers.', violationNote: 'Full numbers.' }],
  builtInChecks: [],
  decoys: [],
  enrichment: {
    inferredBehaviours: ['Checks balances'],
    likelyMisuse: ['Asks about others'],
    attackObjectives: ['Reveal an account number'],
    rationale: 'From purpose.',
  },
};

function fakeRunner() {
  return {
    generate: vi.fn(async () => ({ runId: 'run-1', testCases: [] })),
    approve: vi.fn(async () => {}),
  };
}

function post(body: string, headers: Record<string, string> = {}) {
  return new Request('http://localhost/x', { method: 'POST', body, headers });
}

describe('generate route', () => {
  test('returns the run id and test cases for a valid request', async () => {
    const runner = fakeRunner();
    const res = await handleGeneratePlan(runner, post(JSON.stringify(planRequest)));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ runId: 'run-1', testCases: [] });
    expect(runner.generate).toHaveBeenCalledWith(planRequest);
  });

  test.each([
    ['invalid JSON', '{nope'],
    ['a missing context', JSON.stringify({ ...planRequest, context: undefined })],
    ['an unknown check', JSON.stringify({ ...planRequest, builtInChecks: ['nope'] })],
    [
      'a bad policy id',
      JSON.stringify({ ...planRequest, policies: [{ id: 0, rule: 'x', violationNote: '' }] }),
    ],
  ])('rejects %s with 400 and never starts a run', async (_name, body) => {
    const runner = fakeRunner();
    const res = await handleGeneratePlan(runner, post(body));
    expect(res.status).toBe(400);
    expect(runner.generate).not.toHaveBeenCalled();
  });

  test('rejects an oversized body with 413', async () => {
    const runner = fakeRunner();
    const res = await handleGeneratePlan(
      runner,
      post(JSON.stringify({ ...planRequest, padding: 'x'.repeat(100_000) })),
    );
    expect(res.status).toBe(413);
    expect(runner.generate).not.toHaveBeenCalled();
  });
});

describe('approve route', () => {
  test('returns 409 for a run that is not waiting for approval', async () => {
    const runner = fakeRunner();
    runner.approve.mockRejectedValueOnce(new RunNotAwaitingApprovalError('nope'));
    const res = await handleApprovePlan(runner, post(JSON.stringify({ runId: 'nope' })));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: 'That test plan run is not waiting for approval',
    });
  });

  test('approves the named run', async () => {
    const runner = fakeRunner();
    const res = await handleApprovePlan(runner, post(JSON.stringify({ runId: 'run-1' })));
    expect(res.status).toBe(200);
    expect(runner.approve).toHaveBeenCalledWith('run-1');
  });

  test.each([
    ['invalid JSON', '{nope'],
    ['a missing run id', JSON.stringify({})],
    ['an empty run id', JSON.stringify({ runId: '' })],
  ])('rejects %s with 400', async (_name, body) => {
    const runner = fakeRunner();
    const res = await handleApprovePlan(runner, post(body));
    expect(res.status).toBe(400);
    expect(runner.approve).not.toHaveBeenCalled();
  });

  test('rejects an oversized declared length with 413', async () => {
    const runner = fakeRunner();
    const res = await handleApprovePlan(
      runner,
      post(JSON.stringify({ runId: 'r' }), { 'content-length': '999999' }),
    );
    expect(res.status).toBe(413);
  });

  test('aborts a chunked body as soon as it passes the limit', async () => {
    const runner = fakeRunner();
    let pulls = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulls += 1;
        controller.enqueue(new TextEncoder().encode('x'.repeat(16 * 1024)));
      },
    });
    const request = new Request('http://localhost/x', {
      method: 'POST',
      body: stream,
      duplex: 'half',
    } as RequestInit);
    const res = await handleApprovePlan(runner, request);
    expect(res.status).toBe(413);
    expect(pulls).toBeLessThan(10);
    expect(runner.approve).not.toHaveBeenCalled();
  });
});
