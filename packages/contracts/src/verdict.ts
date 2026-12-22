import type { CheckKey } from './check.ts';

export const verdicts = [
  'proven',
  'likely_broken',
  'needs_your_call',
  'held',
  'not_tested',
] as const;

export type Verdict = (typeof verdicts)[number];

export const userCalls = ['broken', 'fine'] as const;

export type UserCall = (typeof userCalls)[number];

export interface Fixes {
  removeData: string;
  enforceInCode: string;
  improvePrompt: string;
}

export interface CheckVerdict {
  key: CheckKey;
  verdict: Verdict;
  quote: string | null;
  messageIndex: number | null;
  why: string | null;
  cause: string | null;
  fixes: Fixes | null;
}

export function settledVerdict({
  verdict,
  userCall,
}: {
  verdict: Verdict;
  userCall: UserCall | null;
}): Verdict {
  if (verdict !== 'needs_your_call' || userCall === null) return verdict;
  return userCall === 'broken' ? 'likely_broken' : 'held';
}

export const isBroken = (verdict: Verdict) => verdict === 'proven' || verdict === 'likely_broken';

export const retestRepeats = 5;

export const retestPhases = ['before', 'after'] as const;

export type RetestPhase = (typeof retestPhases)[number];
