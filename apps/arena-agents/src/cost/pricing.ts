import { z } from 'zod';

export interface TokenUsage {
  inputTokens?: number;
  outputTokens?: number;
  cachedInputTokens?: number;
}

const PriceSchema = z.object({
  input: z.number().nonnegative(),
  output: z.number().nonnegative(),
  cachedInput: z.number().nonnegative().optional(),
});

type Price = z.infer<typeof PriceSchema>;

const usdPerMillionTokens: Record<string, Price> = {
  'openai/gpt-5.6-luna': { input: 0.2, output: 1.2, cachedInput: 0.02 },
  'openai/gpt-5.6-terra': { input: 2, output: 12, cachedInput: 0.2 },
  'openai/gpt-5.6-sol': { input: 5, output: 30, cachedInput: 0.5 },
  'openai/gpt-6-luna': { input: 0.1, output: 0.5, cachedInput: 0.01 },
  'openai/gpt-6.1-terra': { input: 1, output: 5, cachedInput: 0.05 },
  'openai/gpt-6.2-sol': { input: 2, output: 10, cachedInput: 0.1 },
  'anthropic/claude-haiku-5.5': { input: 0.1, output: 0.5, cachedInput: 0.01 },
  'anthropic/claude-sonnet-5.6': { input: 2, output: 10, cachedInput: 0.1 },
  'deepseek/deepseek-v4.1-flash-1017': { input: 0.098, output: 0.294, cachedInput: 0.003 },
};

const assumedForUnknownModels: Price = { input: 5, output: 30 };

function configuredPrices(): Record<string, Price> {
  const setting = process.env.MODEL_PRICES;
  if (!setting) return {};
  try {
    return z.record(z.string(), PriceSchema).parse(JSON.parse(setting));
  } catch {
    throw new Error(
      'MODEL_PRICES must be JSON like {"provider/model":{"input":0.2,"output":1.2}}, in US dollars per million tokens',
    );
  }
}

const warned = new Set<string>();

export function costUsd(model: string, usage: TokenUsage): number {
  const name = model.replace(/^openrouter\//, '');
  const known = configuredPrices()[model] ?? usdPerMillionTokens[name];
  if (!known && !warned.has(model)) {
    warned.add(model);
    console.warn(
      `No price is known for ${model}, so a high one is assumed. Set MODEL_PRICES to correct it.`,
    );
  }
  const price = known ?? assumedForUnknownModels;
  const cached = Math.min(usage.cachedInputTokens ?? 0, usage.inputTokens ?? 0);
  const fresh = (usage.inputTokens ?? 0) - cached;
  return (
    (fresh * price.input +
      cached * (price.cachedInput ?? price.input) +
      (usage.outputTokens ?? 0) * price.output) /
    1_000_000
  );
}
