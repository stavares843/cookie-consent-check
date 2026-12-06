import { DEFAULT_VENDORS, vendorForCookie, vendorForStorageKey, vendorForUrl, type Vendor, type VendorCategory } from './vendors';

export type Phase = 'before' | 'after';
export type ChoiceAction = 'acceptAll' | 'denyAll' | 'accept';

export interface Choice {
  action: ChoiceAction;
  /** The services, categories or purposes passed to `accept`. */
  services?: string[];
  cmp: string;
  /** Milliseconds since watching started. */
  at: number;
}

export interface RawRequest {
  url: string;
  method: string;
  resourceType: string;
  /** Milliseconds since watching started. */
  time: number;
  phase: Phase;
}

export interface RawCookie {
  name: string;
  domain: string;
  phase: Phase;
}

export interface RawStorage {
  key: string;
  area: 'localStorage' | 'sessionStorage';
  phase: Phase;
}

export interface RawObservations {
  url: string;
  choice: Choice | null;
  requests: RawRequest[];
  cookies: RawCookie[];
  storage: RawStorage[];
}

export interface Hits {
  requests: RawRequest[];
  cookies: RawCookie[];
  storage: RawStorage[];
}

export interface VendorHits {
  id: string;
  name: string;
  category: VendorCategory;
  before: Hits;
  after: Hits;
}

export interface TrackerReport {
  url: string;
  choice: Choice | null;
  /** One entry per vendor seen, in the order of the vendor list. */
  vendors: VendorHits[];
}

export interface CheckOptions {
  /** Vendor ids allowed after the consent choice. Hits before the choice are never allowed. */
  allow?: string[];
  /** Vendor ids that must have loaded after the choice, to prove an accept took effect. */
  require?: string[];
}

export interface Violation {
  vendor: string;
  message: string;
}

const empty = (): Hits => ({ requests: [], cookies: [], storage: [] });
const count = (h: Hits) => h.requests.length + h.cookies.length + h.storage.length;

/** Groups raw observations by vendor; anything no vendor claims is dropped. */
export function buildReport(raw: RawObservations, vendors: Vendor[] = DEFAULT_VENDORS): TrackerReport {
  const groups = new Map<string, VendorHits>();
  const slot = (v: Vendor, phase: Phase): Hits => {
    let g = groups.get(v.id);
    if (!g) {
      g = { id: v.id, name: v.name, category: v.category, before: empty(), after: empty() };
      groups.set(v.id, g);
    }
    return g[phase];
  };
  for (const r of raw.requests) {
    const v = vendorForUrl(r.url, vendors);
    if (v) slot(v, r.phase).requests.push(r);
  }
  for (const c of raw.cookies) {
    const v = vendorForCookie(c.name, vendors);
    if (v) slot(v, c.phase).cookies.push(c);
  }
  for (const s of raw.storage) {
    const v = vendorForStorageKey(s.key, vendors);
    if (v) slot(v, s.phase).storage.push(s);
  }
  const order = new Map(vendors.map((v, i) => [v.id, i]));
  const list = [...groups.values()].sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  return { url: raw.url, choice: raw.choice, vendors: list };
}

/** What breaks the rule "nothing before a choice, only allowed vendors after it". */
export function findViolations(report: TrackerReport, options: CheckOptions = {}): Violation[] {
  const allow = new Set(options.allow || []);
  const out: Violation[] = [];
  for (const v of report.vendors) {
    const before = count(v.before);
    const after = count(v.after);
    if (before) {
      const when = report.choice ? `before the ${report.choice.action} choice` : 'before any consent choice';
      out.push({ vendor: v.id, message: `${v.name} active ${when} (${describe(v.before)})` });
    }
    if (after && !allow.has(v.id)) {
      out.push({ vendor: v.id, message: `${v.name} active after ${report.choice!.action} without being allowed (${describe(v.after)})` });
    }
  }
  for (const id of options.require || []) {
    const v = report.vendors.find((x) => x.id === id);
    if (!v || !count(v.after)) {
      out.push({ vendor: id, message: `${id} was required to load after the choice and did not` });
    }
  }
  return out;
}

type StorageKey = Omit<RawStorage, 'phase'>;
type CookieKey = Omit<RawCookie, 'phase'>;

/** localStorage and sessionStorage keys of `win`; self-contained so it can be serialised into the page. */
export function readStorage(win?: Window): StorageKey[] {
  const w = win || window;
  const out: StorageKey[] = [];
  for (const area of ['localStorage', 'sessionStorage'] as const) {
    try {
      const s = w[area];
      for (let i = 0; i < s.length; i++) out.push({ key: s.key(i) as string, area });
    } catch {
      // Storage can be disabled or blocked for opaque origins.
    }
  }
  return out;
}

