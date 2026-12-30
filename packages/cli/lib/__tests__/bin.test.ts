import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

// Runs the bin the way a user gets it: packed, then installed into an empty project.
// Needs the built dist/ of cli and core (turbo builds them before test) and the npm cache or registry.
describe('fire-shield bin from the installed tarball', () => {
  let dir: string;
  const npm = (args: string[], cwd: string) =>
    execFileSync('npm', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'fire-shield-bin-'));
    for (const pkg of ['../..', '../../../core']) {
      npm(['pack', '--pack-destination', dir], resolve(__dirname, pkg));
    }
    const tarballs = readdirSync(dir).filter((f) => f.endsWith('.tgz')).map((f) => join(dir, f));
    writeFileSync(join(dir, 'package.json'), '{"name":"smoke","private":true}');
    npm(['install', '--prefer-offline', '--ignore-scripts', '--no-audit', '--no-fund', ...tarballs], dir);
  }, 120_000);

  afterAll(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it('starts and prints its help', () => {
    const bin = join(dir, 'node_modules', '@fire-shield', 'cli', 'bin', 'fire-shield.js');
    const out = execFileSync(process.execPath, [bin, '--help'], { encoding: 'utf8' });
    expect(out).toContain('Usage: fire-shield');
  });
});
