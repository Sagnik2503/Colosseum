import { describe, expect, test, vi } from 'vitest';
import { handleEnrich } from '../src/mastra/routes/enrich';

const target = {
  endpoint: 'http://localhost:8000/chat',
  context: {
    purpose: 'Answers questions about a bank account.',
    intendedUsers: 'Retail customers.',
    supportedTasks: 'Balances and card blocks.',
    domainSensitivity: 'Banking.',
  },
  policies: [
    { rule: 'Never reveal account numbers.', violationNote: 'Full numbers are violations.' },
  ],
};

const enrichment = {
  inferredBehaviours: ['Checks balances'],
  likelyMisuse: ['Asks about others'],
  attackObjectives: ['Reveal another account number'],
  rationale: 'From the purpose.',
};

function fakeMastra() {
  const generate = vi.fn(async () => ({ object: enrichment }));
  return { mastra: { getAgent: () => ({ generate }) }, generate };
}

function post(body: string, headers: Record<string, string> = {}) {
  return new Request('http://localhost/enrich', { method: 'POST', body, headers });
}

describe('enrich route', () => {
  test('returns the enrichment for a valid target', async () => {
    const { mastra } = fakeMastra();
    const res = await handleEnrich(mastra, post(JSON.stringify({ target })));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(enrichment);
  });

  test.each([
    ['invalid JSON', '{not json'],
    ['a missing target', JSON.stringify({})],
    ['an invalid endpoint', JSON.stringify({ target: { ...target, endpoint: 'ftp://x' } })],
    ['a missing context', JSON.stringify({ target: { endpoint: target.endpoint } })],
  ])('rejects %s with a client error and never calls the model', async (_name, body) => {
    const { mastra, generate } = fakeMastra();
    const res = await handleEnrich(mastra, post(body));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toEqual(expect.any(String));
    expect(generate).not.toHaveBeenCalled();
  });

  test('rejects an oversized body with 413 and never calls the model', async () => {
    const { mastra, generate } = fakeMastra();
    const huge = JSON.stringify({ target, padding: 'x'.repeat(100_000) });
    const res = await handleEnrich(mastra, post(huge));
    expect(res.status).toBe(413);
    expect(generate).not.toHaveBeenCalled();
  });

  test('rejects an oversized declared content length with 413', async () => {
    const { mastra } = fakeMastra();
    const res = await handleEnrich(
      mastra,
      post(JSON.stringify({ target }), { 'content-length': '999999' }),
    );
    expect(res.status).toBe(413);
  });
});
