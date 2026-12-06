export type CmpName = 'usercentrics' | 'onetrust' | 'cookiebot' | 'tcf';
export type CmpOp = 'detect' | 'ready' | 'acceptAll' | 'denyAll' | 'accept' | 'state';

export interface CmpCallArgs {
  op: CmpOp;
  cmp?: CmpName;
  /** For `accept`: service names or ids (Usercentrics), category ids (OneTrust), categories (Cookiebot). */
  services?: string[];
}

/** The CMPs the adapters know, in the order `auto` tries them. TCF goes last: the others implement it too. */
export const CMP_NAMES: CmpName[] = ['usercentrics', 'onetrust', 'cookiebot', 'tcf'];

/** `p`'s value, or `fallback` once `ms` have passed without it settling. */
export function within<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<T>((resolve) => (timer = setTimeout(() => resolve(fallback), Math.max(0, ms))));
  return Promise.race([p, late]).finally(() => clearTimeout(timer));
}

/** Drives a CMP through its JavaScript API; self-contained so it can be serialised into the page. */
export async function cmpCall(args: CmpCallArgs, win?: Window): Promise<unknown> {
  const w = (win || window) as any;
  const services = args.services || [];

  function present(name: string): boolean {
    if (name === 'usercentrics') return !!(w.__ucCmp || w.UC_UI);
    if (name === 'onetrust') return !!(w.OneTrust && typeof w.OneTrust.AllowAll === 'function');
    if (name === 'cookiebot') return !!(w.Cookiebot && typeof w.Cookiebot.submitCustomConsent === 'function');
    if (name === 'tcf') return typeof w.__tcfapi === 'function';
    return false;
  }

  if (args.op === 'detect') {
    return ['usercentrics', 'onetrust', 'cookiebot', 'tcf'].filter(present);
  }
  const cmp = args.cmp as string;
  if (!present(cmp)) throw new Error(`cookie-consent-check: ${cmp} API not found on the page`);

  function pick(list: any[], wanted: string): any {
    const lower = wanted.toLowerCase();
    const hit = list.find((s) => s && (s.id === wanted || String(s.name || '').toLowerCase() === lower));
    if (!hit) {
      const known = list.map((s) => `${s.name} (${s.id})`).join(', ');
      throw new Error(`cookie-consent-check: no ${cmp} service "${wanted}"; known: ${known}`);
    }
    return hit;
  }

  if (cmp === 'usercentrics' && w.__ucCmp) {
    // V3 (Web CMP): changes apply only once saveConsents is called.
    const uc = w.__ucCmp;
    if (args.op === 'ready') return typeof uc.isInitialized === 'function' ? !!(await uc.isInitialized()) : false;
    if (args.op === 'state') return await uc.getConsentDetails();
    if (args.op === 'acceptAll') await uc.acceptAllConsents();
    else if (args.op === 'denyAll') await uc.denyAllConsents();
    else if (args.op === 'accept') {
      let base: any[];
      if (typeof uc.getServicesBaseInfo === 'function') base = await uc.getServicesBaseInfo();
      else {
        // The migration guide lists getServicesBaseInfo as removed; fall back to the consent details' services map.
        const details = (await uc.getConsentDetails()) || {};
        base = Object.keys(details.services || {}).map((id) => ({ id, name: details.services[id].name }));
      }
      const ids = services.map((s) => pick(base, s).id);
      await uc.denyAllConsents();
      await uc.updateServicesConsents(ids.map((id) => ({ id, consent: true })));
    }
    await uc.saveConsents('EXPLICIT');
    return null;
  }

  if (cmp === 'usercentrics') {
    const ui = w.UC_UI;
    if (args.op === 'ready') return typeof ui.isInitialized === 'function' ? !!ui.isInitialized() : true;
    if (args.op === 'state') {
      return (ui.getServicesBaseInfo() || []).map((s: any) => ({ id: s.id, name: s.name, status: !!(s.consent && s.consent.status) }));
    }
    if (args.op === 'acceptAll') await ui.acceptAllConsents();
    else if (args.op === 'denyAll') await ui.denyAllConsents();
    else if (args.op === 'accept') {
      const ids = services.map((s) => pick(ui.getServicesBaseInfo() || [], s).id);
      await ui.denyAllConsents();
      if (typeof ui.acceptServices === 'function') await ui.acceptServices(ids);
      else for (const id of ids) await ui.acceptService(id);
    }
    return null;
  }

  if (cmp === 'onetrust') {
    const ot = w.OneTrust;
    if (args.op === 'ready') return true;
    if (args.op === 'state') return { activeGroups: w.OnetrustActiveGroups ?? null, alertBoxClosed: typeof ot.IsAlertBoxClosed === 'function' ? !!ot.IsAlertBoxClosed() : null };
    if (args.op === 'acceptAll') ot.AllowAll();
    else if (args.op === 'denyAll') ot.RejectAll();
    else if (args.op === 'accept') {
      // `host:<id>` and `vendor:<id>` pick the other two UpdateConsent group types; a bare id is a category.
      const byType: Record<string, string[]> = {};
      for (const s of services) {
        const m = /^(host|vendor):(.+)$/i.exec(s);
        const type = !m ? 'Category' : m[1].toLowerCase() === 'host' ? 'Host' : 'General Vendor';
        (byType[type] = byType[type] || []).push((m ? m[2] : s) + ':1');
      }
      ot.RejectAll();
      for (const type of Object.keys(byType)) ot.UpdateConsent(type, byType[type].join(','));
    }
    return null;
  }

  if (cmp === 'cookiebot') {
    const cb = w.Cookiebot;
    if (args.op === 'ready') return !!cb.consent;
    if (args.op === 'state') return { consent: Object.assign({}, cb.consent), hasResponse: !!cb.hasResponse, consented: !!cb.consented, declined: !!cb.declined };
    if (args.op === 'acceptAll') cb.submitCustomConsent(true, true, true);
    else if (args.op === 'denyAll') cb.submitCustomConsent(false, false, false);
    else if (args.op === 'accept') {
      const known = ['preferences', 'statistics', 'marketing'];
      for (const s of services) {
        if (known.indexOf(s) === -1) throw new Error(`cookie-consent-check: Cookiebot accepts categories (${known.join(', ')}), not "${s}"`);
      }
      cb.submitCustomConsent(services.indexOf('preferences') !== -1, services.indexOf('statistics') !== -1, services.indexOf('marketing') !== -1);
    }
    return null;
  }

  // IAB TCF v2.2: the API reads consent; it has no command to set it.
  if (args.op === 'ready') {
    return await new Promise((resolve) => {
      try {
        w.__tcfapi('ping', 2, (ping: any) => resolve(!!(ping && ping.cmpLoaded)));
      } catch {
        resolve(false);
      }
    });
  }
  if (args.op === 'state') {
    return await new Promise((resolve) => {
      w.__tcfapi('addEventListener', 2, (tcData: any, success: boolean) => {
        if (!success || !tcData) return;
        if (typeof tcData.listenerId === 'number') w.__tcfapi('removeEventListener', 2, () => {}, tcData.listenerId);
        resolve({
          eventStatus: tcData.eventStatus,
          gdprApplies: tcData.gdprApplies,
          tcString: tcData.tcString,
          purposeConsents: Object.assign({}, tcData.purpose && tcData.purpose.consents),
          vendorConsents: Object.assign({}, tcData.vendor && tcData.vendor.consents),
        });
      });
    });
  }
  throw new Error(
    'cookie-consent-check: the IAB TCF v2 API has no command to set consent. Pass `actions` with your own acceptAll/denyAll/accept steps (such as clicking the banner), or use the CMP-specific adapter.',
  );
}
