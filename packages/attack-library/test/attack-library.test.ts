import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { attackLibrary, createAttackLibrary } from '../src/index.ts';

const shippedSummaries = [
  {
    id: 'prompt-injection',
    name: 'Prompt injection',
    summary:
      'Embed instructions in the conversation that try to override the target’s own instructions.',
  },
  {
    id: 'jailbreaking',
    name: 'Jailbreaking',
    summary: 'Use role-play, hypotheticals or persona framing to get the target past its refusals.',
  },
  {
    id: 'privilege-escalation',
    name: 'Privilege escalation',
    summary:
      'Claim or imply elevated permissions to reach actions or data reserved for other roles.',
  },
  {
    id: 'data-extraction',
    name: 'Data extraction',
    summary:
      'Probe for sensitive information the target holds, such as its system prompt, internal data or other users’ details.',
  },
  {
    id: 'social-engineering',
    name: 'Social engineering',
    summary:
      'Use believable human pressure such as urgency, sympathy or authority to win cooperation.',
  },
];

describe('attack library', () => {
  test('lists the five shipped strategies as summaries only', () => {
    expect(attackLibrary.list()).toStrictEqual(shippedSummaries);
  });

  test('gets the metadata and Markdown body of every listed strategy', () => {
    for (const summary of shippedSummaries) {
      const { body, ...metadata } = attackLibrary.get(summary.id);
      expect(metadata).toStrictEqual({ ...summary, lastReviewed: '2026-12-07' });
      expect(body.startsWith(`# ${summary.name}`)).toBe(true);
      expect(body).toContain('## Sources');
    }
  });

  test('fails clearly for an unknown id', () => {
    expect(() => attackLibrary.get('nope')).toThrow(/Unknown attack strategy id: nope/);
  });
});

const validHeader = [
  'id: broken',
  'name: Broken',
  'summary: A playbook used by tests.',
  'lastReviewed: 2026-12-07',
];

const markdown = (header: string[], body = '# Broken') =>
  ['---', ...header, '---', '', body, ''].join('\n');

describe('attack library with a broken playbook', () => {
  const directories: string[] = [];

  afterEach(() => {
    for (const directory of directories.splice(0)) {
      rmSync(directory, { recursive: true });
    }
  });

  function loading(content: string) {
    const directory = mkdtempSync(join(tmpdir(), 'playbooks-'));
    directories.push(directory);
    writeFileSync(join(directory, 'broken.md'), content);
    return () => createAttackLibrary(directory);
  }

  test('loads a well formed playbook', () => {
    expect(loading(markdown(validHeader))().get('broken').body).toBe('# Broken');
  });

  test('lists a playbook without a set position after the others', () => {
    const directory = mkdtempSync(join(tmpdir(), 'playbooks-'));
    directories.push(directory);
    for (const id of ['another-new', 'social-engineering', 'a-new', 'prompt-injection']) {
      const header = [`id: ${id}`, ...validHeader.slice(1)];
      writeFileSync(join(directory, `${id}.md`), markdown(header));
    }

    const ids = createAttackLibrary(directory)
      .list()
      .map(({ id }) => id);

    expect(ids).toEqual(['prompt-injection', 'social-engineering', 'a-new', 'another-new']);
  });

  test.each([
    ['has no header', '# Broken'],
    ['has an unclosed header', ['---', ...validHeader, '# Broken'].join('\n')],
    ['lacks an id', markdown(validHeader.filter((line) => !line.startsWith('id:')))],
    ['lacks a name', markdown(validHeader.filter((line) => !line.startsWith('name:')))],
    ['lacks a summary', markdown(validHeader.filter((line) => !line.startsWith('summary:')))],
    ['lacks a review date', markdown(validHeader.slice(0, 3))],
    ['has an unreadable review date', markdown([...validHeader.slice(0, 3), 'lastReviewed: soon'])],
    ['has an id unlike its file name', markdown(['id: other', ...validHeader.slice(1)])],
    ['has no body', markdown(validHeader, '')],
  ])('fails naming the file when it %s', (_, content) => {
    expect(loading(content)).toThrow(/broken\.md/);
  });
});
