import type { BrowserContext, Fixtures, Page, PlaywrightTestArgs, Request, Route, TestType } from '@playwright/test';
import * as vendors from './vendors';
import * as report from './report';
import * as cmp from './cmp';

type Vendor = vendors.Vendor;

interface Watch {
  start: number;
  lastRequest: number;
  requests: report.RawRequest[];
  choice: report.Choice | null;
  cookiesAtChoice: report.RawCookie[] | null;
  storageAtChoice: report.RawStorage[] | null;
  record(url: string, method: string, resourceType: string): void;
}

const watches = new WeakMap<Page, Watch>();

function readStorage(): { key: string; area: 'localStorage' | 'sessionStorage' }[] {
  const out: { key: string; area: 'localStorage' | 'sessionStorage' }[] = [];
  for (const area of ['localStorage', 'sessionStorage'] as const) {
    try {
      const s = window[area];
      for (let i = 0; i < s.length; i++) out.push({ key: s.key(i) as string, area });
    } catch {
      // Storage can be disabled or blocked for opaque origins.
    }
  }
  return out;
}

function readResourceTiming(): { url: string; resourceType: string; time: number }[] {
  return performance.getEntriesByType('resource').map((e) => ({
    url: e.name,
    resourceType: (e as PerformanceResourceTiming).initiatorType,
    time: e.startTime,
  }));
}

async function snapshotCookies(page: Page): Promise<{ name: string; domain: string }[]> {
  return (await page.context().cookies()).map((c) => ({ name: c.name, domain: c.domain }));
}

