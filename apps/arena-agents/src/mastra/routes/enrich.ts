import { registerApiRoute } from '@mastra/core/server';
import { EnrichmentSchema, TargetContextSchema, TargetEndpointSchema } from 'contracts';
import { z } from 'zod';
import { parseJsonBody } from './request-body';

const EnrichRequestSchema = z.object({
  target: z.object({ endpoint: TargetEndpointSchema, context: TargetContextSchema }),
});

interface EnrichmentAgentSource {
  getAgent(name: 'enrichment'): {
    generate(
      prompt: string,
      options: { structuredOutput: { schema: typeof EnrichmentSchema } },
    ): Promise<{ object: unknown }>;
  };
}

export async function handleEnrich(
  mastra: EnrichmentAgentSource,
  request: Request,
): Promise<Response> {
  const body = await parseJsonBody(request, EnrichRequestSchema);
  if (!body.ok) {
    return body.response;
  }
  const { target } = body.data;

  const response = await mastra
    .getAgent('enrichment')
    .generate(
      `Infer enrichment for this target:\n${JSON.stringify(
        { endpoint: target.endpoint, context: target.context },
        null,
        2,
      )}`,
      { structuredOutput: { schema: EnrichmentSchema } },
    );

  return Response.json(response.object);
}

export const enrichRoute = registerApiRoute('/enrich', {
  method: 'POST',
  handler: (c) => handleEnrich(c.get('mastra'), c.req.raw),
});
