// Keeps every test offline: tracker hosts get the fake scripts in test/site/public/trackers,
// any other outside host gets an empty 204, and only 127.0.0.1 reaches a real server.
import fs = require('node:fs');
import path = require('node:path');
import type { BrowserContext } from '@playwright/test';
import { test as base } from 'cookie-consent-check/playwright';

const TRACKERS = path.join(__dirname, 'site', 'public', 'trackers');

const FAKES: [host: string, pathPrefix: string, file: string][] = [
  ['www.googletagmanager.com', '/gtag/js', 'gtag.js'],
  ['connect.facebook.net', '/en_US/fbevents.js', 'fbevents.js'],
  ['static.hotjar.com', '/c/hotjar-1.js', 'hotjar.js'],
  ['www.clarity.ms', '/tag/', 'clarity.js'],
  ['snap.licdn.com', '/li.lms-analytics/insight.min.js', 'insight.js'],
];

export const outside: string[] = [];

export async function routeFakeTrackers(context: BrowserContext): Promise<void> {
  await context.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') return route.fallback();
    outside.push(u.href);
    const fake = FAKES.find(([host, prefix]) => u.hostname === host && u.pathname.startsWith(prefix));
    if (fake) {
      return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(TRACKERS, fake[2]), 'utf8') });
    }
    return route.fulfill({ status: 204, body: '' });
  });
}

export const test = base.extend<{ fakeTrackers: void }>({
  fakeTrackers: [
    async ({ context }, use) => {
      await routeFakeTrackers(context);
      await use();
    },
    { auto: true },
  ],
});

export { expect } from 'cookie-consent-check/playwright';

/** The vendor ids in a report, before and after the choice. */
export function ids(report: { vendors: { id: string; before: Hits; after: Hits }[] }, phase: 'before' | 'after'): string[] {
  return report.vendors.filter((v) => v[phase].requests.length + v[phase].cookies.length + v[phase].storage.length > 0).map((v) => v.id);
}

type Hits = { requests: unknown[]; cookies: unknown[]; storage: unknown[] };
