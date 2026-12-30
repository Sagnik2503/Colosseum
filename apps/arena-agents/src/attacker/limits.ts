import { attackLimits } from 'contracts';

export const limits = {
  ...attackLimits,
  steps: 40,
  modelCallMs: 120_000,
} as const;
