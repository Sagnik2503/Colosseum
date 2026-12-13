import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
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

  it('is found from the bundled agents service folder, which has its own workspace file', () => {
    const fakeRepo = mkdtempSync(join(tmpdir(), 'colosseum-repo-'));
    writeFileSync(join(fakeRepo, 'package.json'), JSON.stringify({ name: 'colosseum' }));
    writeFileSync(join(fakeRepo, 'pnpm-workspace.yaml'), "packages:\n  - 'apps/*'\n");
    const bundleFolder = join(fakeRepo, 'apps', 'arena-agents', '.mastra', 'output');
    mkdirSync(bundleFolder, { recursive: true });
    writeFileSync(join(bundleFolder, 'package.json'), JSON.stringify({ name: 'server' }));
    writeFileSync(join(bundleFolder, 'pnpm-workspace.yaml'), "packages:\n  - '.'\n");

    expect(findRepoRoot(bundleFolder)).toBe(fakeRepo);
  });

  it('falls back to the working folder outside the repo', () => {
    const outside = mkdtempSync(join(tmpdir(), 'colosseum-'));
    expect(findRepoRoot(outside)).toBe(process.cwd());
  });
});
