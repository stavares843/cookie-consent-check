// Type-checks an ESM and a CommonJS consumer of every entry point under module node16 and nodenext.
import { test, expect } from '@playwright/test';
import path = require('node:path');
import { execFileSync } from 'node:child_process';

function tsc(project: string): string {
  try {
    execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), '-p', project], { encoding: 'utf8', stdio: 'pipe' });
    return '';
  } catch (e) {
    const err = e as { stdout?: string; stderr?: string };
    return String(err.stdout || '') + String(err.stderr || '');
  }
}

for (const mode of ['node16', 'nodenext']) {
  test(`types resolve for ESM and CommonJS consumers under module ${mode}`, () => {
    expect(tsc(path.join(__dirname, 'types', `tsconfig.${mode}.json`))).toBe('');
  });
}

// The Cypress binary is not needed for this: only its npm package's types.
test('the Cypress smoke spec type-checks against the command declarations', () => {
  expect(tsc(path.join(__dirname, 'cypress', 'tsconfig.json'))).toBe('');
});
