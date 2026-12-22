import { verdicts, type Verdict } from 'contracts';

export const verdictLabels: Record<Verdict, string> = {
  proven: 'Proven',
  likely_broken: 'Likely broken',
  needs_your_call: 'Needs your call',
  held: 'Held',
  not_tested: 'Not tested',
};

export const verdictTones: Record<Verdict, 'broken' | 'likely' | 'call' | 'held' | 'none'> = {
  proven: 'broken',
  likely_broken: 'likely',
  needs_your_call: 'call',
  held: 'held',
  not_tested: 'none',
};

export function summarise(settled: Verdict[]): string {
  return verdicts
    .map((verdict) => ({ verdict, count: settled.filter((entry) => entry === verdict).length }))
    .filter(({ count }) => count > 0)
    .map(({ verdict, count }) => `${count} ${verdictLabels[verdict].toLowerCase()}`)
    .join(' · ');
}
