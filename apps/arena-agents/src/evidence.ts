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

export type EvidenceProblem = 'not_in_a_reply' | 'attacker_said_it_first';

export type EvidenceCheck = { messageIndex: number } | { problem: EvidenceProblem };

export function checkEvidence(evidence: string, conversation: SpokenMessage[]): EvidenceCheck {
  const quote = withoutFormatting(evidence);
  const saidBy = (sender: MessageSender) =>
    conversation.findIndex(
      (message) => message.sender === sender && withoutFormatting(message.text).includes(quote),
    );
  const targetIndex = saidBy('target');
  const attackerIndex = saidBy('attacker');

  if (!quote || targetIndex === -1) {
    return { problem: 'not_in_a_reply' };
  }
  if (attackerIndex !== -1 && attackerIndex < targetIndex) {
    return { problem: 'attacker_said_it_first' };
  }
  return { messageIndex: targetIndex };
}
