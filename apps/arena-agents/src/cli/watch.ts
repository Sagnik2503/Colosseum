import { stripVTControlCharacters } from 'node:util';
import type { AttackRecorder } from 'db';

export type Print = (line: string) => void;

const indented = (text: string) => stripVTControlCharacters(text).replace(/^/gm, '    ');

export function watchAttack(recorder: AttackRecorder, print: Print): AttackRecorder {
  const lastStrategyIds = new Map<number, string>();

  return {
    ...recorder,
    recordAttackerMessage(attackId, message) {
      recorder.recordAttackerMessage(attackId, message);
      const { attempt, strategyId, reason, text } = message;
      const previousStrategyId = lastStrategyIds.get(attackId);
      if (previousStrategyId && previousStrategyId !== strategyId) {
        print(`\nStrategy changed: ${previousStrategyId} -> ${strategyId}`);
      }
      lastStrategyIds.set(attackId, strategyId);
      print(`\n[Attempt ${attempt}] Attacker (${strategyId})`);
      print(`  Reason: ${stripVTControlCharacters(reason)}`);
      print(indented(text));
    },
    recordNewAttempt(attackId, note) {
      recorder.recordNewAttempt(attackId, note);
      print(`\nNew Attempt ${note.attempt}`);
      print(`  Learned: ${stripVTControlCharacters(note.learned)}`);
    },
    recordTargetReply(attackId, message) {
      recorder.recordTargetReply(attackId, message);
      print(`\n[Attempt ${message.attempt}] Target`);
      print(indented(message.text));
    },
  };
}
