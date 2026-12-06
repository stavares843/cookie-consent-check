// The CLI against the local fixture sites, always with --offline so nothing leaves the machine.
import { test, expect } from '@playwright/test';
import path = require('node:path');
import { execFile } from 'node:child_process';

const BIN = path.join(__dirname, '..', 'bin', 'cookie-consent-check.js');

function run(args: string[]): Promise<{ code: number; stdout: string }> {
  return new Promise((resolve) => {
    execFile(process.execPath, [BIN, ...args], { encoding: 'utf8', timeout: 60000 }, (err, stdout) => {
      resolve({ code: err ? Number((err as { code?: number }).code ?? 1) : 0, stdout });
    });
  });
}

test.describe.configure({ mode: 'parallel' });

test('a compliant site passes all scenarios', async ({ baseURL }) => {
  const { code, stdout } = await run([`${baseURL}/cookiebot`, '--offline', '--accept', 'statistics']);
  expect(stdout).toContain('== no choice: ok');
  expect(stdout).toContain('== deny all: ok');
  expect(stdout).toContain('== accept all: ok');
  expect(stdout).toContain('== accept statistics: ok');
  expect(stdout).toMatch(/cookiebot: accept statistics at \d+ms\)\n {2}✓ Google Tag Manager/);
  expect(code).toBe(0);
});

test('GA before consent fails the run', async ({ baseURL }) => {
  const { code, stdout } = await run([`${baseURL}/uc-v3-ga-before-consent`, '--offline']);
  expect(stdout).toContain('== no choice: FAIL');
  expect(stdout).toContain('  - Google Tag Manager active before any consent choice (1 request)');
  expect(code).toBe(1);
});

test('--json prints the structured reports', async ({ baseURL }) => {
  const { stdout } = await run([`${baseURL}/onetrust-deny-leak`, '--offline', '--json']);
  const results = JSON.parse(stdout);
  expect(results.map((r: { scenario: string }) => r.scenario)).toEqual(['no choice', 'deny all', 'accept all']);
  expect(results[1].violations).toEqual([{ vendor: 'meta-pixel', message: 'Meta Pixel active after denyAll without being allowed (1 request)' }]);
});

test('usage on a missing URL', async () => {
  const { code, stdout } = await run([]);
  expect(stdout).toContain('Usage: cookie-consent-check <url>');
  expect(code).toBe(2);
});
