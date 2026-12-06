import type { Playbook, StrategySummary } from './playbook.ts';
import { dataExtraction } from './strategies/data-extraction.ts';
import { jailbreaking } from './strategies/jailbreaking.ts';
import { privilegeEscalation } from './strategies/privilege-escalation.ts';
import { promptInjection } from './strategies/prompt-injection.ts';
import { socialEngineering } from './strategies/social-engineering.ts';

export type { Playbook, StrategySummary } from './playbook.ts';

const playbooks: readonly Playbook[] = [
  promptInjection,
  jailbreaking,
  privilegeEscalation,
  dataExtraction,
  socialEngineering,
];

export interface AttackLibrary {
  list(): StrategySummary[];
  get(id: string): Playbook;
}

export const attackLibrary: AttackLibrary = {
  list() {
    return playbooks.map(({ id, name, summary }) => ({ id, name, summary }));
  },
  get(id) {
    const playbook = playbooks.find((candidate) => candidate.id === id);
    if (!playbook) {
      throw new Error(`Unknown attack strategy id: ${id}`);
    }
    return playbook;
  },
};
