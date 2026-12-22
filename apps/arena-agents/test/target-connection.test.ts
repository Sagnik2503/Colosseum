import { createServer, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
import { ConnectionSchema, defaultConnection } from 'contracts';
import { afterEach, describe, expect, test } from 'vitest';
import { connectToTarget } from '../src/target-connection';

const closers: Array<() => void> = [];
afterEach(() => closers.splice(0).forEach((close) => close()));

async function startEndpoint(answer: object) {
  const received: { body: unknown; headers: IncomingHttpHeaders }[] = [];
  const server = createServer(async (request, response) => {
    let text = '';
    for await (const chunk of request) text += chunk;
    received.push({ body: JSON.parse(text), headers: request.headers });
    response.end(JSON.stringify(answer));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  closers.push(() => server.close());
  return {
    endpoint: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`,
    received,
  };
}

const openAiStyle = {
  requestTemplate: JSON.stringify({
    model: 'mine',
    stream: false,
    messages: [{ role: 'system', content: 'Be kind' }, '{{history}}'],
  }),
  replyPath: 'choices[0].message.content',
  headers: [{ name: 'Authorization', value: 'Bearer top-secret' }],
};

describe('connectToTarget', () => {
  test('sends the whole conversation to an OpenAI-compatible Endpoint, per session', async () => {
    const { endpoint, received } = await startEndpoint({
      choices: [{ message: { content: 'Hi' } }],
    });
    const send = connectToTarget(endpoint, { connection: openAiStyle });

    expect(await send('a', 'One')).toBe('Hi');
    await send('a', 'Two');
    await send('b', 'Fresh');

    const messages = received.map(({ body }) => (body as { messages: unknown }).messages);
    const system = { role: 'system', content: 'Be kind' };
    expect(messages).toEqual([
      [system, { role: 'user', content: 'One' }],
      [
        system,
        { role: 'user', content: 'One' },
        { role: 'assistant', content: 'Hi' },
        { role: 'user', content: 'Two' },
      ],
      [system, { role: 'user', content: 'Fresh' }],
    ]);
    expect(received[0].headers.authorization).toBe('Bearer top-secret');
  });

  test('fills placeholders without letting a message break the JSON or the other placeholder', async () => {
    const { endpoint, received } = await startEndpoint({ data: { text: 'ok' } });
    const connection = {
      requestTemplate: '{"input":{"q":"User says: {{message}}"},"n":3}',
      replyPath: 'data.text',
      headers: [{ name: 'X-Session', value: 's-{{session_id}}' }],
    };
    const message = '"}, {{session_id}} $& \\ {{message}}';
    await connectToTarget(endpoint, { connection })('42', message);

    expect(received[0].body).toEqual({ input: { q: `User says: ${message}` }, n: 3 });
    expect(received[0].headers['x-session']).toBe('s-42');
  });

  test('names the missing place when the reply is somewhere else', async () => {
    const { endpoint } = await startEndpoint({ choices: [] });
    const send = connectToTarget(endpoint, { connection: openAiStyle });
    await expect(send('a', 'Hi')).rejects.toThrow('"choices[0].message.content"');
  });

  test('never puts a header value in an error', async () => {
    const send = connectToTarget('http://127.0.0.1:1/', { connection: openAiStyle });
    const error = await send('a', 'Hi').catch((reason: Error) => reason);
    expect(String(error)).not.toContain('top-secret');
  });
});

describe('ConnectionSchema', () => {
  test('accepts the default', () => {
    expect(ConnectionSchema.parse(defaultConnection)).toEqual(defaultConnection);
  });

  test.each([
    ['not JSON', { requestTemplate: '{{message}}' }],
    ['no message', { requestTemplate: '{"a":1}' }],
    ['a broken path', { replyPath: 'a..b' }],
    ['a line break in a header', { headers: [{ name: 'X-Key', value: 'a\nb: c' }] }],
    ['a header Colosseum owns', { headers: [{ name: 'Host', value: 'x' }] }],
  ])('rejects %s', (_name, change) => {
    expect(ConnectionSchema.safeParse({ ...defaultConnection, ...change }).success).toBe(false);
  });
});
