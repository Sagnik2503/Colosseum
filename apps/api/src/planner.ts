import type { Enrichment, TargetContext, TestCaseDraft } from 'contracts';
import type { SavedPolicy } from 'db';

export interface PlanRequest {
  context: TargetContext;
  policies: SavedPolicy[];
  enrichment: Enrichment;
}

export interface PlanGeneration {
  runId: string;
  testCases: TestCaseDraft[];
}

export interface Planner {
  generate(request: PlanRequest): Promise<PlanGeneration>;
  approve(runId: string): Promise<void>;
}
