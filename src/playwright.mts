import cjs from './playwright.js';

export const {
  test,
  withConsent,
  createConsent,
  Consent,
  watchTrackers,
  markChoice,
  trackerReport,
  expectNoTrackers,
  stubTrackers,
  DEFAULT_VENDORS,
  withVendors,
  formatReport,
  findViolations,
  expect,
  cmpCall,
} = cjs;
export type {
  Vendor,
  VendorCategory,
  TrackerReport,
  VendorHits,
  Hits,
  Choice,
  CheckOptions,
  Violation,
  CmpName,
  ReportOptions,
  ExpectOptions,
  ConsentActions,
  ConsentOptions,
  ConsentFixtures,
} from './playwright.js';
export default cjs;
