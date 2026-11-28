/* Motor de voz: plugin nativo Android (VozTts) o, en navegador, Web Speech API. */
(function (g) {
  'use strict';
  const cap = g.Capacitor;
  const N = cap && cap.Plugins && cap.Plugins.VozTts;
  const native = !!N && (!cap.isNativePlatform || cap.isNativePlatform());
  const handlers = [];
  const emit = e => handlers.forEach(h => { try { h(e); } catch (_) {} });
  let initP = null;

  function webInit() {
    if (!('speechSynthesis' in g)) return Promise.reject(new Error('Este navegador no tiene síntesis de voz'));
    return new Promise(res => {
      if (speechSynthesis.getVoices().length) return res();
      speechSynthesis.onvoiceschanged = () => res();
      setTimeout(res, 1500);
    });
  }

  function webSpeak(o) {
    if (o.flush) speechSynthesis.cancel();
    const v = speechSynthesis.getVoices().find(x => x.name === o.voice);
    o.items.forEach(it => {
      const u = new SpeechSynthesisUtterance(it.text);
      if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'es-MX';
      u.rate = o.rate; u.pitch = o.pitch; u.volume = o.volume;
      u.onstart = () => emit({ type: 'start', id: it.id });
      u.onboundary = ev => {
        if (ev.name && ev.name !== 'word') return;
        const len = ev.charLength || Math.max(1, it.text.slice(ev.charIndex).search(/\s|$/));
        emit({ type: 'range', id: it.id, start: ev.charIndex, end: ev.charIndex + len });
      };
      u.onend = () => emit({ type: 'done', id: it.id });
      u.onerror = ev => { if (ev.error !== 'interrupted' && ev.error !== 'canceled') emit({ type: 'error', id: it.id }); };
      speechSynthesis.speak(u);
    });
  }

  const noNative = () => Promise.reject(new Error('Esto requiere la app instalada en Android.'));
  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('El motor de voz tardó demasiado')), ms))]);

  g.Engine = {
    native,
    onEvent(h) { handlers.push(h); },
    init() {
      if (!initP) initP = native ? N.init().then(() => { N.addListener('tts', emit); }) : webInit();
      return initP;
    },
    ready() { return this.init(); },
    async getVoices() {
      if (native) return (await N.getVoices()).voices || [];
      return speechSynthesis.getVoices().map(v => ({ name: v.name, locale: (v.lang || '').replace('_', '-'), network: !v.localService, quality: 0 }));
    },
    speak(o) { return native ? N.speak(o) : Promise.resolve(webSpeak(o)); },
    stop() { return native ? N.stop() : Promise.resolve(speechSynthesis.cancel()); },
    synthToFile(o) { return native ? withTimeout(N.synthToFile(o), 120000) : noNative(); },
    openOutput(o) { return native ? N.openOutput(o) : noNative(); },
    writeOutput(id, data) { return native ? N.writeOutput({ id, data }) : noNative(); },
    closeOutput(id, discard) { return native ? N.closeOutput({ id, discard: !!discard }) : noNative(); },
    shareFile(uri) { return native ? N.shareFile({ uri }) : noNative(); },
    openFile(uri) { return native ? N.openFile({ uri }) : noNative(); },
    openTtsSettings() { return native ? N.openTtsSettings() : noNative(); },
    keepAwake(on) { return native ? N.keepAwake({ enabled: !!on }).catch(() => {}) : Promise.resolve(); }
  };
})(window);
