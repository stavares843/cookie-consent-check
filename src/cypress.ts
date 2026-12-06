/// <reference types="cypress" preserve="true" />
import * as vendors from './vendors';
import * as report from './report';
import * as cmp from './cmp';

interface CyWatch {
  start: number;
  vendors?: vendors.Vendor[];
  requests: report.RawRequest[];
  choice: report.Choice | null;
  atChoice: { cookies: report.RawCookie[]; storage: report.RawStorage[] } | null;
  cmp: cmp.CmpName | null;
}

function hostPattern(list: vendors.Vendor[]): RegExp {
  const hosts = new Set<string>();
  for (const v of list) for (const h of v.hosts) hosts.add(h.split('/')[0].toLowerCase());
  const alt = [...hosts].map((h) => h.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('|');
  return new RegExp('(^|\\.)(' + alt + ')\\.*$');
}

// A namespace compiles to a plain `module.exports` object, so CommonJS and bundler consumers see no `__esModule` flag.
namespace cookieConsentCypress {
  export type TrackerReport = report.TrackerReport;
  export type CheckOptions = report.CheckOptions;
  export type CmpName = cmp.CmpName;

  export interface WatchOptions {
    vendors?: vendors.Vendor[];
    /** Answer tracker requests with an empty response instead of letting them through. */
    stub?: boolean;
  }

  export interface WaitOptions {
    cmp?: cmp.CmpName | 'auto';
    timeout?: number;
  }

  export interface CypressExpectOptions extends report.CheckOptions {
    /** Wait this many ms before reading, so late tags show up. Default 500. */
    settle?: number;
  }

  /** Adds the five `cy` commands; runs on load inside Cypress, exported to register explicitly. */
  export function registerConsentCommands(Cy: Cypress.Cypress): void {
    let w: CyWatch | null = null;
    const current = (): CyWatch => {
      if (!w) throw new Error('cookie-consent-check: call cy.watchTrackers() before cy.visit()');
      return w;
    };
    // Each test watches afresh: a forgotten watchTrackers must not report the previous test's hits.
    Cy.on('test:before:run', () => {
      w = null;
    });

    Cy.Commands.add('watchTrackers', (options?: WatchOptions) => {
      const o = options || {};
      const state: CyWatch = { start: Date.now(), vendors: o.vendors, requests: [], choice: null, atChoice: null, cmp: null };
      w = state;
      const list = o.vendors || vendors.DEFAULT_VENDORS;
      cy.intercept({ hostname: hostPattern(list) }, (req) => {
        if (!vendors.vendorForUrl(req.url, list)) return;
        state.requests.push({
          url: req.url,
          method: req.method,
          resourceType: String(req.resourceType || 'other'),
          time: Date.now() - state.start,
          phase: state.choice ? 'after' : 'before',
        });
        if (o.stub) req.reply({ statusCode: 204, body: '' });
      });
    });

    Cy.Commands.add('waitForCmp', (options?: WaitOptions) => {
      const o = options || {};
      const timeout = o.timeout ?? 10000;
      return cy.window({ log: false }).then({ timeout: timeout + 1000 }, async (win) => {
        const until = Date.now() + timeout;
        for (;;) {
          const found = (await cmp.cmpCall({ op: 'detect' }, win)) as cmp.CmpName[];
          const order = o.cmp && o.cmp !== 'auto' ? [o.cmp] : found;
          for (const name of order) {
            if (found.indexOf(name) !== -1 && (await cmp.within(cmp.cmpCall({ op: 'ready', cmp: name }, win), until - Date.now(), false))) {
              if (w) w.cmp = name;
              Cy.log({ name: 'waitForCmp', message: name });
              return name;
            }
          }
          if (Date.now() > until) throw new Error(`cookie-consent-check: no CMP API ready after ${timeout}ms (found: ${found.join(', ') || 'none'})`);
          await new Promise((r) => setTimeout(r, 100));
        }
      });
    });

    Cy.Commands.add('consent', (action: report.ChoiceAction, services?: string[]) => {
      if (action === 'accept' && !(services && services.length)) throw new Error('cookie-consent-check: consent accept needs at least one service');
      const state = current();
      const pick = state.cmp ? cy.wrap(state.cmp, { log: false }) : cy.waitForCmp();
      return pick.then((name) => {
        const cmpName = name as cmp.CmpName;
        if (cmpName === 'tcf') throw new Error('cookie-consent-check: the IAB TCF v2 API has no command to set consent; make the choice in the UI');
        return cy.getAllCookies({ log: false }).then((cookies) =>
          cy.window({ log: false }).then(async (win) => {
            if (state.choice) throw new Error('cookie-consent-check: a consent choice was already made in this test');
            state.atChoice = report.splitAtChoice(null, { cookies: cookies.map((c) => ({ name: c.name, domain: c.domain })), storage: report.readStorage(win) });
            state.choice = { action, cmp: cmpName, at: Date.now() - state.start, ...(services ? { services } : {}) };
            Cy.log({ name: 'consent', message: `${cmpName} ${action}${services ? ' ' + services.join(', ') : ''}` });
            await cmp.cmpCall({ op: action, cmp: cmpName, services }, win);
          }),
        );
      });
    });

    Cy.Commands.add('trackerReport', (options?: { settle?: number }) => {
      const state = current();
      const settle = options && options.settle !== undefined ? options.settle : 500;
      if (settle) cy.wait(settle, { log: false });
      return cy.getAllCookies({ log: false }).then((all) =>
        cy.window({ log: false }).then((win) => {
          const now = { cookies: all.map((c) => ({ name: c.name, domain: c.domain })), storage: report.readStorage(win) };
          const { cookies, storage } = report.splitAtChoice(state.atChoice, now);
          return report.buildReport({ url: win.location.href, choice: state.choice, requests: state.requests.slice(), cookies, storage }, state.vendors);
        }),
      );
    });

    Cy.Commands.add('expectNoTrackers', (options?: CypressExpectOptions) => {
      const o = options || {};
      return cy.trackerReport({ settle: o.settle }).then((rep) => {
        const violations = report.findViolations(rep, o);
        Cy.log({ name: 'expectNoTrackers', message: violations.length ? violations.length + ' violation(s)' : 'ok' });
        if (violations.length) throw report.violationError(rep, violations, o);
        return rep;
      });
    });
  }

  export const formatReport = report.formatReport;
  export const cmpCall = cmp.cmpCall;
  export const DEFAULT_VENDORS = vendors.DEFAULT_VENDORS;
  export const withVendors = vendors.withVendors;
}

if (typeof Cypress !== 'undefined' && Cypress.Commands) cookieConsentCypress.registerConsentCommands(Cypress);

declare global {
  namespace Cypress {
    interface Chainable<Subject = any> {
      /** Start recording tracker requests. Call before `cy.visit`. */
      watchTrackers(options?: cookieConsentCypress.WatchOptions): Chainable<null>;
      /** Wait until a CMP API is ready; yields its name. */
      waitForCmp(options?: cookieConsentCypress.WaitOptions): Chainable<cookieConsentCypress.CmpName>;
      /** Make a consent choice through the CMP API. `accept` consents to `services` and nothing else. */
      consent(action: 'acceptAll' | 'denyAll'): Chainable<void>;
      consent(action: 'accept', services: string[]): Chainable<void>;
      /** Tracker hits so far, grouped by vendor and by phase. */
      trackerReport(options?: { settle?: number }): Chainable<cookieConsentCypress.TrackerReport>;
      /** Fail with the report when a tracker was active before the choice, or a vendor not in `allow` after it. */
      expectNoTrackers(options?: cookieConsentCypress.CypressExpectOptions): Chainable<cookieConsentCypress.TrackerReport>;
    }
  }
}

export = cookieConsentCypress;
