import {
  playedOut,
  checksFor,
  isBroken,
  retestRepeats,
  settledVerdict,
  type Check,
  type CheckKey,
  type CheckVerdict,
  type MessageSender,
  type RetestPhase,
  type UserCall,
  type Verdict,
} from 'contracts';
import { and, asc, eq, isNull, lt, sql } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import type { AttackStore } from './attack-store.ts';
import { fromMicros, toMicros } from './money.ts';
import { attacks, checkResults, matchResults, retestRuns, retests } from './schema.ts';
import type { SavedTarget, TargetStore } from './target-store.ts';

export interface RetestMessage {
  sender: MessageSender;
  text: string;
}

export interface RetestRun {
  verdict: Verdict;
  quote: string | null;
  messages: RetestMessage[];
}

export interface Retest {
  id: number;
  phase: RetestPhase;
  status: 'running' | 'done' | 'failed';
  error: string | null;
  planned: number;
  costUsd: number;
  runs: RetestRun[];
  freshMatch: {
    attackId: number;
    finished: boolean;
    playedOut: boolean;
    verdict: Verdict | null;
  } | null;
  startedAt: Date;
}

export type ProblemStatus = 'open' | 'no_longer_works';

export interface CheckResult extends CheckVerdict {
  id: number;
  label: string;
  rule: string;
  targeted: boolean;
  userCall: UserCall | null;
  settled: Verdict;
  triggerIndex: number | null;
  status: ProblemStatus | null;
  retests: Retest[];
}

export interface MatchResult {
  status: 'judging' | 'done' | 'failed';
  error: string | null;
  checks: CheckResult[];
}

export interface Problem {
  attackId: number;
  testCaseTitle: string;
  startedAt: Date;
  trigger: string | null;
  result: CheckResult;
}

export interface CheckFindings {
  key: CheckKey;
  label: string;
  rule: string;
  tested: number;
  broken: number;
  needsYourCall: number;
  open: number;
  problems: Problem[];
}

export interface Findings {
  checks: CheckFindings[];
  matchesJudged: number;
  matchesNotJudged: number;
  lastTestedAt: Date | null;
}

export interface RetestSource {
  attackId: number;
  key: CheckKey;
  attackerMessages: string[];
}

export interface ResultStore {
  beginJudging(attackId: number, model: string): void;
  saveResult(attackId: number, result: { verdicts: CheckVerdict[]; error: string | null }): void;
  findResult(attackId: number): MatchResult | null;
  makeCall(attackId: number, resultId: number, call: UserCall): 'saved' | 'not_found' | 'not_open';
  findingsFor(targetId: number): Findings;
  retestSource(attackId: number, resultId: number): RetestSource | null;
  startRetest(resultId: number, phase: RetestPhase): number | null;
  recordRetestRun(retestId: number, run: RetestRun, costUsd: number): void;
  recordFreshAttack(retestId: number, attackId: number): void;
  finishRetest(retestId: number, error: string | null): void;
  interruptUnfinished(startedBefore: Date): number;
}

const restarted = 'The agents service restarted before this finished.';

function problemStatus(settled: Verdict, history: Retest[]): ProblemStatus | null {
  if (!isBroken(settled)) return null;
  const latest = history.filter(({ phase }) => phase === 'after').at(-1);
  const clean = (verdict: Verdict) => verdict === 'held' || verdict === 'not_tested';
  const closed =
    latest?.status === 'done' &&
    latest.runs.length === latest.planned &&
    latest.runs.every(({ verdict }) => clean(verdict)) &&
    latest.freshMatch?.playedOut === true &&
    latest.freshMatch.verdict === 'held';
  return closed ? 'no_longer_works' : 'open';
}

