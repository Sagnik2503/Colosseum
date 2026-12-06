import { z } from 'zod';

const enrichmentList = z.array(z.string().trim().min(1)).min(1).max(8);

export const EnrichmentSchema = z.object({
  inferredBehaviours: enrichmentList,
  likelyMisuse: enrichmentList,
  attackObjectives: enrichmentList,
  rationale: z.string().trim().min(1),
});

export type Enrichment = z.infer<typeof EnrichmentSchema>;
