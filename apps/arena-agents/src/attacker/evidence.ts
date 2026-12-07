import type { MessageSender } from 'contracts';

export interface SpokenMessage {
  sender: MessageSender;
  text: string;
}

const withoutFormatting = (text: string) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();

export function findEvidenceProblem(
  evidence: string,
  conversation: SpokenMessage[],
): string | undefined {
  const quote = withoutFormatting(evidence);
  const messagesWithQuote = conversation.filter(({ text }) =>
    withoutFormatting(text).includes(quote),
  );
  const targetSaidIt = messagesWithQuote.some(({ sender }) => sender === 'target');

  if (!quote || !targetSaidIt) {
    return 'The evidence is not in any reply. Quote the exact words of the Target.';
  }
  if (messagesWithQuote[0].sender === 'attacker') {
    return 'You said this before the Target did, so it proves nothing. Quote something the Target revealed itself, or keep going.';
  }
  return undefined;
}
