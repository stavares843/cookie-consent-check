// The published entry points resolve through the exports map, from CommonJS and from ESM, by package name.
import { test, expect } from '@playwright/test';
import path = require('node:path');
import { execFileSync } from 'node:child_process';

test('CommonJS subpaths', () => {
  const core = require('cookie-consent-check');
  const pw = require('cookie-consent-check/playwright');
  const cy = require('cookie-consent-check/cypress');
  expect(Object.keys(core).sort()).toEqual(
    ['CMP_NAMES', 'DEFAULT_VENDORS', 'buildReport', 'cmpCall', 'findViolations', 'formatReport', 'vendorForCookie', 'vendorForStorageKey', 'vendorForUrl', 'withVendors'].sort(),
  );
  expect(core.__esModule).toBeUndefined();
  for (const name of ['test', 'expect', 'withConsent', 'createConsent', 'Consent', 'watchTrackers', 'markChoice', 'trackerReport', 'expectNoTrackers', 'stubTrackers']) {
    expect(pw[name], name).toBeDefined();
  }
  expect(typeof cy.registerConsentCommands).toBe('function');
  expect(require('cookie-consent-check/package.json').name).toBe('cookie-consent-check');
});

test('ESM named and default imports', () => {
  const out = execFileSync(process.execPath, [path.join(__dirname, 'consumers', 'esm.mjs')], { encoding: 'utf8' });
  expect(out.trim()).toBe('function,true,google-analytics,function,usercentrics+onetrust+cookiebot+tcf,function,function,function,function,function,true,function,function');
});

test('cmpCall is self-contained, so it can be serialised into a page', () => {
  const { cmpCall } = require('cookie-consent-check');
  const rebuilt = new Function('return (' + cmpCall.toString() + ')')();
  expect(typeof rebuilt).toBe('function');
  expect(cmpCall.toString()).not.toMatch(/\brequire\(|\bexports\./);
});

test('the bin script is shipped and the package lists it', () => {
  const pkg = require('../package.json');
  expect(pkg.bin['cookie-consent-check']).toBe('bin/cookie-consent-check.js');
  expect(pkg.files).toContain('bin');
});
