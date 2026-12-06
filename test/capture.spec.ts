// What the watcher records beyond the page's own HTTP requests.
import { test, expect } from './helpers';

test('a tracker WebSocket opened before consent is caught', async ({ page, consent }) => {
  await page.goto('/cookiebot-ws-leak');
  await consent.waitForCmp();
  const err = await consent.expectNoTrackers().catch((e) => e);
  expect(err.message).toContain('Hotjar active before any consent choice (1 request)');
  expect(err.message).toContain('request  GET ws.hotjar.com/api/v2/client/ws  (websocket,');
});

test('a popup opened by the page is watched too', async ({ page, consent }) => {
  const popup = page.waitForEvent('popup');
  await page.goto('/cookiebot-popup-leak');
  await (await popup).waitForLoadState();
  await consent.waitForCmp();
  const err = await consent.expectNoTrackers().catch((e) => e);
  expect(err.message).toContain('Meta Pixel active before any consent choice (1 request)');
});

test('a request from the service worker is caught', async ({ page, consent }) => {
  await page.goto('/cookiebot-sw-leak');
  await consent.waitForCmp();
  await expect.poll(async () => (await consent.trackerReport({ settle: false })).vendors.map((v) => v.id)).toEqual(['google-analytics']);
  await expect(consent.expectNoTrackers()).rejects.toThrow('Google Analytics active before any consent choice (1 request)');
});
