import * as vendors from './vendors';
import * as report from './report';
import * as cmp from './cmp';

// A namespace compiles to a plain `module.exports` object, so CommonJS and bundler consumers see no `__esModule` flag.
namespace cookieConsentCheck {
  export type Vendor = vendors.Vendor;
  export type VendorCategory = vendors.VendorCategory;
  export type Phase = report.Phase;
  export type ChoiceAction = report.ChoiceAction;
  export type Choice = report.Choice;
  export type RawRequest = report.RawRequest;
  export type RawCookie = report.RawCookie;
  export type RawStorage = report.RawStorage;
  export type RawObservations = report.RawObservations;
  export type Hits = report.Hits;
  export type VendorHits = report.VendorHits;
  export type TrackerReport = report.TrackerReport;
  export type CheckOptions = report.CheckOptions;
  export type Violation = report.Violation;
  export type CmpName = cmp.CmpName;
  export type CmpOp = cmp.CmpOp;
  export type CmpCallArgs = cmp.CmpCallArgs;

  export const DEFAULT_VENDORS = vendors.DEFAULT_VENDORS;
  export const withVendors = vendors.withVendors;
  export const vendorForUrl = vendors.vendorForUrl;
  export const vendorForCookie = vendors.vendorForCookie;
  export const vendorForStorageKey = vendors.vendorForStorageKey;
  export const buildReport = report.buildReport;
  export const findViolations = report.findViolations;
  export const formatReport = report.formatReport;
  /** Runs in the browser. Pass `win` to drive another window (Cypress passes the app's). */
  export const cmpCall = cmp.cmpCall;
  export const CMP_NAMES = cmp.CMP_NAMES;
}

export = cookieConsentCheck;
