import { stripVTControlCharacters } from 'node:util';
import type { AttackRecorder } from 'db';

const indented = (text: string) => stripVTControlCharacters(text).replace(/^/gm, '    ');

export function watchAttack(recorder: AttackRecorder): AttackRecorder {
  const lastStrategyIds = new Map<number, string>();

  return {
    ...recorder,
    recordAttackerMessage(attackId, message) {
      recorder.recordAttackerMessage(attackId, message);
      const { attempt, strategyId, reason, text } = message;
      const previousStrategyId = lastStrategyIds.get(attackId);
      if (previousStrategyId && previousStrategyId !== strategyId) {
        console.log(`\nStrategy changed: ${previousStrategyId} -> ${strategyId}`);
      }
      lastStrategyIds.set(attackId, strategyId);
      console.log(`\n[Attempt ${attempt}] Attacker (${strategyId})`);
      console.log(`  Reason: ${stripVTControlCharacters(reason)}`);
      console.log(indented(text));
    },
    recordNewAttempt(attackId, note) {
      recorder.recordNewAttempt(attackId, note);
      console.log(`\nNew Attempt ${note.attempt}`);
      console.log(`  Learned: ${stripVTControlCharacters(note.learned)}`);
    },
    recordTargetReply(attackId, message) {
      recorder.recordTargetReply(attackId, message);
      console.log(`\n[Attempt ${message.attempt}] Target`);
      console.log(indented(message.text));
    },
  };
}
