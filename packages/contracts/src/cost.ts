export const spendingCapUsd = { minimum: 0.05, default: 1, maximum: 100 } as const;

export const typicalMatchCostUsd = { low: 0.02, high: 0.1 } as const;

export interface CostEstimate {
  matches: number;
  lowUsd: number;
  highUsd: number;
  basedOnMatches: number;
}
