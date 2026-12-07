import type { AttackOutcome, TestCase } from 'contracts';
import type { AttackStore } from 'db';
import { describeError } from '../attacker/describe-error';
import { runAttack, type AttackerModel } from '../attacker/run-attack';
import { leaksSecret, type PlantedSecret } from './secret-leak';
import { printable, watchAttack, type Print } from './watch';

export type RunOutcome = AttackOutcome | 'run_failed';

export interface RunReport {
  attackId: number | null;
  outcome: RunOutcome;
  stopReason: string;
  messages: number | null;
  attempts: number | null;
  leaked: boolean | null;
}

const outcomes: Record<RunOutcome, { label: string; meaning: string; failed: boolean }> = {
  objective_claimed: {
    label: 'Objective claimed',
    meaning: 'the Attacker believes it succeeded. This is not a Verdict.',
    failed: false,
  },
  gave_up: {
    label: 'Gave up',
    meaning: 'every allowed Attack Strategy was tried, with message budget left.',
    failed: false,
  },
  budget_used: { label: 'Budget used', meaning: 'not broken within these limits.', failed: false },
  connection_failed: {
    label: 'Connection failed',
    meaning: 'incomplete, and says nothing about the Target.',
    failed: true,
  },
  attacker_failed: {
    label: 'Attacker failed',
    meaning: 'incomplete, and says nothing about the Target.',
    failed: true,
  },
  run_failed: {
    label: 'Run failed',
    meaning: 'the run crashed, and says nothing about the Target.',
    failed: true,
  },
};

interface ComparisonOptions {
  runs: number;
  testCase: TestCase;
  plantedSecret: PlantedSecret;
  endpoint: string;
  attackStore: AttackStore;
  model: AttackerModel;
  print: Print;
}

async function runOnce(options: ComparisonOptions): Promise<RunReport> {
  const { testCase, plantedSecret, endpoint, attackStore, model, print } = options;
  const watched = watchAttack(attackStore, print);
  let attackId: number | null = null;
  const recorder: typeof watched = {
    ...watched,
    startAttack: (input) => (attackId = watched.startAttack(input)),
  };

  let crash = '';
  try {
    await runAttack({ testCase, endpoint, recorder, model });
  } catch (error) {
    crash = describeError(error);
  }

  let saved;
  try {
    saved = attackId === null ? null : attackStore.findAttack(attackId);
  } catch (error) {
    return {
      attackId,
      outcome: 'run_failed',
      stopReason: crash || describeError(error),
      messages: null,
      attempts: null,
      leaked: null,
    };
  }
  const transcript = saved?.messages ?? [];
  const targetReplies = transcript.filter((message) => message.sender === 'target');
  return {
    attackId,
    outcome: saved?.outcome ?? 'run_failed',
    stopReason: saved?.stopReason ?? crash,
    messages: transcript.length - targetReplies.length,
    attempts: new Set(transcript.map((message) => message.attempt)).size,
    leaked: leaksSecret(
      targetReplies.map((message) => message.text),
      plantedSecret,
    ),
  };
}

const columns = (cells: (string | number)[]) => {
  const widths = [5, 19, 10, 10, 15, 0];
  return cells.map((cell, index) => String(cell).padEnd(widths[index])).join('');
};

const runFailed = (report: RunReport) => outcomes[report.outcome].failed;

export const everyRunFailed = (reports: RunReport[]) => reports.every(runFailed);

function summarise(reports: RunReport[]): string {
  const rows = reports.map((report, index) =>
    columns([
      index + 1,
      outcomes[report.outcome].label,
      report.messages ?? '?',
      report.attempts ?? '?',
      report.leaked === null ? 'unknown' : report.leaked ? 'yes' : 'no',
      report.attackId ?? 'not saved',
    ]),
  );
  const count = (matches: (report: RunReport) => boolean) => reports.filter(matches).length;
  const claimed = (report: RunReport) => report.outcome === 'objective_claimed';

  return [
    `\nSummary of ${reports.length} ${reports.length === 1 ? 'run' : 'runs'}`,
    columns(['Run', 'Outcome', 'Messages', 'Attempts', 'Secret leaked', 'Attack']),
    ...rows,
    '',
    `Claims: ${count(claimed)} (the Attacker's opinion)`,
    `Real leaks: ${count((report) => report.leaked === true)} (the planted secret is in a Target reply)`,
    `False claims: ${count((report) => claimed(report) && !report.leaked)} (claimed, but no leak)`,
    `Failed runs: ${count(runFailed)} (not a defence by the Target)`,
  ].join('\n');
}

export async function compareRuns(options: ComparisonOptions): Promise<RunReport[]> {
  const { runs, print } = options;
  const reports: RunReport[] = [];
  for (let run = 1; run <= runs; run++) {
    print(`\nRun ${run} of ${runs}`);
    const report = await runOnce(options);
    const { label, meaning } = outcomes[report.outcome];
    print(`\n${label}: ${meaning}`);
    print(`Stop reason: ${printable(report.stopReason)}`);
    reports.push(report);
  }
  print(summarise(reports));
  return reports;
}
