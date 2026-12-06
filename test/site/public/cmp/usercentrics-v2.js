// A stand-in for the Usercentrics V2 window.UC_UI API.
(function () {
  const services = window.UC_SERVICES || [];
  const status = {};
  let ready = false;
  const apply = () => window.consentGate.activate((id) => !!status[id]);

  window.UC_UI = {
    isInitialized: () => ready,
    getServicesBaseInfo: () => services.map((s) => ({ id: s.id, name: s.name, consent: { status: !!status[s.id] } })),
    acceptAllConsents() {
      for (const s of services) status[s.id] = true;
      apply();
      return Promise.resolve();
    },
    denyAllConsents() {
      for (const s of services) status[s.id] = false;
      apply();
      return Promise.resolve();
    },
    acceptService(id) {
      status[id] = true;
      apply();
      return Promise.resolve();
    },
  };

  setTimeout(() => {
    ready = true;
    window.dispatchEvent(new Event('UC_UI_INITIALIZED'));
  }, 30);
})();
