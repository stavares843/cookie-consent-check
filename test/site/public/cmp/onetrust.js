// A stand-in for the OneTrust Web CMP API: AllowAll, RejectAll, UpdateConsent and OnetrustActiveGroups.
(function () {
  const categories = window.OT_CATEGORIES || ['C0001', 'C0002', 'C0003', 'C0004'];
  const active = new Set(['C0001']);
  const listeners = [];
  let closed = false;

  function commit() {
    closed = true;
    window.OnetrustActiveGroups = ',' + [...active].join(',') + ',';
    document.cookie = 'OptanonAlertBoxClosed=' + new Date().toISOString() + '; path=/';
    window.consentGate.activate((id) => active.has(id));
    for (const fn of listeners) fn({ detail: [...active] });
    if (typeof window.OptanonWrapper === 'function') window.OptanonWrapper();
  }

  window.OnetrustActiveGroups = ',C0001,';
  setTimeout(() => {
    window.OneTrust = {
      AllowAll() {
        for (const c of categories) active.add(c);
        commit();
      },
      RejectAll() {
        for (const c of categories) if (c !== 'C0001') active.delete(c);
        commit();
      },
      UpdateConsent(type, bits) {
        if (type !== 'Category') return;
        for (const part of bits.split(',')) {
          const [id, on] = part.split(':');
          if (on === '1') active.add(id);
          else active.delete(id);
        }
        commit();
      },
      IsAlertBoxClosed: () => closed,
      OnConsentChanged(fn) {
        listeners.push(fn);
      },
    };
    if (typeof window.OptanonWrapper === 'function') window.OptanonWrapper();
  }, 40);
})();
