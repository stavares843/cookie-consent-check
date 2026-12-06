// What the watcher records beyond the page's own HTTP requests.
import { test, expect } from './helpers';

test('a tracker WebSocket opened before consent is caught', async ({ page, consent }) => {
  await page.goto('/cookiebot-ws-leak');
  await consent.waitForCmp();
  const err = await consent.expectNoTrackers().catch((e) => e);
  expect(err.message).toContain('Hotjar active before any consent choice (1 request)');
  expect(err.message).toContain('request  GET ws.hotjar.com/api/v2/client/ws  (websocket,');
});
