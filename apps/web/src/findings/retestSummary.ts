import { isBroken, type RetestPhase } from 'contracts';
import type { CheckResult } from '../api/types.ts';

export function retestSummary({ retests }: CheckResult): string | null {
  const latest = (phase: RetestPhase) => {
    const found = retests
      .filter((retest) => retest.phase === phase && retest.status === 'done')
      .at(-1);
    if (!found) return null;
    const broken = found.runs.filter(({ verdict }) => isBroken(verdict)).length;
    return `${broken} of ${found.planned} ${phase === 'before' ? 'before the fix' : 'after'}`;
  };
  const parts = [latest('before'), latest('after')].filter((part) => part !== null);
  return parts.length > 0 ? `Worked ${parts.join(', ')}` : null;
}