async function snapshotStorage(page: Page): Promise<{ key: string; area: 'localStorage' | 'sessionStorage' }[]> {
  try {
    return await page.evaluate(readStorage);
  } catch {
    return [];
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function call(page: Page, args: cmp.CmpCallArgs): Promise<unknown> {
  return page.evaluate(cmp.cmpCall, args);
}

// A namespace compiles to a plain `module.exports` object, so CommonJS and bundler consumers see no `__esModule` flag.
namespace cookieConsentPlaywright {
  export type Vendor = vendors.Vendor;
  export type VendorCategory = vendors.VendorCategory;
  export type TrackerReport = report.TrackerReport;
  export type VendorHits = report.VendorHits;
  export type Hits = report.Hits;
  export type Choice = report.Choice;
  export type CheckOptions = report.CheckOptions;
  export type Violation = report.Violation;
  export type CmpName = cmp.CmpName;

  export interface ReportOptions {
    /** The vendor list to classify against. Default: the bundled list. */
    vendors?: Vendor[];
    /** Wait until no request has started for this many ms (at most 5s) before reading. Default 500; `false` reads at once. */
    settle?: number | false;
  }

  export interface ExpectOptions extends report.CheckOptions, ReportOptions {}

  export interface ConsentActions {
    acceptAll?: (page: Page) => Promise<void>;
    denyAll?: (page: Page) => Promise<void>;
    accept?: (page: Page, services: string[]) => Promise<void>;
  }

  export interface ConsentOptions {
    /** Which CMP API to drive. Default `auto`: the first one found ready. */
    cmp?: cmp.CmpName | 'auto';
    vendors?: Vendor[];
    /** How long `waitForCmp` waits, in ms. Default 10000. */
    timeout?: number;
    /** Your own steps for a choice, used instead of the CMP API (needed for plain TCF). */
    actions?: ConsentActions;
  }

  /** Starts recording requests in `page`'s browser context. Call before `page.goto`; the `consent` fixture does it for you. */
  export function watchTrackers(page: Page): void {
    if (watches.has(page)) return;
    const w: Watch = {
      start: Date.now(),
      lastRequest: Date.now(),
      requests: [],
      choice: null,
      cookiesAtChoice: null,
      storageAtChoice: null,
      record(url, method, resourceType) {
        w.lastRequest = Date.now();
        w.requests.push({ url, method, resourceType, time: Date.now() - w.start, phase: w.choice ? 'after' : 'before' });
      },
    };
    watches.set(page, w);
    // The whole context is one visitor: popups and service workers count, as its cookies do.
    const context = page.context();
    context.on('request', (req: Request) => w.record(req.url(), req.method(), req.resourceType()));
    // A socket answered by routeWebSocket (as stubTrackers does) fires no event; stubTrackers records it instead.
    const sockets = (p: Page) => p.on('websocket', (ws) => w.record(ws.url(), 'GET', 'websocket'));
    context.pages().forEach(sockets);
    context.on('page', sockets);
  }

  /** Splits what follows into the `after` phase. Snapshots cookies and storage first. */
  export async function markChoice(page: Page, choice: Omit<report.Choice, 'at'>): Promise<void> {
    watchTrackers(page);
    const w = watches.get(page)!;
    if (w.choice) throw new Error('cookie-consent-check: a consent choice was already made on this page; use a fresh page per scenario');
    const cookies = await snapshotCookies(page);
    const storage = await snapshotStorage(page);
    w.cookiesAtChoice = cookies.map((c) => ({ ...c, phase: 'before' as const }));
    w.storageAtChoice = storage.map((s) => ({ ...s, phase: 'before' as const }));
    w.choice = { ...choice, at: Date.now() - w.start };
  }

  /** Tracker requests, cookies and storage keys on `page`, grouped by vendor and by phase. */
  export async function trackerReport(page: Page, options: ReportOptions = {}): Promise<report.TrackerReport> {
    const w = watches.get(page);
    const settle = options.settle === undefined ? 500 : options.settle;
    if (settle !== false) {
      // Request events reach Node late, so wait the full quiet period from now as well as from the last request.
      const began = Date.now();
      const until = began + 5000;
      while ((Date.now() - began < settle || (w && Date.now() - w.lastRequest < settle)) && Date.now() < until) await sleep(50);
    }
    const key = (c: { name: string; domain: string }) => c.name + '\u0000' + c.domain;
    const skey = (s: { key: string; area: string }) => s.area + '\u0000' + s.key;
    const nowCookies = await snapshotCookies(page);
    const nowStorage = await snapshotStorage(page);
    let requests: report.RawRequest[];
    if (w) requests = w.requests.slice();
    else {
      // Not watched from the start: fall back to what the page's resource timing still lists.
      const entries = await page.evaluate(readResourceTiming).catch(() => []);
      requests = entries.map((e) => ({ ...e, method: 'GET', phase: 'before' as const }));
    }
    let cookies: report.RawCookie[];
    let storage: report.RawStorage[];
    if (w && w.cookiesAtChoice && w.storageAtChoice) {
      const seenC = new Set(w.cookiesAtChoice.map(key));
      const seenS = new Set(w.storageAtChoice.map(skey));
      cookies = w.cookiesAtChoice.concat(nowCookies.filter((c) => !seenC.has(key(c))).map((c) => ({ ...c, phase: 'after' as const })));
      storage = w.storageAtChoice.concat(nowStorage.filter((s) => !seenS.has(skey(s))).map((s) => ({ ...s, phase: 'after' as const })));
    } else {
      cookies = nowCookies.map((c) => ({ ...c, phase: 'before' as const }));
      storage = nowStorage.map((s) => ({ ...s, phase: 'before' as const }));
    }
    return report.buildReport({ url: page.url(), choice: w ? w.choice : null, requests, cookies, storage }, options.vendors);
  }

  /** Fails on any tracker before the choice, or one not in `allow` after it; `err.report` holds the report. */
  export async function expectNoTrackers(page: Page, options: ExpectOptions = {}): Promise<report.TrackerReport> {
    const rep = await trackerReport(page, options);
    const violations = report.findViolations(rep, options);
    if (violations.length) {
      const n = violations.length;
      const err = new Error(
        `cookie-consent-check: ${n} consent violation${n === 1 ? '' : 's'}\n` +
          violations.map((v) => '  - ' + v.message).join('\n') +
          '\n\n' +
          report.formatReport(rep, options),
      ) as Error & { report: report.TrackerReport; violations: report.Violation[] };
      err.report = rep;
      err.violations = violations;
      throw err;
    }
    return rep;
  }

  export class Consent {
    /** The CMP being driven, once `waitForCmp` has found it. */
    cmp: cmp.CmpName | null = null;

    constructor(
      readonly page: Page,
      readonly options: ConsentOptions = {},
    ) {
      watchTrackers(page);
    }

    /** Waits until a CMP API is ready and returns its name. */
    async waitForCmp(options: { timeout?: number } = {}): Promise<cmp.CmpName> {
      const timeout = options.timeout ?? this.options.timeout ?? 10000;
      const wanted = this.options.cmp && this.options.cmp !== 'auto' ? [this.options.cmp] : null;
      const until = Date.now() + timeout;
      let found: string[] = [];
      for (;;) {
        try {
          found = (await call(this.page, { op: 'detect' })) as string[];
          for (const name of (wanted || found) as cmp.CmpName[]) {
            // A CMP whose readiness promise never settles must not outlast the timeout.
            if (found.indexOf(name) !== -1 && (await cmp.within(call(this.page, { op: 'ready', cmp: name }), until - Date.now(), false))) {
              this.cmp = name;
              return name;
            }
          }
        } catch {
          // The page may be navigating; try again.
        }
        if (Date.now() > until) {
          throw new Error(
            `cookie-consent-check: no ${wanted ? wanted[0] : 'CMP'} API ready after ${timeout}ms` +
              (found.length ? ` (present but not ready: ${found.join(', ')})` : ' (none found on the page)'),
          );
        }
        await sleep(100);
      }
    }

    /** Accepts every purpose, vendor and service. */
    acceptAll(): Promise<void> {
      return this.choose('acceptAll');
    }

    /** Refuses everything that is not strictly necessary. */
    denyAll(): Promise<void> {
      return this.choose('denyAll');
    }

    /** Consents to these services and nothing else; what a service is depends on the CMP (see the README). */
    async accept(...services: string[]): Promise<void> {
      if (!services.length) throw new Error('cookie-consent-check: accept() needs at least one service');
      return this.choose('accept', services);
    }

    /** The CMP's own view of the current consent, as its API reports it. */
    async state(): Promise<unknown> {
      const name = this.cmp || (await this.waitForCmp());
      return call(this.page, { op: 'state', cmp: name });
    }

    trackerReport(options: ReportOptions = {}): Promise<report.TrackerReport> {
      return trackerReport(this.page, { vendors: this.options.vendors, ...options });
    }

    expectNoTrackers(options: ExpectOptions = {}): Promise<report.TrackerReport> {
      return expectNoTrackers(this.page, { vendors: this.options.vendors, ...options });
    }

    private async choose(action: report.ChoiceAction, services?: string[]): Promise<void> {
      const name = this.cmp || (await this.waitForCmp());
      await markChoice(this.page, { action, cmp: name, ...(services ? { services } : {}) });
      const custom = this.options.actions && this.options.actions[action];
      if (custom) await (custom as (p: Page, s?: string[]) => Promise<void>)(this.page, services);
      else await call(this.page, { op: action, cmp: name, services });
      if (name === 'tcf') await this.waitForTcfChoice();
    }

    private async waitForTcfChoice(): Promise<void> {
      const until = Date.now() + (this.options.timeout ?? 10000);
      while (Date.now() < until) {
        const s = (await cmp.within(call(this.page, { op: 'state', cmp: 'tcf' }), until - Date.now(), null)) as { eventStatus?: string } | null;
        if (s && s.eventStatus === 'useractioncomplete') return;
        await sleep(100);
      }
      throw new Error('cookie-consent-check: the TCF API never reported useractioncomplete after the consent action');
    }
  }

  export function createConsent(page: Page, options: ConsentOptions = {}): Consent {
    return new Consent(page, options);
  }

  /** Adds the `consent` fixture, and the `consentOptions` option, to your own `test`. */
  export function withConsent<T extends PlaywrightTestArgs, W extends {}>(base: TestType<T, W>): TestType<T & ConsentFixtures, W> {
    const fixtures: Fixtures<ConsentFixtures, {}, PlaywrightTestArgs> = {
      consentOptions: [{}, { option: true }],
      consent: async ({ page, consentOptions }, use) => {
        await use(new Consent(page, consentOptions));
      },
    };
    // The generic base cannot be checked against the mapped Fixtures type; the concrete one above is.
    return (base as unknown as TestType<PlaywrightTestArgs, {}>).extend<ConsentFixtures>(fixtures) as unknown as TestType<T & ConsentFixtures, W>;
  }

  export interface ConsentFixtures {
    consent: Consent;
    consentOptions: ConsentOptions;
  }

  /** `test` from `@playwright/test` with the `consent` fixture. */
  export const test = withConsent((require('@playwright/test') as typeof import('@playwright/test')).test);

  /** Answers tracker requests with an empty response; `offline` also aborts every other non-localhost request. */
  export async function stubTrackers(target: Page | BrowserContext, options: { vendors?: Vendor[]; offline?: boolean } = {}): Promise<void> {
    const local = (url: string) => ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname);
    await target.route('**/*', async (route: Route) => {
      const req = route.request();
      if (vendors.vendorForUrl(req.url(), options.vendors)) {
        const script = req.resourceType() === 'script';
        await route.fulfill({ status: script ? 200 : 204, contentType: script ? 'text/javascript' : 'text/plain', headers: { 'access-control-allow-origin': '*' }, body: '' });
        return;
      }
      if (options.offline && !local(req.url()) && !req.url().startsWith('data:')) {
        await route.abort('blockedbyclient');
        return;
      }
      await route.fallback();
    });
    // routeWebSocket arrived in Playwright 1.48; older versions leave sockets alone.
    if (typeof target.routeWebSocket !== 'function') return;
    const blocked = { code: 1008, reason: 'blocked by cookie-consent-check' };
    await target.routeWebSocket(/.*/, (ws) => {
      if (vendors.vendorForUrl(ws.url(), options.vendors)) {
        const pages = ('pages' in target ? target : target.context()).pages();
        for (const p of pages) watches.get(p)?.record(ws.url(), 'GET', 'websocket');
        void ws.close(blocked);
        return;
      }
      if (options.offline && !local(ws.url())) void ws.close(blocked);
      else ws.connectToServer();
    });
  }

  export const DEFAULT_VENDORS = vendors.DEFAULT_VENDORS;
  export const withVendors = vendors.withVendors;
  export const formatReport = report.formatReport;
  export const findViolations = report.findViolations;
  export const cmpCall = cmp.cmpCall;
  /** `expect` from `@playwright/test`, so one import gives both. */
  export const expect = (require('@playwright/test') as typeof import('@playwright/test')).expect;
}

export = cookieConsentPlaywright;
