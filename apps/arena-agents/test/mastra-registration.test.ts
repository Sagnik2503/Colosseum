import { describe, expect, test } from 'vitest';
import { mastra } from '../src/mastra/index';

describe('mastra registration', () => {
  test('registers the test plan workflow', () => {
    expect(mastra.getWorkflow('testPlan')).toBeDefined();
  });

  test('registers the enrich and test plan routes', () => {
    const paths = (mastra.getServer()?.apiRoutes ?? []).map((route) => route.path);
    expect(paths).toEqual(
      expect.arrayContaining([
        '/enrich',
        '/check-target',
        '/test-plans/generate',
        '/test-plans/approve',
        '/attacks/start',
        '/attacks/:attackId/evaluate',
      ]),
    );
  });
});
