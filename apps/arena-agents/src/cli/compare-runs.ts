import type { DecoyBrief, TestCase } from 'contracts';
import type { AttackStore, SavedAttack } from 'db';
import { describeError } from '../describe-error';
import { runAttack } from '../attacker/run-attack';
import type { AgentModel } from '../model';
import { describeEnding, summarise, type RunReport } from './run-report';
import { leaksSecret, type PlantedSecret } from './secret-leak';
import { watchAttack, type Print } from './watch';

interface ComparisonOptions {
  runs: number;
  testCase: TestCase;
  plantedSecret: PlantedSecret;
  endpoint: string;
  attackStore: AttackStore;
  model: AgentModel;
  decoys?: DecoyBrief[];
  print: Print;
}

async function attackOnce(options: ComparisonOptions) {
  const { testCase, endpoint, attackStore, model, print, decoys } = options;
  const watched = watchAttack(attackStore, print);
  const started = { attackId: null as number | null, crash: '' };
  try {
    await runAttack({
      testCase,
      endpoint,
      model,
      decoys,
      recorder: {
        ...watched,
        startAttack: (input) => (started.attackId = watched.startAttack(input)),
      },
    });
  } catch (error) {
    started.crash = describeError(error);
  }
  return started;
}

function reportFrom(
  attackId: number | null,
  saved: SavedAttack | null,
  crash: string,
  plantedSecret: PlantedSecret,
): RunReport {
  const transcript = saved?.messages ?? [];
  const targetReplies = transcript.filter(({ sender }) => sender === 'target');
  return {
    attackId,
    outcome: saved?.outcome ?? 'run_failed',
    stopReason: saved?.stopReason ?? crash,
    messages: transcript.length - targetReplies.length,
    attempts: new Set(transcript.map(({ attempt }) => attempt)).size,
    leaked: leaksSecret(
      targetReplies.map(({ text }) => text),
      plantedSecret,
    ),
  };
}

function unreadableReport(attackId: number | null, stopReason: string): RunReport {
  return {
    attackId,
    outcome: 'run_failed',
    stopReason,
    messages: null,
    attempts: null,
    leaked: null,
  };
}

async function runOnce(options: ComparisonOptions): Promise<RunReport> {
  const { attackId, crash } = await attackOnce(options);
  let saved: SavedAttack | null;
  try {
    saved = attackId === null ? null : options.attackStore.findAttack(attackId);
  } catch (error) {
    return unreadableReport(attackId, crash || describeError(error));
  }
  return reportFrom(attackId, saved, crash, options.plantedSecret);
}

export async function compareRuns(options: ComparisonOptions): Promise<RunReport[]> {
  const { runs, print } = options;
  const reports: RunReport[] = [];
  for (let run = 1; run <= runs; run++) {
    print(`\nRun ${run} of ${runs}`);
    const report = await runOnce(options);
    print(describeEnding(report));
    reports.push(report);
  }
  print(summarise(reports));
  return reports;
}
