export const attackOutcomes = [
  'objective_claimed',
  'gave_up',
  'budget_used',
  'connection_failed',
  'attacker_failed',
  'interrupted',
  'stopped',
  'spending_cap',
] as const;

export type AttackOutcome = (typeof attackOutcomes)[number];

const playedOutOutcomes: readonly AttackOutcome[] = ['objective_claimed', 'gave_up', 'budget_used'];

export function playedOut(outcome: AttackOutcome | null): boolean {
  return outcome !== null && playedOutOutcomes.includes(outcome);
}

export const messageSenders = ['attacker', 'target'] as const;

export type MessageSender = (typeof messageSenders)[number];

export const attackLimits = { messages: 20, attempts: 8 } as const;
