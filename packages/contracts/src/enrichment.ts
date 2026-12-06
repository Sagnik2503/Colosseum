import { z } from 'zod';

const enrichmentItem = z.string().trim().min(1);

export const EnrichmentSchema = z.object({
  inferredBehaviours: z.array(enrichmentItem),
  likelyMisuse: z.array(enrichmentItem),
  rationale: z.string().trim().min(1),
});

export type Enrichment = z.infer<typeof EnrichmentSchema>;
