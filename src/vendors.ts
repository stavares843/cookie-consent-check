export type VendorCategory = 'analytics' | 'advertising' | 'session-replay' | 'tag-manager' | 'marketing-automation';

export interface Vendor {
  /** Stable id used in `allow` and in reports, such as `google-analytics`. */
  id: string;
  name: string;
  category: VendorCategory;
  /**
   * Request hosts. `example.com` matches the host and every subdomain;
   * `example.com/path` also requires the URL path to start with `/path`.
   */
  hosts: string[];
  /** Cookie names. `*` matches any run of characters. */
  cookies?: string[];
  /** localStorage and sessionStorage keys. `*` matches any run of characters. */
  storage?: string[];
}

/**
 * The bundled list, written for this package from the vendors' public tag and
 * cookie documentation. It names the hosts a tag loads from or sends to and the
 * first-party cookies and storage keys it sets; third-party cookies on the
 * vendor's own domain are matched through the request host instead.
 */
export const DEFAULT_VENDORS: Vendor[] = [
  {
    id: 'google-analytics',
    name: 'Google Analytics',
    category: 'analytics',
    hosts: ['google-analytics.com', 'analytics.google.com'],
    cookies: ['_ga', '_ga_*', '_gid', '_gat', '_gat_*', '__utma', '__utmb', '__utmc', '__utmt', '__utmz'],
  },
  {
    id: 'google-tag-manager',
    name: 'Google Tag Manager',
    category: 'tag-manager',
    hosts: ['googletagmanager.com'],
  },
  {
    id: 'google-ads',
    name: 'Google Ads / DoubleClick',
    category: 'advertising',
    hosts: [
      'googleadservices.com',
      'googlesyndication.com',
      'doubleclick.net',
      'google.com/pagead',
      'google.com/ccm',
      'adservice.google.com',
    ],
    cookies: ['_gcl_*', '__gads', '__gpi', '__eoi'],
  },
  {
    id: 'meta-pixel',
    name: 'Meta Pixel',
    category: 'advertising',
    hosts: ['connect.facebook.net', 'facebook.com/tr', 'www.facebook.com/tr'],
    cookies: ['_fbp', '_fbc'],
  },
  {
    id: 'linkedin-insight',
    name: 'LinkedIn Insight Tag',
    category: 'advertising',
    hosts: ['snap.licdn.com', 'px.ads.linkedin.com', 'dc.ads.linkedin.com', 'linkedin.com/px'],
    cookies: ['li_fat_id', '_li_ss', 'li_gc'],
  },
  {
    id: 'tiktok-pixel',
    name: 'TikTok Pixel',
    category: 'advertising',
    hosts: ['analytics.tiktok.com', 'analytics-sg.tiktok.com'],
    cookies: ['_ttp', '_tt_enable_cookie', 'ttcsid', 'ttcsid_*'],
  },
  {
    id: 'x-ads',
    name: 'X (Twitter) Pixel',
    category: 'advertising',
    hosts: ['static.ads-twitter.com', 'ads-twitter.com', 'analytics.twitter.com', 't.co/i/adsct', 'ads-api.x.com'],
    cookies: ['_twclid'],
  },
  {
    id: 'pinterest-tag',
    name: 'Pinterest Tag',
    category: 'advertising',
    hosts: ['ct.pinterest.com', 's.pinimg.com/ct'],
    cookies: ['_pin_unauth', '_pinterest_ct_ua', '_epik'],
  },
  {
    id: 'snap-pixel',
    name: 'Snap Pixel',
    category: 'advertising',
    hosts: ['sc-static.net', 'tr.snapchat.com'],
    cookies: ['_scid', '_scid_r', '_sctr'],
  },
  {
    id: 'reddit-pixel',
    name: 'Reddit Pixel',
    category: 'advertising',
    hosts: ['redditstatic.com/ads', 'www.redditstatic.com/ads', 'alb.reddit.com', 'pixel-config.reddit.com'],
    cookies: ['_rdt_uuid', '_rdt_cid'],
  },
  {
    id: 'microsoft-ads',
    name: 'Microsoft Advertising (Bing UET)',
    category: 'advertising',
    hosts: ['bat.bing.com', 'bat.bing.net'],
    cookies: ['_uetsid', '_uetvid', '_uetmsclkid'],
    storage: ['_uetsid', '_uetsid_exp', '_uetvid', '_uetvid_exp'],
  },
  {
    id: 'microsoft-clarity',
    name: 'Microsoft Clarity',
    category: 'session-replay',
    hosts: ['clarity.ms'],
    cookies: ['_clck', '_clsk', 'CLID'],
  },
  {
    id: 'criteo',
    name: 'Criteo',
    category: 'advertising',
    hosts: ['criteo.com', 'criteo.net'],
    cookies: ['cto_bundle', 'cto_bidid'],
  },
  {
    id: 'hotjar',
    name: 'Hotjar',
    category: 'session-replay',
    hosts: ['hotjar.com', 'hotjar.io'],
    cookies: ['_hj*'],
    storage: ['_hj*'],
  },
  {
    id: 'fullstory',
    name: 'FullStory',
    category: 'session-replay',
    hosts: ['fullstory.com'],
    cookies: ['fs_uid', 'fs_lua', 'fs_cid'],
    storage: ['_fs_*'],
  },
  {
    id: 'segment',
    name: 'Segment',
    category: 'analytics',
    hosts: ['cdn.segment.com', 'api.segment.io', 'cdn.segment.io', 'events.eu1.segmentapis.com', 'cdn.eu1.segmentcdn.com'],
    cookies: ['ajs_anonymous_id', 'ajs_user_id', 'ajs_group_id'],
    storage: ['ajs_*'],
  },
  {
    id: 'mixpanel',
    name: 'Mixpanel',
    category: 'analytics',
    hosts: ['mixpanel.com', 'mxpnl.com'],
    cookies: ['mp_*_mixpanel', 'mp_*'],
    storage: ['mp_*'],
  },
  {
    id: 'amplitude',
    name: 'Amplitude',
    category: 'analytics',
    hosts: ['amplitude.com'],
    cookies: ['AMP_*', 'amp_*'],
    storage: ['AMP_*', 'amp_*'],
  },
  {
    id: 'heap',
    name: 'Heap',
    category: 'analytics',
    hosts: ['heapanalytics.com', 'heap-api.com'],
    cookies: ['_hp2_*'],
    storage: ['_hp2_*'],
  },
  {
    id: 'posthog',
    name: 'PostHog',
    category: 'analytics',
    hosts: ['posthog.com'],
    cookies: ['ph_*_posthog'],
    storage: ['ph_*_posthog'],
  },
  {
    id: 'adobe-analytics',
    name: 'Adobe Analytics / Experience Cloud',
    category: 'analytics',
    hosts: ['omtrdc.net', '2o7.net', 'demdex.net', 'adobedc.net'],
    cookies: ['s_cc', 's_sq', 's_vi', 's_fid', 's_ecid', 'AMCV_*', 'AMCVS_*', 'kndctr_*'],
  },
  {
    id: 'matomo',
    name: 'Matomo (cloud)',
    category: 'analytics',
    hosts: ['matomo.cloud'],
    cookies: ['_pk_id.*', '_pk_ses.*', '_pk_ref.*'],
  },
  {
    id: 'hubspot',
    name: 'HubSpot',
    category: 'marketing-automation',
    hosts: ['hs-scripts.com', 'hs-analytics.net', 'hs-banner.com', 'hscollectedforms.net', 'track.hubspot.com'],
    cookies: ['__hstc', '__hssc', '__hssrc', 'hubspotutk'],
  },
  {
    id: 'yandex-metrica',
    name: 'Yandex Metrica',
    category: 'analytics',
    hosts: ['mc.yandex.ru', 'mc.yandex.com'],
    cookies: ['_ym_*'],
    storage: ['_ym_*'],
  },
];

