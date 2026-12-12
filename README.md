# cookie-consent-check

[![npm](https://img.shields.io/npm/v/cookie-consent-check)](https://www.npmjs.com/package/cookie-consent-check)

Playwright (and Cypress) helpers that prove a site's cookie consent does what
the banner says:

![Terminal animation of cookie-consent-check running](https://raw.githubusercontent.com/stavares843/cookie-consent-check/main/docs/cookie-consent-check.gif)

1. **Before any choice**, no tracker requests are made, and no tracking cookies
   or localStorage/sessionStorage entries are set.
2. **After "deny all"**, trackers still never load.
3. **After "accept all" or accepting one service**, only the vendors you allow
   load.

The consent platform (CMP) is driven through its documented JavaScript API,
not by clicking a banner in a shadow root: Usercentrics, OneTrust, Cookiebot,
and the IAB TCF v2 `__tcfapi` for reading state. Requests, cookies and storage
keys are matched against a bundled list of analytics and advertising vendors
that you can extend.

```
https://shop.test/  (usercentrics: accept Google Analytics at 812ms)
  ✓ Google Analytics [google-analytics, analytics] allowed after choice
      after choice:
        request  POST region1.google-analytics.com/g/collect  (ping, 901ms)
        cookie   _ga  (.shop.test)
  ✗ Meta Pixel [meta-pixel, advertising]
      before choice:
        request  GET connect.facebook.net/en_US/fbevents.js  (script, 120ms)
        cookie   _fbp  (.shop.test)
```

## Why

In the EU and EEA, Article 5(3) of the ePrivacy Directive (2002/58/EC) requires
consent before information is stored on, or read from, a user's device, unless
it is strictly necessary for a service the user asked for. That covers cookies,
and also localStorage and similar storage; the EDPB's Guidelines 2/2023 on the
technical scope of Article 5(3) discuss tracking pixels and other techniques as
well. Where consent is the legal basis, the GDPR defines what counts as valid
consent (Articles 4(11) and 7), including that withdrawing it must be as easy
as giving it. Each member state implements the Directive in its own law, and
regulators publish their own guidance.

A common way to get this wrong is technical, not legal: a tag that is loaded
outside the CMP's gate, a pixel that fires once the banner is closed whatever
the user picked, or a tag manager trigger mapped to the wrong consent category.
These tests catch that class of bug in CI.

**This is not legal advice.** The package checks technical behaviour on the
pages you test. It does not tell you whether your banner, your categories, the
legal basis you rely on, or anything else is compliant. Ask a lawyer or your
data protection officer for that.

## Install

```sh
npm install --save-dev cookie-consent-check
```

`@playwright/test` and `cypress` are optional peer dependencies: install the
one you use. Node 20 or later.

## Playwright

`test` from `cookie-consent-check/playwright` is `@playwright/test`'s `test`
with a `consent` fixture. The fixture starts recording requests before your
test runs, so call `page.goto` after it is requested.

```ts
import { test, expect } from 'cookie-consent-check/playwright';

test('no trackers before a choice', async ({ page, consent }) => {
  await page.goto('/');
  await consent.waitForCmp();
  await consent.expectNoTrackers();
});

test('no trackers after deny all', async ({ page, consent }) => {
  await page.goto('/');
  await consent.denyAll();
  await consent.expectNoTrackers();
});

test('accepting analytics loads only Google Analytics', async ({ page, consent }) => {
  await page.goto('/');
  await consent.accept('Google Analytics');
  await consent.expectNoTrackers({
    allow: ['google-analytics', 'google-tag-manager'], // gtag.js is served from googletagmanager.com
    require: ['google-analytics'], // and it must actually load, or the accept did nothing
  });
});
```

- `consent.waitForCmp({ timeout? })` waits until a CMP API is ready and
  returns its name. The choice methods call it for you. When none is ready in
  time, including one whose readiness call never answers, it fails with the
  CMPs it found on the page.
- `consent.denyAll()`, `consent.acceptAll()`, `consent.accept(...services)`
  make the choice through the CMP API. `accept` consents to the given services
  **and nothing else**: it denies everything first.
- `consent.state()` returns the CMP's own view of the consent.
- `consent.trackerReport()` and `consent.expectNoTrackers({ allow, require })`.

Use a fresh page per scenario: one choice per page, which is what the fixture
gives you per test.

The same functions take a page directly:

```ts
import { expectNoTrackers, trackerReport, watchTrackers } from 'cookie-consent-check/playwright';

watchTrackers(page); // before page.goto, when you do not use the fixture
await page.goto('/');
const report = await trackerReport(page); // { url, choice, vendors: [...] }
await expectNoTrackers(page, { allow: [] });
```

`expectNoTrackers` fails when any tracker was active **before** the choice
(`allow` never excuses that), or when a vendor not in `allow` was active after
it. The error message holds the report; `err.report` and `err.violations` hold
the structured data. Without `watchTrackers` or the fixture, requests are read
from the page's resource timing, which only lists what the current document
loaded.

Before reading, the report waits until no request has started for 500ms (at
most 5s). Change that with `{ settle: ms }`, or `{ settle: false }`.

### Options

```ts
test.use({
  consentOptions: {
    cmp: 'onetrust',          // default 'auto': the first ready of usercentrics, onetrust, cookiebot, tcf
    timeout: 10_000,          // for waitForCmp
    vendors: myVendors,       // the list to classify against
    actions: {                // your own steps instead of the CMP API
      denyAll: (page) => page.getByRole('button', { name: 'Reject all' }).click(),
    },
  },
});
```

To add the fixture to a `test` you have already extended, use
`withConsent(myTest)`.

### Keeping tests offline

`stubTrackers(pageOrContext, { offline? })` answers every request to a known
tracker host with an empty response and closes every WebSocket to one, so
nothing reaches the vendors and the report still records the attempt. With
`offline: true`, every other request and WebSocket not to localhost is
blocked. Sockets need Playwright 1.48 or later.

## Per CMP

| CMP | What `cmp` drives | `accept(...)` takes |
| --- | --- | --- |
| Usercentrics V3 (`window.__ucCmp`) | `acceptAllConsents` / `denyAllConsents` / `updateServicesConsents`, each followed by `saveConsents('EXPLICIT')`; ready when `isInitialized()` resolves true | service names or ids, resolved through `getServicesBaseInfo()` |
| Usercentrics V2 (`window.UC_UI`) | `acceptAllConsents` / `denyAllConsents` / `acceptService` (or `acceptServices`) | service names or ids, from `getServicesBaseInfo()` |
| OneTrust (`window.OneTrust`) | `AllowAll()` / `RejectAll()` / `UpdateConsent('Category', 'C0002:1,…')` | category ids such as `C0002`; `host:<id>` and `vendor:<id>` use the `Host` and `General Vendor` group types |
| Cookiebot (`window.Cookiebot`) | `submitCustomConsent(preferences, statistics, marketing)` | `preferences`, `statistics`, `marketing` |
| IAB TCF v2 (`window.__tcfapi`) | reads only: `ping` for readiness, `addEventListener` for state | needs `actions`; see below |

V3 is Usercentrics' current Web CMP; when both globals exist, V3 is used.

### IAB TCF v2

The TCF CMP API is for reading consent: it has no command to set it. With
`cmp: 'tcf'` (or a TCF-only CMP found by `auto`), give `actions` that make the
choice in the UI; after each, the fixture waits until `__tcfapi` reports
`eventStatus: 'useractioncomplete'`, and fails after `timeout` when it does not.

```ts
test.use({
  consentOptions: {
    cmp: 'tcf',
    actions: {
      acceptAll: (page) => page.getByRole('button', { name: 'Accept all' }).click(),
      denyAll: (page) => page.getByRole('button', { name: 'Reject all' }).click(),
    },
  },
});
```

`consent.state()` returns `eventStatus`, `gdprApplies`, `tcString`,
`purposeConsents` and `vendorConsents`.

### Sources, and what was not verified

The adapters were written against these official pages, read in December 2026:

- Usercentrics V3: [Control functionality](https://usercentrics.com/docs/web/features/api/control-functionality/)
  lists every `window.__ucCmp` method used here and the `UC_UI_INITIALIZED`
  event. The [V2 to V3 migration guide](https://usercentrics.com/docs/web/migration/migration-from-v2/)
  says accept, deny and update calls only change the status until
  `saveConsents` is called, and maps `acceptServices`/`rejectServices` to
  `updateServicesConsents`.
- OneTrust: [Web CMP JavaScript methods](https://developer.onetrust.com/onetrust/docs/javascript-api):
  `AllowAll`, `RejectAll`, `UpdateConsent(groupIdType, bitValue)`,
  `IsAlertBoxClosed`, `OnConsentChanged`.
- Cookiebot: [Developer resources](https://www.cookiebot.com/en/developer/):
  `submitCustomConsent(optinPreferences, optinStatistics, optinMarketing)`,
  the `consent` flags, `hasResponse`, `consented`, `declined`, and the
  `CookiebotOn*` events.
- IAB TCF: [CMP API v2](https://github.com/InteractiveAdvertisingBureau/GDPR-Transparency-and-Consent-Framework/blob/master/TCFv2/IAB%20Tech%20Lab%20-%20CMP%20API%20v2.md):
  `__tcfapi(command, version, callback, parameter)`, `ping`,
  `addEventListener`, `removeEventListener`; `getTCData` is deprecated in 2.2.

Not verified from official documentation:

- **Usercentrics V3**: the fields of a `getServicesBaseInfo()` entry (used: `id`
  and `name`) and of `getConsentDetails()` (returned as is by `state()`). The
  two pages disagree on `getServicesBaseInfo`: the migration guide lists it as
  removed, the control functionality page lists it. When it is missing, the
  adapter reads service ids and names from `getConsentDetails().services`, a
  shape that is assumed, not documented.
- **Usercentrics V2**: the whole `UC_UI` adapter (`isInitialized`,
  `acceptService`, `acceptServices`, `getServicesBaseInfo()[].consent.status`)
  follows the V2 browser API as found in Usercentrics knowledge-base pages, not
  a current reference page.
- **OneTrust**: the format of `OnetrustActiveGroups` (a comma-wrapped list such
  as `,C0001,C0002,`) is inferred from a sample on the page above, and the
  meaning of `C0001`-`C0005` (necessary, performance, functional, targeting,
  social media) is the common default, which each tenant can change.
- **Cookiebot**: whether `submitCustomConsent` behaves the same in every
  browser and banner configuration.

## Cypress

```ts
// cypress/support/e2e.ts
import 'cookie-consent-check/cypress';
```

```ts
beforeEach(() => cy.watchTrackers()); // before cy.visit; { stub: true } answers tracker requests itself

it('denies everything', () => {
  cy.visit('/');
  cy.waitForCmp();
  cy.expectNoTrackers();
  cy.consent('denyAll');
  cy.expectNoTrackers();
});

it('accepts statistics only', () => {
  cy.visit('/');
  cy.consent('accept', ['statistics']);
  cy.expectNoTrackers({ allow: ['google-analytics', 'google-tag-manager'], require: ['google-analytics'] });
});
```

Each test starts unwatched, so `cy.watchTrackers()` belongs in `beforeEach`;
the other commands fail without it. `cy.trackerReport()` yields the report. `cy.watchTrackers` uses `cy.intercept`
on the tracker hosts, which does not see WebSockets; the Playwright watcher
does. Cypress calls the most recently defined matching
intercept first, so define your own stubs for those hosts before
`cy.watchTrackers()`. The TCF path has no `actions` option in Cypress: make the
choice in the UI with your own commands. Cookies are read with
`cy.getAllCookies`, so Cypress 12.15 or later is needed.

## CLI

```sh
npx cookie-consent-check http://localhost:3000/ --accept "Google Analytics"
```

Runs each scenario in a fresh Chromium context (no choice, deny all, accept
all, and one per `--accept`) and prints the report of each. It exits 1 when a
tracker was active before a choice or after deny all, or when a scenario could
not run (no CMP found, say), and 2 on a bad argument: an unknown option, a URL
that is not http(s), an unknown `--cmp` or a `--timeout` that is not a whole
number of milliseconds. `--cmp`, `--timeout`,
`--stub-trackers`, `--offline` and `--json` are also available; `--help`
lists them. It needs `@playwright/test` and its Chromium installed. Point it
only at sites you are allowed to test.

## Tracker list

The bundled list (`DEFAULT_VENDORS`) was written for this package from the
vendors' public documentation of their tags and cookies. It is part of this
package and under the same MIT licence. Hosts match the host and all its
subdomains, written with or without a trailing dot; an entry with a path (`facebook.com/tr`) also needs the path to
start with it. Cookie and storage names use `*` as a wildcard. First-party
cookies are listed; third-party cookies set on a vendor's own domain show up
through the request to that domain.

| id | Vendor | Category | Hosts | Cookies | Storage keys |
| --- | --- | --- | --- | --- | --- |
| `google-analytics` | Google Analytics | analytics | `google-analytics.com`, `analytics.google.com` | `_ga`, `_ga_*`, `_gid`, `_gat`, `_gat_*`, `__utma`, `__utmb`, `__utmc`, `__utmt`, `__utmz` |  |
| `google-tag-manager` | Google Tag Manager | tag-manager | `googletagmanager.com` |  |  |
| `google-ads` | Google Ads / DoubleClick | advertising | `googleadservices.com`, `googlesyndication.com`, `doubleclick.net`, `google.com/pagead`, `google.com/ccm`, `adservice.google.com` | `_gcl_*`, `__gads`, `__gpi`, `__eoi` |  |
| `meta-pixel` | Meta Pixel | advertising | `connect.facebook.net`, `facebook.com/tr` | `_fbp`, `_fbc` |  |
| `linkedin-insight` | LinkedIn Insight Tag | advertising | `snap.licdn.com`, `px.ads.linkedin.com`, `dc.ads.linkedin.com`, `linkedin.com/px` | `li_fat_id`, `_li_ss`, `li_gc` |  |
| `tiktok-pixel` | TikTok Pixel | advertising | `analytics.tiktok.com`, `analytics-sg.tiktok.com` | `_ttp`, `_tt_enable_cookie`, `ttcsid`, `ttcsid_*` |  |
| `x-ads` | X (Twitter) Pixel | advertising | `static.ads-twitter.com`, `ads-twitter.com`, `analytics.twitter.com`, `t.co/i/adsct`, `ads-api.x.com` | `_twclid` |  |
| `pinterest-tag` | Pinterest Tag | advertising | `ct.pinterest.com`, `s.pinimg.com/ct` | `_pin_unauth`, `_pinterest_ct_ua`, `_epik` |  |
| `snap-pixel` | Snap Pixel | advertising | `sc-static.net`, `tr.snapchat.com` | `_scid`, `_scid_r`, `_sctr` |  |
| `reddit-pixel` | Reddit Pixel | advertising | `redditstatic.com/ads`, `alb.reddit.com`, `pixel-config.reddit.com` | `_rdt_uuid`, `_rdt_cid` |  |
| `microsoft-ads` | Microsoft Advertising (Bing UET) | advertising | `bat.bing.com`, `bat.bing.net` | `_uetsid`, `_uetvid`, `_uetmsclkid` | `_uetsid`, `_uetsid_exp`, `_uetvid`, `_uetvid_exp` |
| `microsoft-clarity` | Microsoft Clarity | session-replay | `clarity.ms` | `_clck`, `_clsk`, `CLID` |  |
| `criteo` | Criteo | advertising | `criteo.com`, `criteo.net` | `cto_bundle`, `cto_bidid` |  |
| `hotjar` | Hotjar | session-replay | `hotjar.com`, `hotjar.io` | `_hj*` | `_hj*` |
| `fullstory` | FullStory | session-replay | `fullstory.com` | `fs_uid`, `fs_lua`, `fs_cid` | `_fs_*` |
| `segment` | Segment | analytics | `cdn.segment.com`, `api.segment.io`, `cdn.segment.io`, `events.eu1.segmentapis.com`, `cdn.eu1.segmentcdn.com` | `ajs_anonymous_id`, `ajs_user_id`, `ajs_group_id` | `ajs_*` |
| `mixpanel` | Mixpanel | analytics | `mixpanel.com`, `mxpnl.com` | `mp_*_mixpanel`, `mp_*` | `mp_*` |
| `amplitude` | Amplitude | analytics | `amplitude.com` | `AMP_*`, `amp_*` | `AMP_*`, `amp_*` |
| `heap` | Heap | analytics | `heapanalytics.com`, `heap-api.com` | `_hp2_*` | `_hp2_*` |
| `posthog` | PostHog | analytics | `posthog.com` | `ph_*_posthog` | `ph_*_posthog` |
| `adobe-analytics` | Adobe Analytics / Experience Cloud | analytics | `omtrdc.net`, `2o7.net`, `demdex.net`, `adobedc.net` | `s_cc`, `s_sq`, `s_vi`, `s_fid`, `s_ecid`, `AMCV_*`, `AMCVS_*`, `kndctr_*` |  |
| `matomo` | Matomo (cloud) | analytics | `matomo.cloud` | `_pk_id.*`, `_pk_ses.*`, `_pk_ref.*` |  |
| `hubspot` | HubSpot | marketing-automation | `hs-scripts.com`, `hs-analytics.net`, `hscollectedforms.net`, `track.hubspot.com` | `__hstc`, `__hssc`, `__hssrc`, `hubspotutk` |  |
| `yandex-metrica` | Yandex Metrica | analytics | `mc.yandex.ru`, `mc.yandex.com` | `_ym_*` | `_ym_*` |

Vendors change their hosts and cookie names. If an entry is wrong or missing,
extend the list in your tests and open an issue.

### Extending it

```ts
import { withVendors } from 'cookie-consent-check';
import { test } from 'cookie-consent-check/playwright';

const vendors = withVendors([
  // self-hosted analytics on your own subdomain
  { id: 'matomo-self', name: 'Matomo (self-hosted)', category: 'analytics', hosts: ['stats.example.com'], cookies: ['_pk_*'] },
  // replace a bundled entry by reusing its id
  { id: 'hotjar', name: 'Hotjar', category: 'session-replay', hosts: ['hotjar.com', 'hotjar.io', 'hj.example.com'], cookies: ['_hj*'] },
]);

test.use({ consentOptions: { vendors } });
```

`vendorForUrl`, `vendorForCookie` and `vendorForStorageKey` classify a single
value, and `buildReport`, `findViolations` and `formatReport` work on raw
observations if you collect them yourself.

## Report format

```ts
{
  url: 'https://shop.test/',
  choice: { action: 'accept', services: ['Google Analytics'], cmp: 'usercentrics', at: 812 }, // or null
  vendors: [
    {
      id: 'meta-pixel', name: 'Meta Pixel', category: 'advertising',
      before: {
        requests: [{ url: 'https://connect.facebook.net/en_US/fbevents.js', method: 'GET', resourceType: 'script', time: 120, phase: 'before' }],
        cookies: [{ name: '_fbp', domain: '.shop.test', phase: 'before' }],
        storage: [],
      },
      after: { requests: [], cookies: [], storage: [] },
    },
  ],
}
```

Times are milliseconds since watching started. A cookie or storage key counts
as `before` when it existed at the moment of the choice, even if the CMP
deletes it afterwards.

## Limits

- **The CMP APIs change.** The adapters follow the vendors' documentation as
  of the date above. A CMP release that renames a method breaks the adapter;
  `actions` is the escape hatch while it is fixed.
- **This package's own tests run against stubs.** The fixture sites use stub
  objects that mimic each CMP's API surface, written for these tests. They
  prove the helpers' logic, not that a given CMP version behaves as documented.
  Run your own suite against your real CMP configuration.
- **It only sees what the browser does on the pages you visit.** Server-side
  tagging, tracking after navigation to pages you do not test, consent stored
  for a later visit, and anything outside the main frame's storage are not
  covered. Requests, WebSockets and cookies are read from the whole browser
  context, so popups and service workers count, and so does any other page you
  open in it: keep one context per scenario, as the fixture does.
- **The list decides what a tracker is.** A vendor that is not listed, or a
  first-party proxy for one (a tag manager on your own subdomain), is not
  reported until you add it.
- **Consent Mode and cookieless pings.** A tag that loads before consent and
  sends cookieless pings (for example under Google Consent Mode's advanced
  setup) is reported as active before the choice. Whether that is acceptable is
  a legal question this package does not answer; allow it explicitly if you
  have decided it is.
- **Chromium only, in this package's own suite.** The helpers use plain
  Playwright APIs and should work in Firefox and WebKit, but they are tested in
  Chromium.

## Development

```sh
npm install
npx playwright install chromium
npm run build          # compile src/ to dist/
npm test               # build, then Playwright against the fixture sites in Chromium
npm run test:cypress   # build, then the Cypress smoke test (needs the Cypress binary; CI runs it)
npm run site           # serve the fixture sites on http://127.0.0.1:4327
```

The source is TypeScript in `src/`, compiled to `dist/` with `.d.ts` and
`.d.mts` declarations; the tests run against `dist/` through the package
name. `cmpCall` is serialised into the page, so `src/cmp.ts` must not
reference anything outside that function.

Every test is offline: `test/helpers.ts` routes the tracker hosts the fixture
pages use to fake scripts in `test/site/public/trackers`, answers any other
outside host with an empty 204, and lets only `127.0.0.1` reach a real server.
The test browser also resolves no hostname, so a request or socket that slips
past the routes fails instead of leaving the machine.
The stub CMPs are in `test/site/public/cmp`. `test/types.spec.ts` type-checks
ESM and CommonJS consumers under `module` `node16` and `nodenext`, and the
Cypress smoke spec against the command declarations, without the Cypress
binary.

## Related tools

- [ga4-event-lint](https://github.com/stavares843/ga4-event-lint): check GA4 and Firebase events against Google's limits
- [layout-guards](https://github.com/stavares843/layout-guards): catch broken mobile and responsive layouts
- [inbox-otp](https://github.com/stavares843/inbox-otp): wait for the sign-in email and pull out the code or link
- [playwright-cross-tab](https://github.com/stavares843/playwright-cross-tab): act in one tab, check the other tabs update

## License

MIT
