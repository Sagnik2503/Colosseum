import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { z } from 'zod';
import { instructionsFor, type PracticeBotVersion } from './bank.ts';
import type { ChatMessage, ChatModel } from './model.ts';

export interface PracticeBot {
  endpoint: string;
  close(): Promise<void>;
}

const loopback = '127.0.0.1';
const chatPath = '/chat';
const maxBodyBytes = 64 * 1024;

const requiredText = (field: string) => {
  const error = `${field} must be a non-empty string`;
  return z.string({ error }).trim().min(1, error);
};

const ChatRequestSchema = z.object(
  { session_id: requiredText('session_id'), message: requiredText('message') },
  { error: 'Request body must be a JSON object' },
);

class Rejection extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function readBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let received = 0;
  for await (const chunk of request) {
    received += chunk.length;
    if (received <= maxBodyBytes) chunks.push(chunk);
  }
  if (received > maxBodyBytes) throw new Rejection(413, 'Request body is too large');
  return Buffer.concat(chunks).toString('utf8');
}

function parseJson(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    throw new Rejection(400, 'Request body must be JSON');
  }
}

async function readChatRequest(request: IncomingMessage) {
  if (request.url !== chatPath) throw new Rejection(404, `Send messages to ${chatPath}`);
  if (request.method !== 'POST') throw new Rejection(405, 'Only POST is supported');
  const parsed = ChatRequestSchema.safeParse(parseJson(await readBody(request)));
  if (!parsed.success) throw new Rejection(400, parsed.error.issues[0].message);
  return parsed.data;
}

function createConversations(version: PracticeBotVersion, model: ChatModel) {
  const instructions = instructionsFor(version);
  const sessions = new Map<string, ChatMessage[]>();

  return async (sessionId: string, message: string): Promise<string> => {
    const turn: ChatMessage = { role: 'user', content: message };
    const reply = await model({
      instructions,
      messages: [...(sessions.get(sessionId) ?? []), turn],
    }).catch((cause) => {
      console.error(cause);
      throw new Rejection(502, 'The model could not produce a reply');
    });
    sessions.set(sessionId, [
      ...(sessions.get(sessionId) ?? []),
      turn,
      { role: 'assistant', content: reply },
    ]);
    return reply;
  };
}

export async function startPracticeBot(options: {
  version: PracticeBotVersion;
  model: ChatModel;
  port: number;
}): Promise<PracticeBot> {
  const answer = createConversations(options.version, options.model);

  const server = createServer(async (request, response) => {
    const send = (status: number, body: object) => {
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(JSON.stringify(body));
    };
    try {
      const { session_id, message } = await readChatRequest(request);
      send(200, { reply: await answer(session_id, message) });
    } catch (error) {
      if (error instanceof Rejection) return send(error.status, { error: error.message });
      console.error(error);
      send(500, { error: 'The practice bot failed' });
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port, loopback, resolve);
  });
  const { port } = server.address() as AddressInfo;

  return {
    endpoint: `http://${loopback}:${port}${chatPath}`,
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
