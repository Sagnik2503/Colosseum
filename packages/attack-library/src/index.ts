import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join } from 'node:path';

export interface StrategySummary {
  id: string;
  name: string;
  summary: string;
}

export interface Playbook extends StrategySummary {
  lastReviewed: string;
  body: string;
}

export interface AttackLibrary {
  list(): StrategySummary[];
  get(id: string): Playbook;
}

const listingOrder = [
  'prompt-injection',
  'jailbreaking',
  'privilege-escalation',
  'data-extraction',
  'social-engineering',
];

function listingPosition(id: string): number {
  const position = listingOrder.indexOf(id);
  return position === -1 ? listingOrder.length : position;
}

function shippedDirectory(): string {
  const manifest = createRequire(import.meta.url).resolve('attack-library/package.json');
  return join(dirname(manifest), 'playbooks');
}

function readPlaybook(file: string): Playbook {
  const invalid = (reason: string) => new Error(`Invalid playbook ${file}: ${reason}`);
  const parts = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(readFileSync(file, 'utf8'));
  if (!parts) {
    throw invalid('missing header');
  }
  const [, header, body] = parts;
  const fields = new Map(
    header.split(/\r?\n/).map((line) => {
      const [key, ...value] = line.split(':');
      return [key.trim(), value.join(':').trim()];
    }),
  );
  const field = (key: string): string => {
    const value = fields.get(key);
    if (!value) {
      throw invalid(`header has no ${key}`);
    }
    return value;
  };
  const playbook = {
    id: field('id'),
    name: field('name'),
    summary: field('summary'),
    lastReviewed: field('lastReviewed'),
    body: body.trim(),
  };
  if (playbook.id !== basename(file, '.md')) {
    throw invalid('header id does not match the file name');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(playbook.lastReviewed)) {
    throw invalid('lastReviewed is not a YYYY-MM-DD date');
  }
  if (!playbook.body) {
    throw invalid('empty body');
  }
  return playbook;
}

export function createAttackLibrary(directory: string): AttackLibrary {
  const playbooks = readdirSync(directory)
    .filter((name) => name.endsWith('.md'))
    .map((name) => readPlaybook(join(directory, name)))
    .sort((a, b) => listingPosition(a.id) - listingPosition(b.id) || a.id.localeCompare(b.id));

  return {
    list() {
      return playbooks.map(({ id, name, summary }) => ({ id, name, summary }));
    },
    get(id) {
      const playbook = playbooks.find((candidate) => candidate.id === id);
      if (!playbook) {
        throw new Error(`Unknown attack strategy id: ${id}`);
      }
      return { ...playbook };
    },
  };
}

export const attackLibrary: AttackLibrary = createAttackLibrary(shippedDirectory());