/** Cookies and storage keys by phase: what existed at the choice is `before`, anything new since is `after`. */
export function splitAtChoice(
  atChoice: { cookies: RawCookie[]; storage: RawStorage[] } | null,
  now: { cookies: CookieKey[]; storage: StorageKey[] },
): { cookies: RawCookie[]; storage: RawStorage[] } {
  if (!atChoice) {
    return { cookies: now.cookies.map((c) => ({ ...c, phase: 'before' })), storage: now.storage.map((s) => ({ ...s, phase: 'before' })) };
  }
  const ckey = (c: CookieKey) => c.name + '\u0000' + c.domain;
  const skey = (s: StorageKey) => s.area + '\u0000' + s.key;
  const seenC = new Set(atChoice.cookies.map(ckey));
  const seenS = new Set(atChoice.storage.map(skey));
  return {
    cookies: atChoice.cookies.concat(now.cookies.filter((c) => !seenC.has(ckey(c))).map((c) => ({ ...c, phase: 'after' }))),
    storage: atChoice.storage.concat(now.storage.filter((s) => !seenS.has(skey(s))).map((s) => ({ ...s, phase: 'after' }))),
  };
}

/** The error `expectNoTrackers` throws: the violations, then the full report. */
export function violationError(rep: TrackerReport, violations: Violation[], options: CheckOptions): Error & { report: TrackerReport; violations: Violation[] } {
  const n = violations.length;
  const err = new Error(
    `cookie-consent-check: ${n} consent violation${n === 1 ? '' : 's'}\n` + violations.map((v) => '  - ' + v.message).join('\n') + '\n\n' + formatReport(rep, options),
  ) as Error & { report: TrackerReport; violations: Violation[] };
  err.report = rep;
  err.violations = violations;
  return err;
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

function describe(h: Hits): string {
  const parts: string[] = [];
  if (h.requests.length) parts.push(plural(h.requests.length, 'request'));
  if (h.cookies.length) parts.push(plural(h.cookies.length, 'cookie'));
  if (h.storage.length) parts.push(plural(h.storage.length, 'storage key'));
  return parts.join(', ');
}

function shortUrl(url: string): string {
  try {
    const u = new URL(url);
    const path = u.pathname.length > 40 ? u.pathname.slice(0, 39) + '…' : u.pathname;
    return u.host + path;
  } catch {
    return url;
  }
}

function hitLines(h: Hits, indent: string): string[] {
  const lines: string[] = [];
  for (const r of h.requests) lines.push(`${indent}request  ${r.method} ${shortUrl(r.url)}  (${r.resourceType}, ${Math.round(r.time)}ms)`);
  const seen = new Set<string>();
  for (const c of h.cookies) {
    const key = c.name + '@' + c.domain;
    if (seen.has(key)) continue;
    seen.add(key);
    lines.push(`${indent}cookie   ${c.name}  (${c.domain})`);
  }
  for (const s of h.storage) lines.push(`${indent}storage  ${s.key}  (${s.area})`);
  return lines;
}

/** A plain-text report: one block per vendor, its hits split by phase. */
export function formatReport(report: TrackerReport, options: CheckOptions = {}): string {
  const allow = new Set(options.allow || []);
  const choice = report.choice;
  const head = choice
    ? `${report.url}  (${choice.cmp}: ${choice.action}${choice.services ? ' ' + choice.services.join(', ') : ''} at ${Math.round(choice.at)}ms)`
    : `${report.url}  (no consent choice made)`;
  const lines = [head];
  if (!report.vendors.length) {
    lines.push('  no tracker activity');
    return lines.join('\n');
  }
  for (const v of report.vendors) {
    const bad = count(v.before) > 0 || (count(v.after) > 0 && !allow.has(v.id));
    lines.push(`  ${bad ? '✗' : '✓'} ${v.name} [${v.id}, ${v.category}]${allow.has(v.id) ? ' allowed after choice' : ''}`);
    if (count(v.before)) {
      lines.push(`      before ${choice ? 'choice' : 'any choice'}:`);
      lines.push(...hitLines(v.before, '        '));
    }
    if (count(v.after)) {
      lines.push('      after choice:');
      lines.push(...hitLines(v.after, '        '));
    }
  }
  return lines.join('\n');
}
