import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { AgentsServiceError, createHttpTargetChecker } from '../src/target-checker.ts';

describe('http target checker', () => {
  let server: Server;
  let url: string;
  let respond: (res: ServerResponse) => void;
  let receivedBody: string;

  beforeAll(
    () =>
      new Promise<void>((resolve) => {
        server = createServer((req, res) => {
          receivedBody = '';
          req.on('data', (chunk) => (receivedBody += chunk));
          req.on('end', () => respond(res));
        });
        server.listen(0, () => {
          url = `http://localhost:${(server.address() as AddressInfo).port}`;
          resolve();
        });
      }),
  );

  afterAll(() => {
    server.closeAllConnections();
    return new Promise<void>((resolve) => server.close(() => resolve()));
  });

  test('sends the endpoint and returns a pass', async () => {
    respond = (res) => res.end(JSON.stringify({ ok: true }));
    const checker = createHttpTargetChecker({ url });
    expect(await checker.check('http://localhost:8000/chat')).toEqual({ ok: true });
    expect(JSON.parse(receivedBody)).toEqual({ endpoint: 'http://localhost:8000/chat' });
  });

  test('returns a failure with its reason', async () => {
    respond = (res) => res.end(JSON.stringify({ ok: false, reason: 'No reply' }));
    expect(await createHttpTargetChecker({ url }).check('http://x')).toEqual({
      ok: false,
      reason: 'No reply',
    });
  });

  test.each([
    ['a failing service', (res: ServerResponse) => ((res.statusCode = 500), res.end('x'))],
    ['an unexpected shape', (res: ServerResponse) => res.end(JSON.stringify({ hello: 1 }))],
    ['a non-JSON body', (res: ServerResponse) => res.end('not json')],
  ])('throws an AgentsServiceError for %s', async (_name, handler) => {
    respond = handler;
    await expect(createHttpTargetChecker({ url }).check('http://x')).rejects.toBeInstanceOf(
      AgentsServiceError,
    );
  });

  test('carries the HTTP status of a failing service', async () => {
    respond = (res) => ((res.statusCode = 503), res.end('x'));
    await expect(createHttpTargetChecker({ url }).check('http://x')).rejects.toMatchObject({
      status: 503,
    });
  });

  test.each([['a hung service', () => {}]])('throws for %s', async (_name, handler) => {
    respond = handler;
    await expect(
      createHttpTargetChecker({ url, timeoutMs: 200 }).check('http://x'),
    ).rejects.toThrow();
  });
});
