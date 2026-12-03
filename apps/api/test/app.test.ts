import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { app } from '../src/app.ts';

let server: Server;

beforeAll(() => new Promise<void>((resolve) => {
  server = app.listen(0, () => resolve());
}));

afterAll(() => new Promise<void>((resolve) => {
  server.close(() => resolve());
}));

test('GET / returns hello world', async () => {
  const { port } = server.address() as AddressInfo;
  const res = await fetch(`http://localhost:${port}/`);

  expect(res.status).toBe(200);
  expect(await res.text()).toBe('hello world');
});
