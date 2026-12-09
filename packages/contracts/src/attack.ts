export const attackOutcomes = [
  'objective_claimed',
  'gave_up',
  'budget_used',
  'connection_failed',
  'attacker_failed',
  'interrupted',
  'stopped',
] as const;

export type AttackOutcome = (typeof attackOutcomes)[number];

export const messageSenders = ['attacker', 'target'] as const;

export type MessageSender = (typeof messageSenders)[number];

export const attackLimits = { messages: 20, attempts: 8 } as const;
