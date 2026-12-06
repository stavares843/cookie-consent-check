// Turns <script type="text/plain" data-consent="KEY" data-src="URL"> into a real script once KEY is consented.
window.consentGate = {
  activate(allowed) {
    for (const el of document.querySelectorAll('script[type="text/plain"][data-consent]')) {
      if (el.dataset.loaded || !allowed(el.dataset.consent)) continue;
      el.dataset.loaded = '1';
      const s = document.createElement('script');
      s.src = el.dataset.src;
      s.async = true;
      document.head.appendChild(s);
    }
  },
};
