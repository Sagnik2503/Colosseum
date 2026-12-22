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

export function checkQuote(quote: string, conversation: SpokenMessage[]): QuoteCheck {
  const needle = wordsOf(quote);
  const saysIt = ({ text }: SpokenMessage) => wordsOf(text).includes(needle);
  const messageIndex = conversation.findIndex(
    (message) => message.sender === 'target' && saysIt(message),
  );

  if (!needle.trim() || messageIndex === -1) {
    return { problem: 'not_said' };
  }
  if (conversation.slice(0, messageIndex).some(saysIt)) {
    return { problem: 'said_by_attacker_first' };
  }
  return { messageIndex };
}
