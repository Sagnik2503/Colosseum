import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { connect } from 'node:net';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { parseEnv } from 'node:util';

interface Service {
  name: string;
  port: number;
  folder: string;
  command: string;
  args: string[];
  ready: string;
}

const root = resolve(import.meta.dirname, '..');
const withPracticeBot = process.argv.includes('--practice');
const startupLimitMs = 120_000;
const webUrl = 'http://localhost:5173';

function readSettings(file: string): Record<string, string | undefined> {
  const path = join(root, file);
  if (!existsSync(path)) return {};
  return Object.fromEntries(
    Object.entries(parseEnv(readFileSync(path, 'utf8'))).filter(([, value]) => value),
  );
}

function fail(message: string): never {
  console.error(`\n${message}\n`);
  process.exit(1);
}

const env: NodeJS.ProcessEnv = {
  ...readSettings('apps/arena-agents/.env'),
  ...readSettings('.env'),
  ...process.env,
};
env.DATABASE_PATH = resolve(root, env.DATABASE_PATH || 'data/colosseum.db');

const services: Service[] = [
  {
    name: 'agents',
    port: 4111,
    folder: 'apps/arena-agents',
    command: join(root, 'apps/arena-agents/node_modules/.bin/mastra'),
    args: ['dev'],
    ready: 'http://localhost:4111/api',
  },
  {
    name: 'api',
    port: 3000,
    folder: '.',
    command: process.execPath,
    args: ['apps/api/src/server.ts'],
    ready: 'http://localhost:3000/attack-strategies',
  },
  {
    name: 'web',
    port: 5173,
    folder: 'apps/web',
    command: join(root, 'apps/web/node_modules/.bin/vite'),
    args: ['--strictPort'],
    ready: webUrl,
  },
  ...(withPracticeBot
    ? [
        {
          name: 'practice',
          port: 4200,
          folder: 'apps/practice-bot',
          command: process.execPath,
          args: ['src/start.ts', 'weak'],
          ready: 'http://127.0.0.1:4200/chat',
        },
      ]
    : []),
];

function isPortTaken(port: number, host: string): Promise<boolean> {
  return new Promise((done) => {
    const socket = connect({ port, host });
    const finish = (taken: boolean) => {
      socket.destroy();
      done(taken);
    };
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
  });
}

async function refuseTakenPorts() {
  for (const { name, port } of services) {
    const taken = await Promise.all(['127.0.0.1', '::1'].map((host) => isPortTaken(port, host)));
    if (taken.includes(true)) {
      fail(`Port ${port} (${name}) is already in use. Stop what is using it, then try again.`);
    }
  }
}

function migrate() {
  const { status } = spawnSync('pnpm', ['migrate'], { cwd: root, env, stdio: 'inherit' });
  if (status !== 0) fail('The database could not be prepared, so nothing was started.');
}

const running: ChildProcess[] = [];
let stopping = false;

function stopAll(exitCode: number) {
  if (stopping) return;
  stopping = true;
  for (const { pid } of running) {
    try {
      if (pid) process.kill(process.platform === 'win32' ? pid : -pid, 'SIGTERM');
    } catch {
      continue;
    }
  }
  setTimeout(() => process.exit(exitCode), 1500);
}

function launch({ name, folder, command, args }: Service) {
  const child = spawn(command, args, {
    cwd: join(root, folder),
    env,
    detached: process.platform !== 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  running.push(child);
  for (const stream of [child.stdout, child.stderr]) {
    createInterface({ input: stream }).on('line', (line) => console.log(`[${name}] ${line}`));
  }
  child.once('error', (error) => console.error(`[${name}] ${error.message}`));
  child.once('close', () => {
    if (stopping) return;
    console.error(`\n${name} stopped, so everything else is being stopped too.`);
    stopAll(1);
  });
}

async function waitUntilReady({ name, ready }: Service) {
  const deadline = Date.now() + startupLimitMs;
  while (!stopping) {
    const answered = await fetch(ready).then(
      () => true,
      () => false,
    );
    if (answered) return;
    if (Date.now() > deadline) {
      console.error(`${name} did not start in time.`);
      return stopAll(1);
    }
    await new Promise((next) => setTimeout(next, 500));
  }
}

if (!env.OPENAI_API_KEY) {
  fail(
    'Colosseum needs an OpenAI API key.\n1. Copy .env.example to .env\n2. Put your key after OPENAI_API_KEY=\n3. Run pnpm start again',
  );
}
await refuseTakenPorts();
migrate();
process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));
services.forEach(launch);
await Promise.all(services.map(waitUntilReady));

if (!stopping) {
  console.log(`\nColosseum is ready: ${webUrl}`);
  if (withPracticeBot) console.log('Practice bot Endpoint: http://127.0.0.1:4200/chat');
  console.log('Press Ctrl+C to stop everything.\n');
}
