// An ESM consumer: named and default imports from every entry point.
import core, { DEFAULT_VENDORS, withVendors, buildReport, findViolations, formatReport, type Vendor, type TrackerReport } from 'cookie-consent-check';
import pw, { test, withConsent, expectNoTrackers, trackerReport, stubTrackers, type ConsentOptions } from 'cookie-consent-check/playwright';
import cy, { registerConsentCommands } from 'cookie-consent-check/cypress';
import { test as base } from '@playwright/test';

const extra: Vendor = { id: 'acme', name: 'Acme', category: 'analytics', hosts: ['acme.test'], cookies: ['acme_*'] };
const vendors: Vendor[] = withVendors([extra], DEFAULT_VENDORS);
const rep: TrackerReport = buildReport({ url: '/', choice: null, requests: [], cookies: [], storage: [] }, vendors);
const text: string = formatReport(rep) + core.formatReport(rep, { allow: ['acme'] }) + pw.formatReport(rep);
const n: number = findViolations(rep, { allow: ['acme'], require: ['acme'] }).length;
const options: ConsentOptions = { cmp: 'onetrust', timeout: 5000, actions: { denyAll: async (page) => void (await page.click('#reject')) } };

test.use({ consentOptions: options });
test('types', async ({ page, consent }) => {
  await stubTrackers(page, { offline: true });
  const name: 'usercentrics' | 'onetrust' | 'cookiebot' | 'tcf' = await consent.waitForCmp({ timeout: 1000 });
  await consent.accept('C0002', 'C0004');
  const r: TrackerReport = await consent.expectNoTrackers({ allow: ['google-analytics'] });
  const r2: TrackerReport = await expectNoTrackers(page, { settle: false });
  const r3: TrackerReport = await trackerReport(page, { vendors });
  return [name, r, r2, r3];
});

const mine = withConsent(base.extend<{ loggedIn: boolean }>({ loggedIn: true }));
mine('own base', async ({ consent, loggedIn }) => {
  await consent.denyAll();
  return loggedIn;
});

const fns = [registerConsentCommands, cy.registerConsentCommands];
export { text, n, fns };
