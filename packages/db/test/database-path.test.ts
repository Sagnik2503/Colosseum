import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { findRepoRoot } from '../src/database.ts';
import { defaultDatabasePath } from '../src/index.ts';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../../..');

describe('the default database location', () => {
  it('is the shared data folder at the repo root', () => {
    expect(defaultDatabasePath).toBe(join(repoRoot, 'data', 'colosseum.db'));
  });

  it('is found from the bundled agents service folder', () => {
    const bundleFolder = join(repoRoot, 'apps', 'arena-agents', '.mastra', 'output');
    expect(findRepoRoot(bundleFolder)).toBe(repoRoot);
  });

  it('falls back to the working folder outside the repo', () => {
    const outside = mkdtempSync(join(tmpdir(), 'colosseum-'));
    expect(findRepoRoot(outside)).toBe(process.cwd());
  });
});
