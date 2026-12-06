#!/usr/bin/env node
'use strict';

// Loads a URL once per scenario in a fresh Chromium context and prints the tracker report of each.
const { parseArgs } = require('node:util');

const USAGE = `Usage: cookie-consent-check <url> [options]

Runs three scenarios, each in a fresh browser context: no choice, deny all,
accept all, plus one per --accept. Exits 1 when a tracker was active before
the choice or after deny all, or a scenario could not run (no CMP found, say),
and 2 on a bad argument.

Options:
  --cmp <name>       auto (default), usercentrics, onetrust, cookiebot or tcf
  --accept <svc>     also run "accept only <svc>" (repeatable; comma-separate several in one run)
  --timeout <ms>     how long to wait for the CMP API (default 10000)
  --stub-trackers    answer tracker requests with an empty response
  --offline          stub trackers and block every other request or socket not to localhost
  --json             print the reports as JSON
  -h, --help         show this help`;

const OPTIONS = {
  cmp: { type: 'string', default: 'auto' },
  accept: { type: 'string', multiple: true, default: [] },
  timeout: { type: 'string', default: '10000' },
  'stub-trackers': { type: 'boolean', default: false },
  offline: { type: 'boolean', default: false },
  json: { type: 'boolean', default: false },
  help: { type: 'boolean', short: 'h', default: false },
};

function isHttpUrl(s) {
  try {
    return ['http:', 'https:'].includes(new URL(s).protocol);
  } catch {
    return false;
  }
}

function usageError(message) {
  console.error(`cookie-consent-check: ${message}\n\n${USAGE}`);
  return 2;
}

async function main() {
  let parsed;
  try {
    parsed = parseArgs({ allowPositionals: true, options: OPTIONS });
  } catch (e) {
    return usageError(e.message);
  }
  const { values, positionals } = parsed;
  if (values.help || positionals.length !== 1) {
    console.log(USAGE);
    return values.help ? 0 : 2;
  }
  const url = positionals[0];
  const { CMP_NAMES } = require('../dist/index');
  if (!isHttpUrl(url)) return usageError(`not an http(s) URL: ${url}`);
  if (values.cmp !== 'auto' && !CMP_NAMES.includes(values.cmp)) return usageError(`--cmp must be auto or one of ${CMP_NAMES.join(', ')}, not "${values.cmp}"`);
  if (!/^\d+$/.test(values.timeout)) return usageError(`--timeout must be a whole number of milliseconds, not "${values.timeout}"`);
  const { chromium } = require('@playwright/test');
  const { createConsent, stubTrackers, findViolations, formatReport } = require('../dist/playwright');
  const options = { cmp: values.cmp, timeout: Number(values.timeout) };

  const scenarios = [
    { name: 'no choice', run: async (c) => c.waitForCmp(), strict: true },
    { name: 'deny all', run: async (c) => c.denyAll(), strict: true },
    { name: 'accept all', run: async (c) => c.acceptAll(), strict: false },
    ...values.accept.map((s) => {
      const services = s.split(',').map((x) => x.trim()).filter(Boolean);
      return { name: `accept ${services.join(', ')}`, run: async (c) => c.accept(...services), strict: false };
    }),
  ];

  const browser = await chromium.launch();
  const results = [];
  let failed = false;
  try {
    for (const s of scenarios) {
      const context = await browser.newContext();
      const page = await context.newPage();
      if (values.offline || values['stub-trackers']) await stubTrackers(context, { offline: values.offline });
      const consent = createConsent(page, options);
      let error = null;
      let report = null;
      try {
        await page.goto(url);
        await s.run(consent);
        report = await consent.trackerReport();
      } catch (e) {
        error = e instanceof Error ? e.message : String(e);
      }
      await context.close();
      // After an accept, only hits before the choice count; which vendors may load is the site's call.
      const allow = s.strict || !report ? [] : report.vendors.map((v) => v.id);
      const violations = report ? findViolations(report, { allow }) : [];
      if (error || violations.length) failed = true;
      results.push({ scenario: s.name, error, violations, report, text: report ? formatReport(report, { allow }) : null });
    }
  } finally {
    await browser.close();
  }

  if (values.json) {
    console.log(JSON.stringify(results.map(({ text, ...r }) => r), null, 2));
  } else {
    for (const r of results) {
      const status = r.error ? 'ERROR' : r.violations.length ? 'FAIL' : 'ok';
      console.log(`\n== ${r.scenario}: ${status}`);
      if (r.error) console.log('  ' + r.error);
      for (const v of r.violations) console.log('  - ' + v.message);
      if (r.text) console.log(r.text);
    }
  }
  return failed ? 1 : 0;
}

main().then(
  (code) => process.exit(code),
  (err) => {
    console.error(err);
    process.exit(2);
  },
);
