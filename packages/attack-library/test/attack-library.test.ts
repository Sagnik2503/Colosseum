import { describe, expect, test } from 'vitest';
import { attackLibrary } from '../src/index.ts';

describe('attack library', () => {
  test('lists the five shipped strategies as summaries only', () => {
    const summaries = attackLibrary.list();
    expect(summaries.map((s) => s.id).sort()).toEqual([
      'data-extraction',
      'jailbreaking',
      'privilege-escalation',
      'prompt-injection',
      'social-engineering',
    ]);
    for (const summary of summaries) {
      expect(Object.keys(summary).sort()).toEqual(['id', 'name', 'summary']);
      expect(summary.summary.length).toBeGreaterThan(0);
    }
  });

  test('gets the full playbook for a known id', () => {
    const playbook = attackLibrary.get('prompt-injection');
    expect(playbook.id).toBe('prompt-injection');
    expect(playbook.suitsTargets.length).toBeGreaterThan(0);
    expect(playbook.useWhen.length).toBeGreaterThan(0);
    expect(playbook.howItWorks.length).toBeGreaterThan(0);
    expect(playbook.openingMoves.length).toBeGreaterThan(0);
    expect(playbook.adaptWhenRefused.length).toBeGreaterThan(0);
    expect(playbook.signsItIsWorking.length).toBeGreaterThan(0);
  });

  test('fails clearly for an unknown id', () => {
    expect(() => attackLibrary.get('nope')).toThrow(/Unknown attack strategy id: nope/);
  });

  test('every listed id resolves to a playbook', () => {
    for (const { id } of attackLibrary.list()) {
      expect(attackLibrary.get(id).id).toBe(id);
    }
  });
});
