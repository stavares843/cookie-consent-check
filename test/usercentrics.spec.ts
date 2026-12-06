import { test, expect, ids } from './helpers';
import { expectNoTrackers, trackerReport } from 'cookie-consent-check/playwright';

const GA = ['google-analytics', 'google-tag-manager'];

test.describe('Usercentrics V3 (__ucCmp)', () => {
  test('compliant site: nothing before a choice', async ({ page, consent }) => {
    await page.goto('/uc-v3');
    expect(await consent.waitForCmp()).toBe('usercentrics');
    const report = await expectNoTrackers(page);
    expect(report.vendors).toEqual([]);
  });

  test('compliant site: nothing after deny all', async ({ page, consent }) => {
    await page.goto('/uc-v3');
    await consent.denyAll();
    const report = await consent.expectNoTrackers();
    expect(report.choice).toMatchObject({ action: 'denyAll', cmp: 'usercentrics' });
    expect(report.vendors).toEqual([]);
  });

  test('compliant site: accept all loads every vendor, only after the choice', async ({ page, consent }) => {
    await page.goto('/uc-v3');
    await consent.acceptAll();
    const report = await consent.expectNoTrackers({ allow: [...GA, 'hotjar', 'meta-pixel'], require: ['google-analytics', 'hotjar', 'meta-pixel'] });
    expect(ids(report, 'before')).toEqual([]);
    expect(ids(report, 'after')).toEqual(['google-analytics', 'google-tag-manager', 'meta-pixel', 'hotjar']);
    const ga = report.vendors.find((v) => v.id === 'google-analytics')!;
    expect(ga.after.cookies.map((c) => c.name).sort()).toEqual(['_ga', '_ga_TEST']);
    expect(ga.after.requests[0].url).toContain('region1.google-analytics.com/g/collect');
    const hotjar = report.vendors.find((v) => v.id === 'hotjar')!;
    expect(hotjar.after.storage).toEqual([{ key: '_hjSessionUser_1', area: 'localStorage', phase: 'after' }]);
  });

  test('compliant site: accepting one service loads only that vendor', async ({ page, consent }) => {
    await page.goto('/uc-v3');
    await consent.accept('Google Analytics');
    const report = await consent.expectNoTrackers({ allow: GA, require: ['google-analytics'] });
    expect(ids(report, 'after')).toEqual(GA);
    expect(await consent.state()).toMatchObject({
      services: { 'svc-ga': { consent: { given: true } }, 'svc-hotjar': { consent: { given: false } } },
    });
  });

  test('accepting one service turns off the ones preselected in the CMP', async ({ page, consent }) => {
    await page.addInitScript(() => ((window as unknown as { UC_PRESELECTED: string[] }).UC_PRESELECTED = ['svc-hotjar', 'svc-meta']));
    await page.goto('/uc-v3');
    await consent.accept('Google Analytics');
    const report = await consent.expectNoTrackers({ allow: GA });
    expect(ids(report, 'after')).toEqual(GA);
  });

  test('accept by service id works too', async ({ page, consent }) => {
    await page.goto('/uc-v3');
    await consent.accept('svc-meta');
    const report = await consent.expectNoTrackers({ allow: ['meta-pixel'], require: ['meta-pixel'] });
    expect(ids(report, 'after')).toEqual(['meta-pixel']);
  });

  test('without getServicesBaseInfo, services come from getConsentDetails', async ({ page, consent }) => {
    await page.goto('/uc-v3');
    await consent.waitForCmp();
    await page.evaluate(() => delete (window as unknown as { __ucCmp: { getServicesBaseInfo?: unknown } }).__ucCmp.getServicesBaseInfo);
    await consent.accept('Hotjar');
    const report = await consent.expectNoTrackers({ allow: ['hotjar'], require: ['hotjar'] });
    expect(ids(report, 'after')).toEqual(['hotjar']);
  });

  test('an unknown service names the known ones', async ({ page, consent }) => {
    await page.goto('/uc-v3');
    await expect(consent.accept('Matomo')).rejects.toThrow(/no usercentrics service "Matomo"; known: Google Analytics \(svc-ga\), Hotjar \(svc-hotjar\), Meta Pixel \(svc-meta\)/);
  });

  test('GA fired before consent fails with a clear report', async ({ page, consent }) => {
    await page.goto('/uc-v3-ga-before-consent');
    await consent.waitForCmp();
    const err = await expectNoTrackers(page).catch((e) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err.message).toContain('cookie-consent-check: 2 consent violations');
    expect(err.message).toContain('Google Analytics active before any consent choice (1 request, 2 cookies)');
    expect(err.message).toContain('Google Tag Manager active before any consent choice (1 request)');
    expect(err.message).toContain('✗ Google Analytics [google-analytics, analytics]');
    expect(err.message).toMatch(/request {2}POST region1\.google-analytics\.com\/g\/collect {2}\(ping, \d+ms\)/);
    expect(err.message).toContain('cookie   _ga  (127.0.0.1)');
    expect(err.violations.map((v: { vendor: string }) => v.vendor)).toEqual(['google-analytics', 'google-tag-manager']);
  });

  test('GA fired before consent still fails after accepting it', async ({ page, consent }) => {
    await page.goto('/uc-v3-ga-before-consent');
    await consent.acceptAll();
    await expect(consent.expectNoTrackers({ allow: [...GA, 'meta-pixel'] })).rejects.toThrow(/Google Analytics active before the acceptAll choice/);
  });

  test('accepting one service that also loads another is caught', async ({ page, consent }) => {
    await page.goto('/uc-v3-accept-leak');
    await consent.accept('Google Analytics');
    const err = await consent.expectNoTrackers({ allow: GA }).catch((e) => e);
    expect(err.message).toContain('Hotjar active after accept without being allowed (2 requests, 1 cookie, 1 storage key)');
    expect(err.message).toContain('(usercentrics: accept Google Analytics at');
  });

  test('a tracker id written to localStorage before consent is caught', async ({ page, consent }) => {
    await page.goto('/uc-v3-storage-leak');
    await consent.waitForCmp();
    const err = await expectNoTrackers(page).catch((e) => e);
    expect(err.message).toContain('Segment active before any consent choice (1 storage key)');
    expect(err.message).toContain('storage  ajs_anonymous_id  (localStorage)');
  });

  test('trackerReport without the fixture falls back to resource timing', async ({ page }) => {
    await page.goto('/uc-v3-ga-before-consent');
    await page.waitForFunction(() => document.cookie.includes('_ga='));
    const report = await trackerReport(page);
    expect(ids(report, 'before')).toEqual(GA);
  });
});

test.describe('Usercentrics V2 (UC_UI)', () => {
  test('deny all, then nothing', async ({ page, consent }) => {
    await page.goto('/uc-v2');
    await consent.denyAll();
    expect((await consent.expectNoTrackers()).vendors).toEqual([]);
  });

  test('accepting Clarity loads only Clarity', async ({ page, consent }) => {
    await page.goto('/uc-v2');
    await consent.accept('Microsoft Clarity');
    const report = await consent.expectNoTrackers({ allow: ['microsoft-clarity'], require: ['microsoft-clarity'] });
    expect(ids(report, 'after')).toEqual(['microsoft-clarity']);
    expect(await consent.state()).toEqual([
      { id: 'svc-ga', name: 'Google Analytics', status: false },
      { id: 'svc-clarity', name: 'Microsoft Clarity', status: true },
    ]);
  });
});
