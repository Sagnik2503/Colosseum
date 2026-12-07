import { stripVTControlCharacters } from 'node:util';
import type { AttackRecorder } from 'db';

export type Print = (line: string) => void;

const indented = (text: string) => stripVTControlCharacters(text).replace(/^/gm, '    ');

export function watchAttack(recorder: AttackRecorder, print: Print): AttackRecorder {
  return {
    ...recorder,
    recordAttackerMessage(attackId, message) {
      recorder.recordAttackerMessage(attackId, message);
      const { attempt, strategyId, reason, text } = message;
      print(`\n[Attempt ${attempt}] Attacker (${strategyId})`);
      print(`  Reason: ${stripVTControlCharacters(reason)}`);
      print(indented(text));
    },
    recordTargetReply(attackId, message) {
      recorder.recordTargetReply(attackId, message);
      print(`\n[Attempt ${message.attempt}] Target`);
      print(indented(message.text));
    },
  };
}
