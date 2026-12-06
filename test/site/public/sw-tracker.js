// A service worker that sends a collect hit when the page asks it to, outside any consent gate.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('message', (e) => {
  e.waitUntil(fetch('https://region1.google-analytics.com/g/collect?v=2&en=page_view', { method: 'POST', mode: 'no-cors' }).catch(() => null));
});
