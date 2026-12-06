// Node-only checks of the classifiers, the report and the violation rules.
import { test, expect } from '@playwright/test';
import {
  DEFAULT_VENDORS,
  withVendors,
  vendorForUrl,
  vendorForCookie,
  vendorForStorageKey,
  buildReport,
  findViolations,
  formatReport,
  type RawObservations,
} from 'cookie-consent-check';

const id = (v: { id: string } | null) => (v ? v.id : null);

test('request hosts match the host and its subdomains, not look-alikes', () => {
  expect(id(vendorForUrl('https://region1.google-analytics.com/g/collect?v=2'))).toBe('google-analytics');
  expect(id(vendorForUrl('https://www.googletagmanager.com/gtm.js?id=GTM-X'))).toBe('google-tag-manager');
  expect(id(vendorForUrl('https://x.clarity.ms/collect'))).toBe('microsoft-clarity');
  expect(id(vendorForUrl('https://bat.bing.com/bat.js'))).toBe('microsoft-ads');
  expect(id(vendorForUrl('https://notgoogle-analytics.com/x'))).toBe(null);
  expect(id(vendorForUrl('https://google-analytics.com.evil.test/x'))).toBe(null);
  expect(id(vendorForUrl('https://www.google-analytics.com./g/collect'))).toBe('google-analytics');
  expect(id(vendorForUrl('https://www.facebook.com./tr?id=1'))).toBe('meta-pixel');
  expect(id(vendorForUrl('data:text/plain,google-analytics.com'))).toBe(null);
  expect(id(vendorForUrl('not a url'))).toBe(null);
});

test('host-and-path entries need the path too', () => {
  expect(id(vendorForUrl('https://www.facebook.com/tr?id=1&ev=PageView'))).toBe('meta-pixel');
  expect(id(vendorForUrl('https://www.facebook.com/tr/?id=1'))).toBe('meta-pixel');
  expect(id(vendorForUrl('https://www.facebook.com/some-page'))).toBe(null);
  expect(id(vendorForUrl('https://www.facebook.com/tracking'))).toBe(null);
  expect(id(vendorForUrl('https://www.google.com/pagead/1p-conversion/1/'))).toBe('google-ads');
  expect(id(vendorForUrl('https://www.google.com/search?q=x'))).toBe(null);
});

test('cookie and storage names match globs, the most specific one winning', () => {
  expect(id(vendorForCookie('_ga'))).toBe('google-analytics');
  expect(id(vendorForCookie('_ga_ABC123'))).toBe('google-analytics');
  expect(id(vendorForCookie('_gcl_au'))).toBe('google-ads');
  expect(id(vendorForCookie('_fbp'))).toBe('meta-pixel');
  expect(id(vendorForCookie('_hjSessionUser_123'))).toBe('hotjar');
  expect(id(vendorForCookie('mp_abc_mixpanel'))).toBe('mixpanel');
  expect(id(vendorForCookie('_pk_id.1.abcd'))).toBe('matomo');
  expect(id(vendorForCookie('session'))).toBe(null);
  expect(id(vendorForCookie('_gac'))).toBe(null);
  expect(id(vendorForStorageKey('ajs_anonymous_id'))).toBe('segment');
  expect(id(vendorForStorageKey('_uetvid'))).toBe('microsoft-ads');
  expect(id(vendorForStorageKey('cart'))).toBe(null);
});

test('every bundled vendor is well formed and has a unique id', () => {
  const ids = DEFAULT_VENDORS.map((v) => v.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const v of DEFAULT_VENDORS) {
    expect(v.id).toMatch(/^[a-z0-9-]+$/);
    expect(v.hosts.length).toBeGreaterThan(0);
    for (const h of v.hosts) expect(h).not.toMatch(/^https?:|\*/);
  }
});

test('withVendors adds entries and replaces by id', () => {
  const list = withVendors([
    { id: 'acme', name: 'Acme Analytics', category: 'analytics', hosts: ['collect.acme.test'], cookies: ['acme_*'] },
    { id: 'hotjar', name: 'Hotjar (EU)', category: 'session-replay', hosts: ['hotjar.example'] },
  ]);
  expect(id(vendorForUrl('https://collect.acme.test/e', list))).toBe('acme');
  expect(id(vendorForCookie('acme_uid', list))).toBe('acme');
  expect(id(vendorForUrl('https://static.hotjar.com/c/x.js', list))).toBe(null);
  expect(list.filter((v) => v.id === 'hotjar')).toHaveLength(1);
  expect(DEFAULT_VENDORS.find((v) => v.id === 'acme')).toBeUndefined();
});

