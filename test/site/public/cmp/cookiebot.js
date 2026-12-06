// A stand-in for the Cookiebot object: consent flags, submitCustomConsent and the window events.
(function () {
  const cb = {
    consent: { necessary: true, preferences: false, statistics: false, marketing: false, method: null },
    consented: false,
    declined: false,
    hasResponse: false,
    submitCustomConsent(preferences, statistics, marketing) {
      Object.assign(cb.consent, { preferences: !!preferences, statistics: !!statistics, marketing: !!marketing, method: 'explicit' });
      cb.hasResponse = true;
      cb.consented = !!(preferences || statistics || marketing);
      cb.declined = !cb.consented;
      document.cookie = 'CookieConsent=stamp; path=/';
      window.consentGate.activate((category) => !!cb.consent[category]);
      window.dispatchEvent(new Event(cb.consented ? 'CookiebotOnAccept' : 'CookiebotOnDecline'));
      window.dispatchEvent(new Event('CookiebotOnConsentReady'));
    },
  };
  setTimeout(() => {
    window.Cookiebot = cb;
    window.dispatchEvent(new Event('CookiebotOnLoad'));
  }, 20);
})();
