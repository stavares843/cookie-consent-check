// A CommonJS consumer: require-style imports from every entry point, and the Cypress chainables.
import core = require('cookie-consent-check');
import pw = require('cookie-consent-check/playwright');
import cy = require('cookie-consent-check/cypress');

const vendors: core.Vendor[] = core.withVendors([{ id: 'acme', name: 'Acme', category: 'analytics', hosts: ['acme.test'] }]);
const hit: core.Vendor | null = core.vendorForUrl('https://acme.test/x', vendors);
const names: core.CmpName[] = core.CMP_NAMES;
const fns = [pw.expectNoTrackers, pw.trackerReport, pw.createConsent, cy.registerConsentCommands, cy.cmpCall];

function cypressUsage(): void {
  cy.registerConsentCommands(Cypress);
  globalThis.cy.watchTrackers({ stub: true });
  globalThis.cy.waitForCmp({ cmp: 'cookiebot' }).then((name: core.CmpName) => name);
  globalThis.cy.consent('accept', ['statistics']);
  globalThis.cy.consent('denyAll');
  globalThis.cy.expectNoTrackers({ allow: ['google-analytics'] }).then((r: core.TrackerReport) => r.vendors.length);
}

export { hit, names, fns, cypressUsage };
