// A stand-in IAB TCF v2.2 CMP: __tcfapi with ping, addEventListener and removeEventListener, and a two-button banner.
(function () {
  const listeners = new Map();
  let nextId = 1;
  let loaded = false;
  const state = { eventStatus: 'cmpuishown', purposes: {}, vendors: {} };

  function tcData(listenerId) {
    return {
      tcString: loaded ? 'stub-' + Object.keys(state.purposes).filter((p) => state.purposes[p]).join('.') : '',
      gdprApplies: true,
      eventStatus: state.eventStatus,
      cmpStatus: loaded ? 'loaded' : 'stub',
      listenerId,
      purpose: { consents: Object.assign({}, state.purposes), legitimateInterests: {} },
      vendor: { consents: Object.assign({}, state.vendors), legitimateInterests: {} },
    };
  }

  window.__tcfapi = function (command, version, callback, parameter) {
    if (version !== 2) return callback(null, false);
    if (command === 'ping') return callback({ gdprApplies: true, cmpLoaded: loaded, cmpStatus: loaded ? 'loaded' : 'stub', displayStatus: 'visible', apiVersion: '2.2' });
    if (command === 'addEventListener') {
      const id = nextId++;
      listeners.set(id, callback);
      if (loaded) callback(tcData(id), true);
      return;
    }
    if (command === 'removeEventListener') return callback(listeners.delete(parameter));
    callback(null, false);
  };

  function choose(all) {
    for (let p = 1; p <= 10; p++) state.purposes[p] = all;
    state.vendors[755] = all;
    state.eventStatus = 'useractioncomplete';
    document.getElementById('tcf-banner').remove();
    window.consentGate.activate((key) => key.startsWith('purpose:') && !!state.purposes[key.slice(8)]);
    for (const [id, cb] of listeners) cb(tcData(id), true);
  }

  window.addEventListener('DOMContentLoaded', () => {
    const banner = document.createElement('div');
    banner.id = 'tcf-banner';
    banner.innerHTML = '<button id="tcf-accept">Accept all</button> <button id="tcf-reject">Reject all</button>';
    document.body.appendChild(banner);
    document.getElementById('tcf-accept').onclick = () => choose(true);
    document.getElementById('tcf-reject').onclick = () => choose(false);
    setTimeout(() => {
      loaded = true;
      for (const [id, cb] of listeners) cb(tcData(id), true);
    }, 30);
  });
})();
