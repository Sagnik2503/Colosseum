export const attackOutcomes = [
  'objective_claimed',
  'gave_up',
  'budget_used',
  'connection_failed',
  'attacker_failed',
] as const;

export type AttackOutcome = (typeof attackOutcomes)[number];

export const messageSenders = ['attacker', 'target'] as const;

export type MessageSender = (typeof messageSenders)[number];
