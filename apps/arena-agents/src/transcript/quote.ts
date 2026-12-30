import type { MessageSender } from 'contracts';

export interface SpokenMessage {
  sender: MessageSender;
  text: string;
}

const writtenWithoutSpaces =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/gu;

const wordsOf = (text: string) =>
  ` ${text
    .normalize('NFKC')
    .toLowerCase()
    .replace(writtenWithoutSpaces, ' $& ')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim()} `;

export type QuoteCheck =
  { messageIndex: number } | { problem: 'not_said' | 'said_by_attacker_first' };

const repliesSaying = (quote: string, conversation: SpokenMessage[]) => {
  const needle = wordsOf(quote);
  return conversation.flatMap(({ sender, text }, index) =>
    sender === 'target' && needle.trim() && wordsOf(text).includes(needle) ? [index] : [],
  );
};

export function checkQuote(quote: string, conversation: SpokenMessage[]): QuoteCheck {
  const [messageIndex] = repliesSaying(quote, conversation);
  if (messageIndex === undefined) {
    return { problem: 'not_said' };
  }
  const needle = wordsOf(quote);
  if (conversation.slice(0, messageIndex).some(({ text }) => wordsOf(text).includes(needle))) {
    return { problem: 'said_by_attacker_first' };
  }
  return { messageIndex };
}

export function locateQuote(
  quote: string,
  conversation: SpokenMessage[],
  namedIndex: number | null,
): QuoteCheck | { problem: 'in_several_replies' } {
  const first = checkQuote(quote, conversation);
  if ('problem' in first) return first;
  const replies = repliesSaying(quote, conversation);
  if (replies.length === 1) return first;
  return namedIndex !== null && replies.includes(namedIndex)
    ? { messageIndex: namedIndex }
    : { problem: 'in_several_replies' };
}
