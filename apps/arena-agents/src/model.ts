import type { AgentConfig } from '@mastra/core/agent';

export type AgentModel = AgentConfig['model'];

export const modelCallTimeoutMs = 120_000;

export function nameOfModel(model: AgentModel): string {
  if (typeof model === 'string') return model;
  const { id, provider, providerId = provider, modelId } = model as Partial<Record<string, string>>;
  if (providerId && modelId) return `${providerId}/${modelId}`;
  if (typeof model === 'object' && id) return id;
  throw new Error('Cannot tell the name of the model, so nothing was started');
}
