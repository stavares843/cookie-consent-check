// A stand-in for the Usercentrics V3 window.__ucCmp API, with the documented method names.
(function () {
  const services = window.UC_SERVICES || [];
  // UC_PRESELECTED: service ids switched on in the CMP before any choice.
  const pending = {};
  for (const id of window.UC_PRESELECTED || []) pending[id] = true;
  const saved = {};
  let ready = false;
  const settle = () => new Promise((r) => setTimeout(r, 5));

  window.__ucCmp = {
    async isInitialized() {
      return ready;
    },
    async getServicesBaseInfo() {
      return services.map((s) => ({ id: s.id, name: s.name, categorySlug: s.category }));
    },
    async getConsentDetails() {
      const out = { services: {} };
      for (const s of services) out.services[s.id] = { name: s.name, consent: { given: !!saved[s.id] } };
      return out;
    },
    async acceptAllConsents() {
      for (const s of services) pending[s.id] = true;
    },
    async denyAllConsents() {
      for (const s of services) pending[s.id] = false;
    },
    async updateServicesConsents(list) {
      for (const { id, consent } of list) pending[id] = !!consent;
    },
    async saveConsents() {
      await settle();
      Object.assign(saved, pending);
      document.cookie = 'uc_user_interaction=true; path=/';
      window.consentGate.activate((id) => !!saved[id]);
      window.dispatchEvent(new CustomEvent('UC_CONSENT', { detail: { type: 'EXPLICIT' } }));
    },
  };

  setTimeout(() => {
    ready = true;
    window.dispatchEvent(new Event('UC_UI_INITIALIZED'));
  }, 50);
})();
