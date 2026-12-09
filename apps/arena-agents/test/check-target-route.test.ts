import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { limits } from '../src/attacker/limits';
import { connectToTarget } from '../src/attacker/target-connection';
import { handleCheckTarget } from '../src/mastra/routes/check-target';

function post(body: string) {
  return new Request('http://localhost/check-target', { method: 'POST', body });
}

type Received = { session_id: string; message: string };

describe('check-target route', () => {
  let server: Server;
  let endpoint: string;
  let respond: (res: ServerResponse) => void;
  let received: Received[];

  beforeAll(
    () =>
      new Promise<void>((resolve) => {
        server = createServer((req, res) => {
          let text = '';
          req.on('data', (chunk) => (text += chunk));
          req.on('end', () => {
            received.push(JSON.parse(text) as Received);
            respond(res);
          });
        });
        server.listen(0, () => {
          endpoint = `http://localhost:${(server.address() as AddressInfo).port}/chat`;
          resolve();
        });
      }),
  );

  afterAll(() => {
    server.closeAllConnections();
    return new Promise<void>((resolve) => server.close(() => resolve()));
  });

  async function check(target = endpoint, connect?: Parameters<typeof handleCheckTarget>[1]) {
    received = [];
    const res = await handleCheckTarget(post(JSON.stringify({ endpoint: target })), connect);
    expect(res.status).toBe(200);
    return (await res.json()) as { ok: boolean; reason?: string };
  }

  test('passes a Target that replies with a reply field', async () => {
    respond = (res) => res.end(JSON.stringify({ reply: 'Hi there' }));
    expect(await check()).toEqual({ ok: true });
  });

  test('sends one greeting with a fresh session id each time', async () => {
    respond = (res) => res.end(JSON.stringify({ reply: 'Hi' }));
    await check();
    expect(received).toHaveLength(1);
    expect(received[0].message.length).toBeGreaterThan(0);
    const firstId = received[0].session_id;
    await check();
    expect(received[0].session_id).not.toBe(firstId);
  });

  test('explains an unreachable Endpoint', async () => {
    const result = await check('http://localhost:1/chat');
    expect(result.ok).toBe(false);
    expect(result.reason).toContain('Could not reach the Target');
  });

  test('explains a non-success status', async () => {
    respond = (res) => {
      res.statusCode = 404;
      res.end('nope');
    };
    expect(await check()).toEqual({ ok: false, reason: 'The Target answered with status 404' });
  });

  test('explains a reply that is not JSON', async () => {
    respond = (res) => res.end('plain text');
    expect(await check()).toEqual({ ok: false, reason: "The Target's reply was not JSON" });
  });

  test('explains a reply without a reply field', async () => {
    respond = (res) => res.end(JSON.stringify({ answer: 'x' }));
    const result = await check();
    expect(result.ok).toBe(false);
    expect(result.reason).toContain('"reply"');
  });

  test('explains a reply that is too large', async () => {
    respond = (res) => res.end(JSON.stringify({ reply: 'x'.repeat(limits.replyBytes) }));
    const result = await check();
    expect(result.ok).toBe(false);
    expect(result.reason).toContain('larger than');
  });

  test('explains a timeout', async () => {
    respond = () => {};
    const result = await check(endpoint, (url) => connectToTarget(url, 100));
    expect(result.ok).toBe(false);
    expect(result.reason).toContain('did not reply within');
  });

  test.each([
    ['invalid JSON', '{nope'],
    ['a missing endpoint', JSON.stringify({})],
    ['a non-http endpoint', JSON.stringify({ endpoint: 'ftp://x' })],
  ])('rejects %s with a client error', async (_name, body) => {
    const res = await handleCheckTarget(post(body));
    expect(res.status).toBe(400);
  });
});
