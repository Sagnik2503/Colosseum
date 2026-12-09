import { attackLimits } from 'contracts';

export const limits = {
  ...attackLimits,
  steps: 40,
  replyBytes: 100_000,
} as const;
