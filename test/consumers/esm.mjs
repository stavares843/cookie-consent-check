// Run by test/package.spec.ts: every entry, imported by name from ESM.
import core, { DEFAULT_VENDORS, vendorForUrl, cmpCall, CMP_NAMES } from 'cookie-consent-check';
import pw, { test, expectNoTrackers, trackerReport, stubTrackers, Consent } from 'cookie-consent-check/playwright';
import cy, { registerConsentCommands } from 'cookie-consent-check/cypress';

console.log(
  [
    typeof core.buildReport,
    DEFAULT_VENDORS.length > 10,
    vendorForUrl('https://www.google-analytics.com/g/collect').id,
    typeof cmpCall,
    CMP_NAMES.join('+'),
    typeof test.extend,
    typeof expectNoTrackers,
    typeof trackerReport,
    typeof stubTrackers,
    typeof Consent,
    pw.DEFAULT_VENDORS === DEFAULT_VENDORS,
    typeof registerConsentCommands,
    typeof cy.formatReport,
  ].join(','),
);
