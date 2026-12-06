import cjs from './index.js';

export const {
  DEFAULT_VENDORS,
  withVendors,
  vendorForUrl,
  vendorForCookie,
  vendorForStorageKey,
  buildReport,
  findViolations,
  formatReport,
  cmpCall,
  CMP_NAMES,
} = cjs;
export type {
  Vendor,
  VendorCategory,
  Phase,
  ChoiceAction,
  Choice,
  RawRequest,
  RawCookie,
  RawStorage,
  RawObservations,
  Hits,
  VendorHits,
  TrackerReport,
  CheckOptions,
  Violation,
  CmpName,
  CmpOp,
  CmpCallArgs,
} from './index.js';
export default cjs;
