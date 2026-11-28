/* VozMX · lógica principal de la interfaz */
(function () {
  'use strict';
  const $$ = s => [...document.querySelectorAll(s)];
  const ui = {}; $$('[id]').forEach(e => { ui[e.id] = e; });
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const CANCEL = { cancel: true };

  const ICONS = {
    play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>',
    stop: '<svg viewBox="0 0 24 24"><path d="M6 6h12v12H6z"/></svg>',
    prev: '<svg viewBox="0 0 24 24"><path d="M6 6h2v12H6zM9.5 12 18 6v12z"/></svg>',
    next: '<svg viewBox="0 0 24 24"><path d="M16 6h2v12h-2zM6 18V6l8.5 6z"/></svg>',
    file: '<svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM13 9V3.5L18.5 9z"/></svg>',
    text: '<svg viewBox="0 0 24 24"><path d="M4 6h16v2H4zM4 11h16v2H4zM4 16h10v2H4z"/></svg>',
    voice: '<svg viewBox="0 0 24 24"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V21h2v-3.1A7 7 0 0 0 19 11z"/></svg>',
    export: '<svg viewBox="0 0 24 24"><path d="M5 20h14v-2H5zM19 9h-4V3H9v6H5l7 7z"/></svg>'
  };
  $$('[data-i]').forEach(e => { e.innerHTML = ICONS[e.dataset.i] || ''; });

  // ---------- Ajustes ----------
  const PRESETS = [
    { id: 'natural', name: 'Mexicano natural', rate: 0.96, pitch: 1.0, pause: 350 },
    { id: 'locutor', name: 'Locutor', rate: 1.05, pitch: 0.88, pause: 300 },
    { id: 'narrador', name: 'Narrador cálido', rate: 0.9, pitch: 0.92, pause: 500 },
    { id: 'noticiero', name: 'Noticiero', rate: 1.12, pitch: 1.0, pause: 250 },
    { id: 'cuento', name: 'Cuentacuentos', rate: 0.85, pitch: 1.08, pause: 600 },
    { id: 'grave', name: 'Voz grave', rate: 0.94, pitch: 0.72, pause: 400 },
    { id: 'suave', name: 'Suave y aguda', rate: 0.98, pitch: 1.25, pause: 350 },
    { id: 'estudio', name: 'Estudio rápido', rate: 1.35, pitch: 1.0, pause: 150 }
  ];
  const DEF = { voice: '', region: 'MX', rate: 0.96, pitch: 1, volume: 1, pause: 350, preset: 'natural', dict: '', theme: 'auto', kbps: 128, sleep: 0 };
  const S = Object.assign({}, DEF);
  try { Object.assign(S, JSON.parse(localStorage.getItem('vozmx.s') || '{}')); } catch (_) {}
  const save = () => { try { localStorage.setItem('vozmx.s', JSON.stringify(S)); } catch (_) {} };

  let toastT;
  function toast(m, ms) { ui.toast.textContent = m; ui.toast.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => ui.toast.classList.remove('show'), ms || 2800); }
  const fmtMin = m => m < 1 ? '<1 min' : m < 60 ? Math.round(m) + ' min' : Math.floor(m / 60) + ' h ' + Math.round(m % 60) + ' min';
  const nf = n => n.toLocaleString('es-MX');
  const sanitize = s => (s || '').replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'audio';

  // ---------- Pronunciación ----------
  let rules = [];
  function buildRules() {
    rules = S.dict.split('\n').map(l => l.trim()).filter(l => l.includes('=')).map(l => {
      const i = l.indexOf('='), w = l.slice(0, i).trim(), r = l.slice(i + 1).trim();
      if (!w) return null;
      return [new RegExp('(^|[^\\p{L}\\p{N}])(' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')(?=$|[^\\p{L}\\p{N}])', 'giu'), r];
    }).filter(Boolean);
  }
  const applyDict = t => rules.reduce((a, [re, r]) => a.replace(re, (m, p) => p + r), t);
  function spoken(c) { if (c.sp === undefined) { c.sp = applyDict(c.text); c.same = c.sp === c.text; } return c.sp; }

  // ---------- Voces ----------
  const REGIONS = [
    ['MX', 'México (es-MX)', v => v.locale === 'es-MX'],
    ['LA', 'Latinoamérica y EE. UU.', v => /^es-(US|419|AR|CO|CL|PE|VE|UY|EC|BO|PY|CR|GT|HN|NI|PA|SV|DO|PR|CU)/i.test(v.locale)],
    ['ES', 'España (es-ES)', v => v.locale === 'es-ES'],
    ['ALL_ES', 'Todo el español', v => /^es/i.test(v.locale)],
    ['ALL', 'Todos los idiomas', () => true]
  ];
  let VOICES = [];
  const regionName = loc => { try { return new Intl.DisplayNames(['es'], { type: 'region' }).of(loc.split('-')[1]) || loc; } catch (_) { return loc; } };

  async function loadVoices() {
    VOICES = await Engine.getVoices();
    ui.region.innerHTML = REGIONS.map(r => `<option value="${r[0]}">${r[1]} (${VOICES.filter(r[2]).length})</option>`).join('');
    let cur = REGIONS.find(r => r[0] === S.region) || REGIONS[0];
    if (!VOICES.some(cur[2])) cur = REGIONS.find(r => VOICES.some(r[2]) && r[0] !== 'LA') || REGIONS[4];
    S.region = cur[0]; ui.region.value = S.region;
    fillVoices();
    const anyEs = VOICES.some(v => /^es/i.test(v.locale));
    const b = ui.voiceBanner;
    if (!anyEs) {
      b.hidden = false;
      b.innerHTML = Engine.native
        ? 'No encontré voces en español instaladas. Abre los ajustes de voz de Android, instala "Síntesis de voz de Google" y descarga los datos de voz de <b>Español (México)</b>.<br><button class="btn" id="bn1">Abrir ajustes de voz</button>'
        : 'Tu navegador no tiene voces en español disponibles.';
      const k = ui.voiceBanner.querySelector('#bn1'); if (k) k.onclick = () => Engine.openTtsSettings();
    } else if (!Engine.native) {
      b.hidden = false; b.textContent = 'Modo navegador: se usan las voces de tu navegador. Para exportar MP3 e instalar voces, usa la app de Android.';
    } else b.hidden = true;
  }
  function fillVoices() {
    const reg = REGIONS.find(r => r[0] === S.region);
    const list = VOICES.filter(reg[2]).sort((a, b) => (b.quality - a.quality) || a.name.localeCompare(b.name));
    ui.voiceSel.innerHTML = list.map((v, i) => {
      const label = Engine.native ? `Voz ${i + 1} · ${regionName(v.locale)}${v.quality >= 400 ? ' ★' : ''} · ${v.network ? 'en línea' : 'sin conexión'}` : v.name;
      return `<option value="${esc(v.name)}">${esc(label)}</option>`;
    }).join('');
    if (!list.some(v => v.name === S.voice)) S.voice = list.length ? list[0].name : '';
    ui.voiceSel.value = S.voice; save();
  }

  // ---------- Modulador ----------
  const SL = [['rate', 'vRate', v => v.toFixed(2) + '×'], ['pitch', 'vPitch', v => v.toFixed(2)], ['volume', 'vVol', v => Math.round(v * 100) + '%'], ['pause', 'vPause', v => v + ' ms']];
  function syncSliders() { SL.forEach(([k, l, f]) => { ui[k].value = S[k]; ui[l].textContent = f(+S[k]); }); }
  function buildPresets() {
    ui.presets.innerHTML = '';
    PRESETS.forEach(p => {
      const b = document.createElement('button');
      b.className = 'chip' + (S.preset === p.id ? ' on' : ''); b.textContent = p.name;
      b.onclick = () => { S.preset = p.id; S.rate = p.rate; S.pitch = p.pitch; S.volume = 1; S.pause = p.pause; syncSliders(); buildPresets(); save(); restartIfPlaying(); preview(); };
      ui.presets.appendChild(b);
    });
  }
  SL.forEach(([k, l, f]) => {
    ui[k].addEventListener('input', () => { S[k] = +ui[k].value; ui[l].textContent = f(S[k]); if (S.preset) { S.preset = ''; buildPresets(); } save(); });
    ui[k].addEventListener('change', restartIfPlaying);
  });

  // ---------- Estado de reproducción ----------
  const P = { chunks: [], cum: [], text: null, idx: 0, enq: 0, end: 0, to: null, session: 0, state: 'stopped', startChar: 0, dirty: true, hl: -1 };
  const AHEAD = 10;
  let view = 'edit', sleepT = null;

  function ensureChunks() {
    const t = ui.editor.value;
    if (P.text === t) return;
    P.text = t; P.chunks = Chunker.chunkText(t, 260); P.dirty = true;
    let a = 0; P.cum = P.chunks.map(c => { const x = a; a += c.text.length; return x; }); P.total = a;
  }
  function renderReader() {
    const t = P.text; let html = '', pos = 0;
    P.chunks.forEach((c, i) => { if (c.s > pos) html += esc(t.slice(pos, c.s)); html += `<span class="ck" data-i="${i}">${esc(c.text)}</span>`; pos = c.e; });
    ui.reader.innerHTML = html + esc(t.slice(pos)); P.dirty = false; P.hl = -1;
  }
  function setView(v) {
    view = v;
    $$('#viewSeg button').forEach(b => b.classList.toggle('on', b.dataset.view === v));
    if (v === 'read') {
      ui.editor.blur(); ensureChunks(); if (P.dirty) renderReader();
      ui.editor.hidden = true; ui.reader.hidden = false;
      const el = ui.reader.querySelector(`.ck[data-i="${P.hl >= 0 ? P.hl : Chunker.indexAt(P.chunks, ui.editor.selectionStart)}"]`);
      if (el) el.scrollIntoView({ block: 'center' });
    } else { ui.reader.hidden = true; ui.editor.hidden = false; }
  }
  function setPlayIcon() { ui.btnPlay.innerHTML = P.state === 'playing' ? ICONS.pause : ICONS.play; }
  function spanOf(i) { return ui.reader.querySelector(`.ck[data-i="${i}"]`); }

  function highlightChunk(i) {
    if (P.hl >= 0 && P.hl !== i) { const o = spanOf(P.hl); if (o) { o.classList.remove('active'); o.textContent = P.chunks[P.hl].text; } }
    P.hl = i; const el = spanOf(i);
    if (el && view === 'read') { el.classList.add('active'); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    const c = P.chunks[i]; ui.now.textContent = c ? c.text : '';
    try { ui.editor.setSelectionRange(c.s, c.s); } catch (_) {}
  }
  function highlightWord(i, st, en) {
    const c = P.chunks[i], el = spanOf(i);
    if (!c || !el || !c.same || st < 0 || en <= st || en > c.text.length) return;
    const t = c.text; el.innerHTML = esc(t.slice(0, st)) + '<mark>' + esc(t.slice(st, en)) + '</mark>' + esc(t.slice(en));
  }
  function updateProgress() {
    const n = P.chunks.length; if (!n) return;
    if (!ui.seek._drag) ui.seek.value = Math.round(P.idx / n * 1000);
    const left = P.total - (P.cum[P.idx] || 0);
    ui.eta.textContent = '≈ ' + fmtMin(left / (900 * S.rate)) + ' restantes';
  }

  function enqueue(flush) {
    const items = [];
    while (P.enq <= P.end && items.length < AHEAD) {
      const c = P.chunks[P.enq];
      items.push({ id: P.session + ':' + P.enq, text: spoken(c), pause: c.paraEnd ? S.pause : 0 });
      P.enq++;
    }
    if (items.length) Engine.speak({ items, voice: S.voice, rate: S.rate, pitch: S.pitch, volume: Math.min(1, S.volume), flush: !!flush }).catch(e => toast(e.message || 'Error de voz'));
  }

  async function play(from, to) {
    const text = ui.editor.value;
    if (!text.trim()) { toast('Escribe o abre un documento primero'); return; }
    try { await Engine.ready(); } catch (e) { toast(e.message); return; }
    if (from == null) {
      const a = ui.editor.selectionStart, b = ui.editor.selectionEnd;
      from = a; if (b > a) to = b;
    }
    ensureChunks();
    if (!P.chunks.length) { toast('No hay texto legible'); return; }
    let i = Chunker.indexAt(P.chunks, from); if (i < 0) i = 0;
    let j = P.chunks.length - 1;
    if (to != null) { j = Chunker.indexAt(P.chunks, Math.max(0, to - 1)); if (j < 0) j = P.chunks.length - 1; j = Math.max(i, j); }
    const fresh = P.state === 'stopped' || P.state === 'preview';
    P.session++; P.idx = i; P.enq = i; P.end = j; P.to = to == null ? null : to; P.state = 'playing';
    if (fresh) P.startChar = P.chunks[i].s;
    setView('read'); setPlayIcon(); Engine.keepAwake(true);
    if (fresh) startSleep();
    enqueue(true); updateProgress();
  }
  function pause() { if (P.state !== 'playing') return; Engine.stop(); P.state = 'paused'; setPlayIcon(); Engine.keepAwake(false); }
  function stopAll(back) {
    Engine.stop(); const was = P.state; P.state = 'stopped'; setPlayIcon(); Engine.keepAwake(false); clearTimeout(sleepT);
    if (back && was !== 'stopped') { try { ui.editor.setSelectionRange(P.startChar, P.startChar); } catch (_) {} ui.seek.value = 0; ui.now.textContent = 'Listo para leer'; ui.eta.textContent = ''; }
  }
  function finish() { stopAll(false); ui.now.textContent = 'Lectura terminada'; ui.seek.value = 1000; ui.eta.textContent = ''; try { ui.editor.setSelectionRange(P.startChar, P.startChar); } catch (_) {} }
  function restartIfPlaying() { if (P.state === 'playing' && P.chunks[P.idx]) play(P.chunks[P.idx].s, P.to); }
  function startSleep() { clearTimeout(sleepT); if (+S.sleep > 0) sleepT = setTimeout(() => { stopAll(false); toast('Temporizador: lectura detenida'); }, S.sleep * 60000); }
  function jump(d) {
    ensureChunks(); if (!P.chunks.length) return;
    const base = P.state === 'playing' || P.state === 'paused' ? P.idx : Math.max(0, Chunker.indexAt(P.chunks, ui.editor.selectionStart));
    const t = Math.min(P.chunks.length - 1, Math.max(0, base + d)), c = P.chunks[t];
    ui.editor.setSelectionRange(c.s, c.s);
    if (P.state === 'playing') play(c.s, P.to); else { P.idx = t; ui.now.textContent = c.text; updateProgress(); }
  }

  Engine.onEvent(e => {
    const [ses, ci] = String(e.id).split(':').map(Number);
    if (ses !== P.session || P.state !== 'playing') return;
    if (e.type === 'start') { P.idx = ci; highlightChunk(ci); updateProgress(); if (P.enq - ci < 8) enqueue(false); }
    else if (e.type === 'range') highlightWord(ci, e.start, e.end);
    else if (e.type === 'done') { if (ci >= P.end) finish(); }
    else if (e.type === 'error') { toast('El motor de voz no pudo leer una frase'); if (ci >= P.end) finish(); }
  });

  async function preview() {
    try { await Engine.ready(); } catch (e) { toast(e.message); return; }
    if (P.state === 'playing') { P.state = 'stopped'; setPlayIcon(); }
    P.session++; P.state = 'preview';
    Engine.speak({ items: [{ id: P.session + ':0', text: applyDict('Hola, soy tu voz en español de México. Así sonará tu documento.'), pause: 0 }], voice: S.voice, rate: S.rate, pitch: S.pitch, volume: Math.min(1, S.volume), flush: true }).catch(() => {});
  }

  // ---------- Editor ----------
  function updateMeta() {
    const t = ui.editor.value, w = (t.match(/\S+/g) || []).length, a = ui.editor.selectionStart, sel = ui.editor.selectionEnd - a;
    ui.meta.textContent = `${nf(t.length)} caracteres · ${nf(w)} palabras · ≈ ${fmtMin(w / (165 * S.rate))} de audio` + (sel ? ` · ${nf(sel)} seleccionados` : ` · cursor en ${nf(a)}`);
  }
  let saveT;
  function persistText() { try { localStorage.setItem('vozmx.t', ui.editor.value); localStorage.setItem('vozmx.title', ui.docTitle.value); } catch (_) {} }
  ui.editor.addEventListener('input', () => { updateMeta(); clearTimeout(saveT); saveT = setTimeout(persistText, 500); });
  ui.docTitle.addEventListener('input', () => { clearTimeout(saveT); saveT = setTimeout(persistText, 500); });
  document.addEventListener('selectionchange', () => { if (document.activeElement === ui.editor) updateMeta(); });
  ui.editor.addEventListener('focus', () => document.body.classList.add('typing'));
  ui.editor.addEventListener('blur', () => setTimeout(() => document.body.classList.remove('typing'), 150));
  ui.reader.addEventListener('click', e => {
    const sp = e.target.closest('.ck'); if (!sp) return;
    const c = P.chunks[+sp.dataset.i]; ui.editor.setSelectionRange(c.s, c.s); play(c.s);
  });
  $$('#viewSeg button').forEach(b => b.onclick = () => setView(b.dataset.view));

  ui.fileInput.addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    stopAll(false); toast('Leyendo ' + f.name + '…', 60000);
    try {
      const r = await Importers.readFile(f, m => toast(m, 60000));
      ui.editor.value = r.text; ui.docTitle.value = r.title; P.text = null; persistText();
      setView('edit'); ui.editor.setSelectionRange(0, 0); updateMeta();
      toast(nf(r.text.length) + ' caracteres cargados');
    } catch (err) { toast(err.message || 'No se pudo leer el archivo', 5000); }
    e.target.value = '';
  });
  ui.btnPaste.onclick = async () => {
    try {
      const t = await navigator.clipboard.readText(); if (!t) return toast('El portapapeles está vacío');
      const a = ui.editor.selectionStart, b = ui.editor.selectionEnd;
      ui.editor.setRangeText(t, a, b, 'end'); setView('edit'); ui.editor.dispatchEvent(new Event('input'));
    } catch (_) { toast('Mantén presionado en el editor y elige "Pegar"'); }
  };
  ui.btnClear.onclick = () => { if (ui.editor.value && !confirm('¿Borrar todo el texto?')) return; stopAll(false); ui.editor.value = ''; ui.docTitle.value = ''; P.text = null; persistText(); setView('edit'); updateMeta(); };

  // ---------- Reproductor ----------
  $$('.player button').forEach(b => b.addEventListener('mousedown', e => e.preventDefault()));
  ui.btnPlay.onclick = () => { if (P.state === 'playing') pause(); else play(); };
  ui.btnStop.onclick = () => stopAll(true);
  ui.btnPrev.onclick = () => jump(-1);
  ui.btnNext.onclick = () => jump(1);
  ui.seek.addEventListener('input', () => { ui.seek._drag = true; });
  ui.seek.addEventListener('change', () => {
    ui.seek._drag = false; ensureChunks(); if (!P.chunks.length) return;
    const c = P.chunks[Math.min(P.chunks.length - 1, Math.floor(ui.seek.value / 1000 * P.chunks.length))];
    ui.editor.setSelectionRange(c.s, c.s);
    if (P.state === 'playing') play(c.s, P.to); else { P.idx = Chunker.indexAt(P.chunks, c.s); ui.now.textContent = c.text; updateProgress(); }
  });

  // ---------- Pestañas ----------
  function setTab(n) {
    $$('.tab').forEach(t => t.classList.toggle('active', t.id === 'tab-' + n));
    $$('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === n));
    if (n === 'export') { renderChapters(); updateExportInfo(); }
  }
  $$('.tabs button').forEach(b => b.onclick = () => setTab(b.dataset.tab));

  // ---------- Ajustes UI ----------
  ui.region.onchange = () => { S.region = ui.region.value; fillVoices(); };
  ui.voiceSel.onchange = () => { S.voice = ui.voiceSel.value; save(); restartIfPlaying(); preview(); };
  ui.btnPreview.onclick = preview;
  ui.dict.value = S.dict; ui.dict.addEventListener('input', () => { S.dict = ui.dict.value; buildRules(); P.text = null; save(); });
  ui.sleep.value = S.sleep; ui.sleep.onchange = () => { S.sleep = +ui.sleep.value; save(); if (P.state === 'playing') startSleep(); };
  ui.kbps.value = S.kbps; ui.kbps.onchange = () => { S.kbps = +ui.kbps.value; save(); };
  ui.btnTtsSettings.onclick = () => Engine.openTtsSettings().catch(e => toast(e.message));
  function applyTheme() { document.documentElement.dataset.theme = S.theme; }
  ui.btnTheme.onclick = () => { S.theme = { auto: 'dark', dark: 'light', light: 'auto' }[S.theme] || 'auto'; applyTheme(); save(); toast('Tema: ' + { auto: 'automático', dark: 'oscuro', light: 'claro' }[S.theme]); };

  // ---------- Exportar MP3 / Audiolibro ----------
  let JOB = null, lastUri = null;
  function exportText() {
    const t = ui.editor.value, a = ui.editor.selectionStart, b = ui.editor.selectionEnd;
    const scope = (document.querySelector('input[name=scope]:checked') || {}).value;
    if (scope === 'selection') return b > a ? t.slice(a, b) : '';
    if (scope === 'cursor') return t.slice(a);
    return t;
  }
  function updateExportInfo() {
    const t = exportText(), w = (t.match(/\S+/g) || []).length;
    ui.exportInfo.textContent = w ? `${nf(w)} palabras · ≈ ${fmtMin(w / (165 * S.rate))} de audio. Se guarda en Descargas/VozMX.` : 'No hay texto en el alcance elegido.';
    if (!ui.fileName.value) ui.fileName.placeholder = sanitize(ui.docTitle.value || 'audio');
    if (!ui.bookTitle.value) ui.bookTitle.placeholder = sanitize(ui.docTitle.value || 'Audiolibro');
  }
  $$('input[name=scope]').forEach(r => r.onchange = updateExportInfo);

  let CH = [];
  function renderChapters() {
    CH = Chunker.detectChapters(ui.editor.value);
    ui.chapters.innerHTML = CH.map((c, i) => `<label class="chrow"><input type="checkbox" data-i="${i}" checked><span>${esc(c.title)}</span><em>${fmtMin(c.chars / 900 / S.rate)}</em></label>`).join('');
  }
  ui.btnDetect.onclick = () => { renderChapters(); toast(CH.length + (CH.length === 1 ? ' sección detectada' : ' secciones detectadas')); };

  function showOverlay(on) { ui.overlay.hidden = !on; }
  function progress(job) {
    const p = job.total ? job.done / job.total : 0;
    ui.ovBar.style.width = Math.round(p * 100) + '%';
    const el = (Date.now() - job.t0) / 1000, eta = p > 0.02 ? el / p * (1 - p) : 0;
    ui.ovInfo.textContent = Math.round(p * 100) + '%' + (eta ? ' · faltan ≈ ' + fmtMin(eta / 60) : '') + ' · Mantén la app abierta';
  }
  async function runJob(title, fn) {
    stopAll(false); JOB = { cancelled: false, t0: Date.now(), done: 0, total: 1, skipped: 0 };
    ui.ovTitle.textContent = title; ui.ovLabel.textContent = ''; ui.ovBar.style.width = '0'; ui.ovInfo.textContent = 'Preparando…';
    showOverlay(true); Engine.keepAwake(true);
    try { await fn(JOB); }
    catch (e) { if (e === CANCEL) toast('Cancelado'); else toast('Error: ' + (e && e.message || e), 6000); }
    finally { showOverlay(false); Engine.keepAwake(false); JOB = null; }
  }
  ui.ovCancel.onclick = () => { if (JOB) { JOB.cancelled = true; ui.ovInfo.textContent = 'Cancelando…'; } };

  async function synthToMp3(chunks, out, job) {
    const w = new Mp3.Mp3Writer(S.kbps), o = await Engine.openOutput(out);
    try {
      for (const c of chunks) {
        if (job.cancelled) throw CANCEL;
        let wav = null;
        for (let a = 0; a < 2 && !wav; a++) {
          try { wav = Mp3.parseWav(Mp3.b64ToBytes((await Engine.synthToFile({ text: spoken(c), voice: S.voice, rate: S.rate, pitch: S.pitch })).data)); }
          catch (e) { if (job.cancelled) throw CANCEL; }
        }
        if (wav) w.addPcm(wav, S.volume); else job.skipped++;
        if (c.paraEnd && S.pause) w.addSilence(S.pause);
        const part = w.take(); if (part) await Engine.writeOutput(o.id, part);
        job.done++; progress(job);
      }
      const tail = w.finish(); if (tail) await Engine.writeOutput(o.id, tail);
      return await Engine.closeOutput(o.id, false);
    } catch (e) { try { await Engine.closeOutput(o.id, true); } catch (_) {} throw e; }
  }
  function showResult(r, multi) {
    ui.resultCard.hidden = false; ui.resultPath.textContent = 'Guardado en: ' + r.path + (multi ? ' (y los demás archivos de esa carpeta)' : '');
    lastUri = multi ? null : r.uri; ui.resultBtns.style.display = multi ? 'none' : 'grid';
    ui.resultCard.scrollIntoView({ behavior: 'smooth' });
  }
  const needNative = () => { if (!Engine.native) { toast('Exportar MP3 solo funciona en la app instalada en Android.', 4500); return true; } return false; };

  ui.btnExport.onclick = async () => {
    if (needNative()) return;
    const text = exportText(); if (!text.trim()) return toast('No hay texto en el alcance elegido');
    try { await Engine.ready(); } catch (e) { return toast(e.message); }
    const chunks = Chunker.chunkText(text, 900), name = sanitize(ui.fileName.value || ui.docTitle.value || 'audio');
    await runJob('Exportando MP3', async job => {
      job.total = chunks.length; ui.ovLabel.textContent = name + '.mp3';
      const r = await synthToMp3(chunks, { name: name + '.mp3', folder: '' }, job);
      showResult(r, false); toast(job.skipped ? `Listo (${job.skipped} frases omitidas)` : 'MP3 guardado');
    });
  };
  ui.btnBook.onclick = async () => {
    if (needNative()) return;
    const text = ui.editor.value; if (!text.trim()) return toast('Escribe o abre un documento primero');
    try { await Engine.ready(); } catch (e) { return toast(e.message); }
    if (!CH.length) renderChapters();
    const sel = $$('#chapters input:checked').map(i => CH[+i.dataset.i]); if (!sel.length) return toast('Elige al menos un capítulo');
    const title = sanitize(ui.bookTitle.value || ui.docTitle.value || 'Audiolibro'), single = ui.bookMode.value === 'single';
    const parts = sel.map(c => Chunker.chunkText(text.slice(c.start, c.end), 900));
    await runJob('Creando audiolibro', async job => {
      job.total = parts.reduce((a, p) => a + p.length, 0) || 1;
      let last;
      if (single) { ui.ovLabel.textContent = title; last = await synthToMp3([].concat(...parts), { name: title + '.mp3', folder: title }, job); }
      else for (let i = 0; i < sel.length; i++) {
        ui.ovLabel.textContent = `Capítulo ${i + 1} de ${sel.length}: ${sel[i].title}`;
        last = await synthToMp3(parts[i], { name: String(i + 1).padStart(2, '0') + ' - ' + sanitize(sel[i].title) + '.mp3', folder: title }, job);
      }
      const multi = !single && sel.length > 1;
      showResult(multi ? { path: 'Descargas/VozMX/' + title } : last, multi); toast('Audiolibro listo');
    });
  };
  ui.btnOpenFile.onclick = () => lastUri && Engine.openFile(lastUri).catch(e => toast(e.message));
  ui.btnShareFile.onclick = () => lastUri && Engine.shareFile(lastUri).catch(e => toast(e.message));

  // ---------- Inicio ----------
  const SAMPLE = 'Bienvenido a VozMX.\n\nEscribe o pega tu texto, o abre un documento de Word o PDF. Coloca el cursor donde quieras empezar y presiona reproducir. En la pestaña Voz puedes elegir la voz y ajustar el tono, la velocidad y las pausas.\n\nCuando termines, en la pestaña Exportar puedes guardar el audio en MP3 o crear un audiolibro completo.';
  applyTheme(); syncSliders(); buildPresets(); buildRules();
  try { ui.editor.value = localStorage.getItem('vozmx.t') || SAMPLE; ui.docTitle.value = localStorage.getItem('vozmx.title') || ''; } catch (_) { ui.editor.value = SAMPLE; }
  updateMeta(); setPlayIcon();
  Engine.init().then(loadVoices).catch(e => { ui.voiceBanner.hidden = false; ui.voiceBanner.textContent = e.message || 'No se pudo iniciar el motor de voz'; });
})();
