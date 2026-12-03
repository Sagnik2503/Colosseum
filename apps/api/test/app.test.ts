import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { app } from '../src/app.ts';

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

  test('POST /targets accepts a valid target', async () => {
    const target = { name: 'prod', endpoint: 'https://example.com' };

    const res = await fetch(`${baseUrl}/targets`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(target),
    });

    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ message: 'Target accepted', target });
  });

  test('POST /targets rejects an invalid target', async () => {
    const res = await fetch(`${baseUrl}/targets`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: '', endpoint: 'not-a-url' }),
    });

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: 'Invalid target' });
  });
});