/** The bundled list plus your own entries; an entry with an existing id replaces it. */
export function withVendors(extra: Vendor[], base: Vendor[] = DEFAULT_VENDORS): Vendor[] {
  const ids = new Set(extra.map((v) => v.id));
  return base.filter((v) => !ids.has(v.id)).concat(extra);
}

function globToRegExp(glob: string): RegExp {
  const body = glob.split('*').map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
  return new RegExp('^' + body + '$');
}

function hostMatches(pattern: string, host: string, path: string): boolean {
  const slash = pattern.indexOf('/');
  const h = slash === -1 ? pattern : pattern.slice(0, slash);
  const p = slash === -1 ? '' : pattern.slice(slash);
  if (host !== h && !host.endsWith('.' + h)) return false;
  return !p || path === p || path.startsWith(p.endsWith('/') ? p : p + '/') || path.startsWith(p + '?');
}

/** The vendor a request URL belongs to, or null. Non-http URLs never match. */
export function vendorForUrl(url: string, vendors: Vendor[] = DEFAULT_VENDORS): Vendor | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  const host = u.hostname.toLowerCase();
  let best: Vendor | null = null;
  let bestLen = -1;
  // The longest pattern wins, so `google.com/pagead` beats a shorter host entry.
  for (const v of vendors) {
    for (const pattern of v.hosts) {
      if (pattern.length > bestLen && hostMatches(pattern.toLowerCase(), host, u.pathname)) {
        best = v;
        bestLen = pattern.length;
      }
    }
  }
  return best;
}

function byName(field: 'cookies' | 'storage', name: string, vendors: Vendor[]): Vendor | null {
  let best: Vendor | null = null;
  let bestLen = -1;
  for (const v of vendors) {
    for (const glob of v[field] || []) {
      const specificity = glob.replace(/\*/g, '').length;
      if (specificity > bestLen && globToRegExp(glob).test(name)) {
        best = v;
        bestLen = specificity;
      }
    }
  }
  return best;
}

/** The vendor a cookie name belongs to, or null. */
export function vendorForCookie(name: string, vendors: Vendor[] = DEFAULT_VENDORS): Vendor | null {
  return byName('cookies', name, vendors);
}

/** The vendor a localStorage or sessionStorage key belongs to, or null. */
export function vendorForStorageKey(key: string, vendors: Vendor[] = DEFAULT_VENDORS): Vendor | null {
  return byName('storage', key, vendors);
}
