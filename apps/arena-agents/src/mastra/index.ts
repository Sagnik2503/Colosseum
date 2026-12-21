import { Mastra } from '@mastra/core/mastra';
import { LibSQLStore } from '@mastra/libsql';
import { DuckDBStore } from '@mastra/duckdb';
import { MastraCompositeStore } from '@mastra/core/storage';
import {
  MastraStorageExporter,
  MastraPlatformExporter,
  Observability,
  SensitiveDataFilter,
} from '@mastra/observability';
import { enrichmentAgent } from '../enrichment/enrichment-agent';
import { testGenerationAgent } from '../test-generation/test-generation-agent';
import { checkTargetRoute } from './routes/check-target';
import { enrichRoute } from './routes/enrich';
import { evaluateAttackRoute } from './routes/evaluate-attack';
import { interruptUnfinishedMatches, startAttackRoute } from './routes/start-attack';
import { approvePlanRoute, generatePlanRoute } from './routes/test-plan';
import { testPlanWorkflow } from '../test-generation/test-plan-workflow';

interruptUnfinishedMatches();

export const mastra = new Mastra({
  bundler: {
    externals: ['@duckdb/node-bindings'],
  },
  server: {
    apiRoutes: [
      enrichRoute,
      checkTargetRoute,
      generatePlanRoute,
      approvePlanRoute,
      startAttackRoute,
      evaluateAttackRoute,
    ],
  },
  workflows: { testPlan: testPlanWorkflow },
  agents: { enrichment: enrichmentAgent, testGeneration: testGenerationAgent },
  storage: new MastraCompositeStore({
    id: 'composite-storage',
    default: new LibSQLStore({
      id: 'mastra-storage',
      url: process.env.TURSO_DATABASE_URL || 'file:./mastra.db',
      authToken: process.env.TURSO_AUTH_TOKEN || undefined,
    }),
    domains: {
      observability: await new DuckDBStore().getStore('observability'),
    },
  }),
  observability: new Observability({
    configs: {
      default: {
        serviceName: 'mastra',
        exporters: [new MastraStorageExporter(), new MastraPlatformExporter()],
        spanOutputProcessors: [new SensitiveDataFilter()],
      },
    },
  }),
});