const raw: RawObservations = {
  url: 'https://shop.test/',
  choice: { action: 'accept', services: ['Google Analytics'], cmp: 'usercentrics', at: 812.4 },
  requests: [
    { url: 'https://www.googletagmanager.com/gtag/js?id=G-1', method: 'GET', resourceType: 'script', time: 820, phase: 'after' },
    { url: 'https://region1.google-analytics.com/g/collect', method: 'POST', resourceType: 'ping', time: 901, phase: 'after' },
    { url: 'https://connect.facebook.net/en_US/fbevents.js', method: 'GET', resourceType: 'script', time: 120, phase: 'before' },
    { url: 'https://shop.test/app.js', method: 'GET', resourceType: 'script', time: 10, phase: 'before' },
  ],
  cookies: [
    { name: '_fbp', domain: '.shop.test', phase: 'before' },
    { name: '_ga', domain: '.shop.test', phase: 'after' },
    { name: 'session', domain: 'shop.test', phase: 'before' },
  ],
  storage: [{ key: '_hjSessionUser_1', area: 'localStorage', phase: 'after' }],
};

test('buildReport groups by vendor in list order and drops first-party noise', () => {
  const rep = buildReport(raw);
  expect(rep.vendors.map((v) => v.id)).toEqual(['google-analytics', 'google-tag-manager', 'meta-pixel', 'hotjar']);
  const meta = rep.vendors.find((v) => v.id === 'meta-pixel')!;
  expect(meta.before.requests).toHaveLength(1);
  expect(meta.before.cookies.map((c) => c.name)).toEqual(['_fbp']);
  expect(meta.after).toEqual({ requests: [], cookies: [], storage: [] });
});

test('allow covers only the after phase, and require proves an accept took effect', () => {
  const rep = buildReport(raw);
  expect(findViolations(rep, { allow: ['google-analytics', 'google-tag-manager', 'meta-pixel'] })).toEqual([
    { vendor: 'meta-pixel', message: 'Meta Pixel active before the accept choice (1 request, 1 cookie)' },
    { vendor: 'hotjar', message: 'Hotjar active after accept without being allowed (1 storage key)' },
  ]);
  expect(findViolations(rep, { allow: ['google-analytics', 'google-tag-manager', 'hotjar'], require: ['google-analytics', 'linkedin-insight'] }).map((v) => v.message)).toEqual([
    'Meta Pixel active before the accept choice (1 request, 1 cookie)',
    'linkedin-insight was required to load after the choice and did not',
  ]);
});

test('formatReport prints each vendor with its hits by phase', () => {
  const text = formatReport(buildReport(raw), { allow: ['google-analytics', 'google-tag-manager'] });
  expect(text).toBe(
    [
      'https://shop.test/  (usercentrics: accept Google Analytics at 812ms)',
      '  ✓ Google Analytics [google-analytics, analytics] allowed after choice',
      '      after choice:',
      '        request  POST region1.google-analytics.com/g/collect  (ping, 901ms)',
      '        cookie   _ga  (.shop.test)',
      '  ✓ Google Tag Manager [google-tag-manager, tag-manager] allowed after choice',
      '      after choice:',
      '        request  GET www.googletagmanager.com/gtag/js  (script, 820ms)',
      '  ✗ Meta Pixel [meta-pixel, advertising]',
      '      before choice:',
      '        request  GET connect.facebook.net/en_US/fbevents.js  (script, 120ms)',
      '        cookie   _fbp  (.shop.test)',
      '  ✗ Hotjar [hotjar, session-replay]',
      '      after choice:',
      '        storage  _hjSessionUser_1  (localStorage)',
    ].join('\n'),
  );
  expect(formatReport(buildReport({ ...raw, choice: null, requests: [], cookies: [], storage: [] }))).toBe(
    'https://shop.test/  (no consent choice made)\n  no tracker activity',
  );
});
