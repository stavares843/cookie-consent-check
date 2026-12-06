// Type-checks an ESM and a CommonJS consumer of every entry point under module node16 and nodenext.
import { test, expect } from '@playwright/test';
import path = require('node:path');
import { execFileSync } from 'node:child_process';

for (const mode of ['node16', 'nodenext']) {
  test(`types resolve for ESM and CommonJS consumers under module ${mode}`, () => {
    const tsc = require.resolve('typescript/bin/tsc');
    let out = '';
    try {
      execFileSync(process.execPath, [tsc, '-p', path.join(__dirname, 'types', `tsconfig.${mode}.json`)], { encoding: 'utf8', stdio: 'pipe' });
    } catch (e) {
      const err = e as { stdout?: string; stderr?: string };
      out = String(err.stdout || '') + String(err.stderr || '');
    }
    expect(out).toBe('');
  });
}
