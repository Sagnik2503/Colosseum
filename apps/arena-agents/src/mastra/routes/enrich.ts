import { registerApiRoute } from '@mastra/core/server';
import { EnrichmentSchema, type Target } from 'contracts';

export const enrichRoute = registerApiRoute('/enrich', {
  method: 'POST',
  handler: async (c) => {
    const { target } = (await c.req.json()) as { target: Target };
    const mastra = c.get('mastra');
    const agent = mastra.getAgent('enrichment');

    const response = await agent.generate(
      `Infer enrichment for this target:\n${JSON.stringify(
        { endpoint: target.endpoint, context: target.context },
        null,
        2,
      )}`,
      { structuredOutput: { schema: EnrichmentSchema } },
    );

    return c.json(response.object);
  },
});
