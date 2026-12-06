// stubTrackers answers tracker requests itself, and offline aborts every other outside request.
import { test, expect } from '@playwright/test';
import { stubTrackers, trackerReport, watchTrackers, withVendors } from 'cookie-consent-check/playwright';

test('tracker requests get an empty answer; first-party requests go through', async ({ page }) => {
  await stubTrackers(page, { offline: true });
  const statuses: Record<string, number | string> = {};
  page.on('requestfinished', async (r) => (statuses[new URL(r.url()).host] = (await r.response())?.status() ?? 'none'));
  page.on('requestfailed', (r) => (statuses[new URL(r.url()).host] = r.failure()?.errorText ?? 'failed'));
  await page.goto('/uc-v3-ga-before-consent');
  await page.evaluate(() => fetch('https://cdn.example.test/lib.js').catch(() => null));
  await expect.poll(() => Object.keys(statuses).length).toBeGreaterThanOrEqual(3);
  expect(statuses['www.googletagmanager.com']).toBe(200);
  expect(statuses['cdn.example.test']).toMatch(/ERR_BLOCKED_BY_CLIENT/);
  // The stub is empty, so the fake tag never ran.
  expect(await page.evaluate(() => document.cookie)).not.toContain('_ga=');
});

test('tracker sockets are closed and still reported; offline closes every other outside socket', async ({ page }) => {
  watchTrackers(page);
  await stubTrackers(page, { offline: true });
  await page.goto('/');
  const codes = await page.evaluate(() =>
    Promise.all(
      ['wss://ws.hotjar.com/api/v2/client/ws', 'wss://chat.example.test/socket'].map(
        (u) => new Promise<number>((resolve) => (new WebSocket(u).onclose = (e) => resolve(e.code))),
      ),
    ),
  );
  expect(codes).toEqual([1008, 1008]);
  const report = await trackerReport(page, { settle: false });
  expect(report.vendors.map((v) => [v.id, v.before.requests.map((r) => r.resourceType)])).toEqual([['hotjar', ['websocket']]]);
});

test('a custom vendor list is honoured', async ({ page }) => {
  await stubTrackers(page, { offline: true, vendors: withVendors([{ id: 'acme', name: 'Acme', category: 'analytics', hosts: ['acme.test'] }]) });
  await page.goto('/');
  const status = await page.evaluate(() => fetch('https://collect.acme.test/e', { method: 'POST' }).then((r) => r.status));
  expect(status).toBe(204);
});
