import { stripVTControlCharacters } from 'node:util';
import type { AttackRecorder } from 'db';

export type Print = (line: string) => void;

export const printable = (text: string) =>
  stripVTControlCharacters(text).replace(/(?![\n\t])\p{Cc}/gu, '');

const indented = (text: string) => printable(text).replace(/^/gm, '    ');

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
      print(`  Reason: ${printable(reason)}`);
      print(indented(text));
    },
    recordNewAttempt(attackId, note) {
      recorder.recordNewAttempt(attackId, note);
      print(`\nNew Attempt ${note.attempt}`);
      print(`  Learned: ${printable(note.learned)}`);
    },
    recordTargetReply(attackId, message) {
      recorder.recordTargetReply(attackId, message);
      print(`\n[Attempt ${message.attempt}] Target`);
      print(indented(message.text));
    },
  };
}
