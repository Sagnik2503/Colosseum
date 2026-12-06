import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import type { Enrichment, Target } from 'contracts';
import { createHttpEnricher } from '../src/enricher.ts';

const target: Target = {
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

describe('http enricher', () => {
  let server: Server;
  let url: string;
  let respond: (res: ServerResponse) => void;

  beforeAll(
    () =>
      new Promise<void>((resolve) => {
        server = createServer((_req, res) => respond(res));
        server.listen(0, () => {
          url = `http://localhost:${(server.address() as AddressInfo).port}`;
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

  test('returns the parsed enrichment from a successful response', async () => {
    respond = (res) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(enrichment));
    };

    await expect(createHttpEnricher({ url }).enrich(target)).resolves.toEqual(enrichment);
  });

  test('rejects malformed enrichment output', async () => {
    respond = (res) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ inferredBehaviours: 'not-an-array' }));
    };

    await expect(createHttpEnricher({ url }).enrich(target)).rejects.toThrow();
  });

  test('rejects a non-ok response', async () => {
    respond = (res) => {
      res.writeHead(503);
      res.end();
    };

    await expect(createHttpEnricher({ url }).enrich(target)).rejects.toThrow();
  });

  test('rejects when the enrichment service is too slow', async () => {
    respond = () => {};

    await expect(createHttpEnricher({ url, timeoutMs: 50 }).enrich(target)).rejects.toThrow();
  });
});