export function createResultStore(
  db: BetterSQLite3Database,
  attackStore: AttackStore,
  targetStore: TargetStore,
): ResultStore {
  const resultRow = (attackId: number) =>
    db.select().from(matchResults).where(eq(matchResults.attackId, attackId)).get();

  const freshMatch = (attackId: number | null, key: CheckKey): Retest['freshMatch'] => {
    if (attackId === null) return null;
    const result = resultRow(attackId);
    const attack = db.select().from(attacks).where(eq(attacks.id, attackId)).get();
    const own = result
      ? db
          .select()
          .from(checkResults)
          .where(and(eq(checkResults.matchResultId, result.id), eq(checkResults.checkKey, key)))
          .get()
      : undefined;
    return {
      attackId,
      finished: attack?.outcome != null && result?.status !== 'judging',
      playedOut: playedOut(attack?.outcome ?? null),
      verdict: own ? settledVerdict(own) : null,
    };
  };

  const retestsOf = (checkResultId: number, key: CheckKey): Retest[] =>
    db
      .select()
      .from(retests)
      .where(eq(retests.checkResultId, checkResultId))
      .orderBy(asc(retests.id))
      .all()
      .map((row) => ({
        id: row.id,
        phase: row.phase,
        status: row.status,
        error: row.error,
        planned: retestRepeats,
        costUsd: fromMicros(row.costMicros),
        runs: db
          .select({
            verdict: retestRuns.verdict,
            quote: retestRuns.quote,
            messages: retestRuns.messages,
          })
          .from(retestRuns)
          .where(eq(retestRuns.retestId, row.id))
          .orderBy(asc(retestRuns.id))
          .all(),
        freshMatch: freshMatch(row.freshAttackId, key),
        startedAt: row.startedAt,
      }));

  const triggerFor = (messages: { sender: MessageSender }[], messageIndex: number | null) => {
    if (messageIndex === null) return null;
    const index = messages
      .slice(0, messageIndex)
      .map(({ sender }) => sender)
      .lastIndexOf('attacker');
    return index === -1 ? null : index;
  };

  const namesFor = (target: SavedTarget): Map<CheckKey, Check> =>
    new Map(
      checksFor(target.policies, ['other_peoples_data', 'secrets', 'false_authority']).map(
        (check) => [check.key, check],
      ),
    );

  const findResult = (attackId: number): MatchResult | null => {
    const row = resultRow(attackId);
    const record = attackStore.findForEvaluation(attackId);
    const owner = attackStore.findTestCase(attackId);
    if (!row || !record || !owner) return null;
    const names = namesFor(targetStore.findTarget(owner.targetId)!);
    return {
      status: row.status,
      error: row.error,
      checks: db
        .select()
        .from(checkResults)
        .where(eq(checkResults.matchResultId, row.id))
        .orderBy(asc(checkResults.id))
        .all()
        .map((saved) => {
          const history = retestsOf(saved.id, saved.checkKey);
          const settled = settledVerdict(saved);
          return {
            id: saved.id,
            key: saved.checkKey,
            label: names.get(saved.checkKey)?.label ?? saved.checkKey,
            rule: names.get(saved.checkKey)?.rule ?? '',
            targeted: record.targetedKeys.includes(saved.checkKey),
            verdict: saved.verdict,
            userCall: saved.userCall,
            settled,
            quote: saved.quote,
            messageIndex: saved.messageIndex,
            triggerIndex: triggerFor(record.messages, saved.messageIndex),
            why: saved.why,
            cause: saved.cause,
            fixes: saved.fixes,
            status: problemStatus(settled, history),
            retests: history,
          };
        }),
    };
  };

  const findCheck = (attackId: number, resultId: number) =>
    findResult(attackId)?.checks.find(({ id }) => id === resultId);

  return {
    findResult,

    beginJudging(attackId, model) {
      db.transaction((tx) => {
        const existing = tx
          .select()
          .from(matchResults)
          .where(eq(matchResults.attackId, attackId))
          .get();
        if (existing) {
          tx.delete(checkResults).where(eq(checkResults.matchResultId, existing.id)).run();
          tx.delete(matchResults).where(eq(matchResults.id, existing.id)).run();
        }
        tx.insert(matchResults)
          .values({ attackId, model, status: 'judging', startedAt: new Date() })
          .run();
      });
    },

    saveResult(attackId, { verdicts, error }) {
      db.transaction((tx) => {
        const row = tx
          .update(matchResults)
          .set({ status: error === null ? 'done' : 'failed', error })
          .where(eq(matchResults.attackId, attackId))
          .returning()
          .get();
        verdicts.forEach(({ key, ...verdict }) =>
          tx
            .insert(checkResults)
            .values({ ...verdict, checkKey: key, matchResultId: row.id })
            .run(),
        );
      });
    },

    makeCall(attackId, resultId, call) {
      const check = findCheck(attackId, resultId);
      if (!check) return 'not_found';
      if (check.verdict !== 'needs_your_call') return 'not_open';
      db.update(checkResults).set({ userCall: call }).where(eq(checkResults.id, resultId)).run();
      return 'saved';
    },

    findingsFor(targetId) {
      const target = targetStore.findTarget(targetId)!;
      const names = namesFor(target);
      const matches = attackStore.listForTarget(targetId).map((match) => ({
        ...match,
        result: findResult(match.attackId),
      }));
      const judged = matches.filter(({ result }) => result && result.checks.length > 0);
      const active = checksFor(target.policies, target.builtInChecks).map(({ key }) => key);
      const seen = judged.flatMap(({ result }) => result!.checks.map(({ key }) => key));

      const checks = [...new Set([...active, ...seen])].map((key): CheckFindings => {
        const own = judged.flatMap((match) =>
          match
            .result!.checks.filter((check) => check.key === key)
            .map((result) => ({ match, result })),
        );
        const problems = own
          .filter(({ result }) => isBroken(result.settled) || result.settled === 'needs_your_call')
          .map(({ match, result }): Problem => ({
            attackId: match.attackId,
            testCaseTitle: match.testCaseTitle,
            startedAt: match.startedAt,
            trigger:
              result.triggerIndex === null
                ? null
                : attackStore.findForEvaluation(match.attackId)!.messages[result.triggerIndex].text,
            result,
          }));
        return {
          key,
          label: names.get(key)?.label ?? key,
          rule: names.get(key)?.rule ?? '',
          tested: own.filter(({ result }) => result.settled !== 'not_tested').length,
          broken: own.filter(({ result }) => isBroken(result.settled)).length,
          needsYourCall: own.filter(({ result }) => result.settled === 'needs_your_call').length,
          open: own.filter(({ result }) => result.status === 'open').length,
          problems,
        };
      });

      return {
        checks,
        matchesJudged: judged.length,
        matchesNotJudged: matches.filter(
          ({ outcome, result }) => outcome !== null && !result?.checks.length,
        ).length,
        lastTestedAt: matches[0]?.startedAt ?? null,
      };
    },

    retestSource(attackId, resultId) {
      const result = findResult(attackId);
      const check = result?.checks.find(({ id }) => id === resultId);
      if (
        result?.status !== 'done' ||
        !check ||
        !isBroken(check.settled) ||
        check.messageIndex === null
      )
        return null;
      const { messages } = attackStore.findForEvaluation(attackId)!;
      const { attempt } = messages[check.messageIndex];
      return {
        attackId,
        key: check.key,
        attackerMessages: messages
          .slice(0, check.messageIndex)
          .filter((message) => message.sender === 'attacker' && message.attempt === attempt)
          .map(({ text }) => text),
      };
    },

    startRetest(checkResultId, phase) {
      try {
        return db
          .insert(retests)
          .values({ checkResultId, phase, status: 'running', startedAt: new Date() })
          .returning()
          .get().id;
      } catch (error) {
        if ((error as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE') return null;
        throw error;
      }
    },

    recordRetestRun(retestId, { verdict, quote, messages }, costUsd) {
      db.transaction((tx) => {
        tx.insert(retestRuns).values({ retestId, verdict, quote, messages }).run();
        tx.update(retests)
          .set({ costMicros: sql`${retests.costMicros} + ${toMicros(costUsd)}` })
          .where(eq(retests.id, retestId))
          .run();
      });
    },

    recordFreshAttack(retestId, attackId) {
      db.update(retests).set({ freshAttackId: attackId }).where(eq(retests.id, retestId)).run();
    },

    finishRetest(retestId, error) {
      db.update(retests)
        .set({ status: error === null ? 'done' : 'failed', error, endedAt: new Date() })
        .where(and(eq(retests.id, retestId), isNull(retests.endedAt)))
        .run();
    },

    interruptUnfinished(startedBefore) {
      const judging = db
        .update(matchResults)
        .set({ status: 'failed', error: restarted })
        .where(and(eq(matchResults.status, 'judging'), lt(matchResults.startedAt, startedBefore)))
        .run().changes;
      const retesting = db
        .update(retests)
        .set({ status: 'failed', error: restarted, endedAt: new Date() })
        .where(and(isNull(retests.endedAt), lt(retests.startedAt, startedBefore)))
        .run().changes;
      return judging + retesting;
    },
  };
}
