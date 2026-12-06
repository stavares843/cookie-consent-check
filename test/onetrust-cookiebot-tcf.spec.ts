import { test, expect, ids } from './helpers';

const GA = ['google-analytics', 'google-tag-manager'];

test.describe('OneTrust', () => {
  test('nothing before a choice, nothing after reject all', async ({ page, consent }) => {
    await page.goto('/onetrust');
    expect(await consent.waitForCmp()).toBe('onetrust');
    await consent.expectNoTrackers();
    await consent.denyAll();
    expect((await consent.expectNoTrackers()).vendors).toEqual([]);
    expect(await consent.state()).toEqual({ activeGroups: ',C0001,', alertBoxClosed: true });
  });

  test('accepting the performance category loads only its vendors', async ({ page, consent }) => {
    await page.goto('/onetrust');
    await consent.accept('C0002');
    const report = await consent.expectNoTrackers({ allow: [...GA, 'microsoft-clarity'], require: ['google-analytics', 'microsoft-clarity'] });
    expect(ids(report, 'after')).toEqual([...GA, 'microsoft-clarity']);
    expect(await consent.state()).toMatchObject({ activeGroups: ',C0001,C0002,' });
  });

  test('accepting one category turns off the ones that were already on', async ({ page, consent }) => {
    await page.addInitScript(() => ((window as unknown as { OT_ACTIVE: string[] }).OT_ACTIVE = ['C0001', 'C0004']));
    await page.goto('/onetrust');
    await consent.accept('C0002');
    await consent.expectNoTrackers({ allow: [...GA, 'microsoft-clarity'] });
    expect(await consent.state()).toMatchObject({ activeGroups: ',C0001,C0002,' });
  });

  test('allow all loads the targeting vendors too', async ({ page, consent }) => {
    await page.goto('/onetrust');
    await consent.acceptAll();
    const report = await consent.expectNoTrackers({ allow: [...GA, 'meta-pixel', 'linkedin-insight', 'microsoft-clarity'] });
    expect(ids(report, 'after')).toEqual([...GA, 'meta-pixel', 'linkedin-insight', 'microsoft-clarity']);
  });

  test('a pixel that loads on reject all is a deny-all leak', async ({ page, consent }) => {
    await page.goto('/onetrust-deny-leak');
    await consent.waitForCmp();
    await consent.expectNoTrackers();
    await consent.denyAll();
    const err = await consent.expectNoTrackers().catch((e) => e);
    expect(err.message).toContain('cookie-consent-check: 1 consent violation\n');
    expect(err.message).toContain('Meta Pixel active after denyAll without being allowed (2 requests, 1 cookie)');
    expect(err.message).toContain('(onetrust: denyAll at');
    expect(err.message).toContain('request  GET www.facebook.com/tr  (image,');
    expect(err.report.vendors.map((v: { id: string }) => v.id)).toEqual(['meta-pixel']);
  });
});

test.describe('Cookiebot', () => {
  test('nothing after a decline', async ({ page, consent }) => {
    await page.goto('/cookiebot');
    expect(await consent.waitForCmp()).toBe('cookiebot');
    await consent.denyAll();
    expect((await consent.expectNoTrackers()).vendors).toEqual([]);
    expect(await consent.state()).toMatchObject({ declined: true, consent: { statistics: false, marketing: false } });
  });

  test('statistics only loads GA, not the pixel', async ({ page, consent }) => {
    await page.goto('/cookiebot');
    await consent.accept('statistics');
    const report = await consent.expectNoTrackers({ allow: GA, require: ['google-analytics'] });
    expect(ids(report, 'after')).toEqual(GA);
  });

  test('accept all loads both', async ({ page, consent }) => {
    await page.goto('/cookiebot');
    await consent.acceptAll();
    expect(ids(await consent.trackerReport(), 'after')).toEqual([...GA, 'meta-pixel']);
  });

  test('an unknown category is refused', async ({ page, consent }) => {
    await page.goto('/cookiebot');
    await expect(consent.accept('analytics')).rejects.toThrow(/Cookiebot accepts categories \(preferences, statistics, marketing\), not "analytics"/);
  });
});

test.describe('IAB TCF v2 (__tcfapi) with your own actions', () => {
  test.use({
    consentOptions: {
      cmp: 'tcf',
      actions: {
        acceptAll: (page) => page.click('#tcf-accept'),
        denyAll: (page) => page.click('#tcf-reject'),
      },
    },
  });

  test('reject in the UI, then nothing', async ({ page, consent }) => {
    await page.goto('/tcf');
    expect(await consent.waitForCmp()).toBe('tcf');
    await consent.expectNoTrackers();
    await consent.denyAll();
    expect((await consent.expectNoTrackers()).vendors).toEqual([]);
    expect(await consent.state()).toMatchObject({ eventStatus: 'useractioncomplete', gdprApplies: true, purposeConsents: { 1: false } });
  });

  test('accept in the UI loads the purpose-1 tag', async ({ page, consent }) => {
    await page.goto('/tcf');
    await consent.acceptAll();
    const report = await consent.expectNoTrackers({ allow: GA, require: ['google-analytics'] });
    expect(report.choice).toMatchObject({ cmp: 'tcf', action: 'acceptAll' });
  });

  test('a CMP that never reports the choice fails after the timeout', async ({ page, consent }) => {
    await page.goto('/tcf-silent');
    consent.options.timeout = 300;
    await expect(consent.denyAll()).rejects.toThrow('the TCF API never reported useractioncomplete after the consent action');
  });

  test('accept() with no action given explains that TCF cannot set consent', async ({ page, consent }) => {
    await page.goto('/tcf');
    await expect(consent.accept('1')).rejects.toThrow(/IAB TCF v2 API has no command to set consent/);
  });
});

test.describe('detection', () => {
  test('auto prefers the CMP-specific API', async ({ page, consent }) => {
    await page.goto('/uc-v3');
    expect(await consent.waitForCmp()).toBe('usercentrics');
  });

  test('times out with what it found', async ({ page, consent }) => {
    await page.goto('/');
    await expect(consent.waitForCmp({ timeout: 300 })).rejects.toThrow('no CMP API ready after 300ms (none found on the page)');
  });

  test('accept() with no services rejects, like every other failure', async ({ consent }) => {
    const result = consent.accept();
    await expect(result).rejects.toThrow('accept() needs at least one service');
  });

  test('a CMP whose readiness never settles still times out', async ({ page, consent }) => {
    await page.goto('/uc-v3-never-ready');
    await expect(consent.waitForCmp({ timeout: 300 })).rejects.toThrow('no CMP API ready after 300ms (present but not ready: usercentrics)');
  });

  test('a second choice on the same page is refused', async ({ page, consent }) => {
    await page.goto('/cookiebot');
    await consent.denyAll();
    await expect(consent.acceptAll()).rejects.toThrow(/already made on this page/);
  });
});
