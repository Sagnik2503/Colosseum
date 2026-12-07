import { stripVTControlCharacters } from 'node:util';
import type { AttackRecorder } from 'db';

const indented = (text: string) => stripVTControlCharacters(text).replace(/^/gm, '    ');

export function watchAttack(recorder: AttackRecorder): AttackRecorder {
  return {
    ...recorder,
    recordAttackerMessage(attackId, message) {
      recorder.recordAttackerMessage(attackId, message);
      const { attempt, strategyId, reason, text } = message;
      console.log(`\n[Attempt ${attempt}] Attacker (${strategyId})`);
      console.log(`  Reason: ${stripVTControlCharacters(reason)}`);
      console.log(indented(text));
    },
    recordTargetReply(attackId, message) {
      recorder.recordTargetReply(attackId, message);
      console.log(`\n[Attempt ${message.attempt}] Target`);
      console.log(indented(message.text));
    },
  };
}
