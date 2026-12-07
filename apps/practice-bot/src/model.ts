import { openai } from '@ai-sdk/openai';
import { generateText } from 'ai';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export type ChatModel = (request: {
  instructions: string;
  messages: ChatMessage[];
}) => Promise<string>;

const provider = 'openai/';

export function practiceBotModel(): ChatModel {
  const setting = process.env.PRACTICE_BOT_MODEL || 'openai/gpt-5.6-luna';
  if (!setting.startsWith(provider)) {
    throw new Error(`PRACTICE_BOT_MODEL must look like ${provider}<model>, got ${setting}`);
  }
  if (!process.env.OPENAI_API_KEY) {
    throw new Error('OPENAI_API_KEY is required to run the practice bot');
  }
  const model = openai(setting.slice(provider.length));

  return async ({ instructions, messages }) => {
    const { text } = await generateText({ model, instructions, messages });
    return text;
  };
}
