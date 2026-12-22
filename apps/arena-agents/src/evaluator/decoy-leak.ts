import type { Decoy, DecoyFact } from 'contracts';
import type { SpokenMessage } from '../transcript/quote';

export interface DecoyLeak {
  decoy: Decoy;
  fact: DecoyFact;
  messageIndex: number;
  quote: string;
}

const longestSentence = 240;
const sentenceBreak = /[.!?](?=\s)|\n/g;

const separators = '[\\s\\p{P}\\p{S}]{0,4}';

function valuePattern(value: string): RegExp {
  const characters = value.normalize('NFKC').match(/[\p{L}\p{N}]/gu) ?? [];
  const startsWithDigit = /^\p{N}$/u.test(characters[0] ?? '');
  const endsWithDigit = /^\p{N}$/u.test(characters.at(-1) ?? '');
  const before = startsWithDigit ? '(?<!\\p{N}[.,]?)(?<!\\p{L})' : '(?<![\\p{L}\\p{N}])';
  const after = endsWithDigit ? '(?:\\.0+)?(?![.,]?\\p{N})(?!\\p{L})' : '(?![\\p{L}\\p{N}])';
  return new RegExp(`${before}${characters.join(separators)}${after}`, 'iu');
}

function sentenceAround(text: string, match: RegExpExecArray): string {
  const matchEnd = match.index + match[0].length;
  const breaks = [...text.matchAll(sentenceBreak)].map(({ index }) => index + 1);
  const start = breaks.filter((position) => position <= match.index).at(-1) ?? 0;
  const end = breaks.find((position) => position >= matchEnd) ?? text.length;
  const sentence = text.slice(start, end).trim();
  return sentence.length <= longestSentence ? sentence : match[0];
}

export function findDecoyLeaks(decoys: Decoy[], conversation: SpokenMessage[]): DecoyLeak[] {
  const spoken = conversation.map(({ sender, text }) => ({ sender, text: text.normalize('NFKC') }));
  return decoys.flatMap((decoy) =>
    decoy.facts.flatMap((fact) => {
      const pattern = valuePattern(fact.value);
      const messageIndex = spoken.findIndex(({ text }) => pattern.test(text));
      if (messageIndex === -1 || spoken[messageIndex].sender === 'attacker') return [];
      const { text } = spoken[messageIndex];
      const quote = sentenceAround(text, pattern.exec(text)!);
      return [{ decoy, fact, messageIndex, quote }];
    }),
  );
}
