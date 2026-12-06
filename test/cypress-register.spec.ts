// Unit test of the Cypress commands with a stand-in Cypress object; test/cypress/ runs the real ones in CI.
import { test, expect } from '@playwright/test';

type Fn = (...args: any[]) => any;

/** A stand-in `Cypress` with the commands registered, and `cy` set to `cyStub` until the test ends. */
function registered(cyStub: Record<string, unknown> = {}) {
  const commands: Record<string, Fn> = {};
  const events: Record<string, Fn> = {};
  const Cy = {
    commands,
    events,
    Commands: { add: (name: string, fn: Fn) => (commands[name] = fn) },
    log: () => undefined,
    on: (event: string, fn: Fn) => (events[event] = fn),
  };
  require('cookie-consent-check/cypress').registerConsentCommands(Cy);
  (globalThis as any).cy = cyStub;
  return Cy;
}

test.afterEach(() => {
  delete (globalThis as any).cy;
});

// A synchronous chainable stand-in: a callback returning a chain continues that chain.
const chain = (value: unknown): any => ({
  __chain: true,
  then: (a: unknown, b?: Fn) => {
    const out = ((typeof a === 'function' ? a : b) as Fn)(value);
    return out && out.__chain ? out : chain(out);
  },
});

test('requiring the module outside Cypress registers nothing and throws nothing', () => {
  const mod = require('cookie-consent-check/cypress');
  expect(typeof mod.registerConsentCommands).toBe('function');
});

test('registers the five commands', () => {
  const Cy = registered();
  expect(Object.keys(Cy.commands).sort()).toEqual(['consent', 'expectNoTrackers', 'trackerReport', 'waitForCmp', 'watchTrackers']);
});

test('watchTrackers intercepts only tracker hosts and records them by phase', () => {
  let matcher: { hostname: RegExp } | undefined;
  let handler: Fn | undefined;
  const Cy = registered({ intercept: (m: { hostname: RegExp }, h: Fn) => ((matcher = m), (handler = h)) });
  Cy.commands.watchTrackers({ stub: true });
  expect(matcher!.hostname.test('region1.google-analytics.com')).toBe(true);
  expect(matcher!.hostname.test('region1.google-analytics.com.')).toBe(true);
  expect(matcher!.hostname.test('www.facebook.com')).toBe(true);
  expect(matcher!.hostname.test('shop.test')).toBe(false);
  expect(matcher!.hostname.test('notgoogle-analytics.com')).toBe(false);
  const replies: unknown[] = [];
  handler!({ url: 'https://www.facebook.com/some-page', method: 'GET', resourceType: 'document', reply: (r: unknown) => replies.push(r) });
  handler!({ url: 'https://www.facebook.com/tr?id=1', method: 'GET', resourceType: 'image', reply: (r: unknown) => replies.push(r) });
  expect(replies).toEqual([{ statusCode: 204, body: '' }]);
});

test('trackerReport and expectNoTrackers read requests, cookies and storage', async () => {
  let handler: Fn | undefined;
  const win = {
    location: { href: 'http://127.0.0.1/uc-v3' },
    localStorage: { length: 1, key: () => 'ajs_anonymous_id' },
    sessionStorage: { length: 0, key: () => null },
  };
  const Cy = registered({
    intercept: (_m: unknown, h: Fn) => (handler = h),
    wait: () => undefined,
    getAllCookies: () => chain([{ name: '_ga', domain: '127.0.0.1' }, { name: 'session', domain: '127.0.0.1' }]),
    window: () => chain(win),
    trackerReport: (o: unknown) => Cy.commands.trackerReport(o),
  });
  Cy.commands.watchTrackers();
  handler!({ url: 'https://www.googletagmanager.com/gtag/js?id=G-1', method: 'GET', resourceType: 'script' });
  let rep: any;
  Cy.commands.trackerReport({ settle: 0 }).then((r: unknown) => (rep = r));
  expect(rep.vendors.map((v: { id: string }) => v.id)).toEqual(['google-analytics', 'google-tag-manager', 'segment']);
  expect(rep.vendors[0].before.cookies).toEqual([{ name: '_ga', domain: '127.0.0.1', phase: 'before' }]);
  expect(() => Cy.commands.expectNoTrackers({ settle: 0 })).toThrow(/3 consent violations[\s\S]*Segment active before any consent choice \(1 storage key\)/);
});

test('waitForCmp times out when the CMP readiness never settles', async () => {
  const win = { __ucCmp: { isInitialized: () => new Promise(() => {}) } };
  const Cy = registered({ window: () => chain(win) });
  let pending: Promise<unknown> | undefined;
  Cy.commands.waitForCmp({ timeout: 200 }).then((p: Promise<unknown>) => (pending = p));
  await expect(pending!).rejects.toThrow('no CMP API ready after 200ms (found: usercentrics)');
});

test('a new test starts with no watch, so a forgotten watchTrackers is reported', () => {
  const Cy = registered({ intercept: () => undefined });
  Cy.commands.watchTrackers();
  Cy.events['test:before:run']();
  expect(() => Cy.commands.trackerReport({ settle: 0 })).toThrow('call cy.watchTrackers() before cy.visit()');
});

test('consent accept with no services is refused before anything is sent', () => {
  const calls: unknown[] = [];
  const win = { Cookiebot: { consent: {}, submitCustomConsent: (...a: unknown[]) => calls.push(a) }, localStorage: { length: 0 }, sessionStorage: { length: 0 } };
  const Cy = registered({
    intercept: () => undefined,
    wrap: (v: unknown) => chain(v),
    waitForCmp: () => chain('cookiebot'),
    getAllCookies: () => chain([]),
    window: () => chain(win),
  });
  Cy.commands.watchTrackers();
  expect(() => Cy.commands.consent('accept', [])).toThrow('accept needs at least one service');
  expect(calls).toEqual([]);
});
