/* Lectura de documentos: txt, md, html, rtf, docx, pdf. */
(function (g) {
  'use strict';

  const ext = n => (n.split('.').pop() || '').toLowerCase();
  const baseName = n => n.replace(/\.[^.]+$/, '');

  function clean(t) {
    return t.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  function decodeText(buf) {
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); }
    catch (_) { return new TextDecoder('windows-1252').decode(buf); }
  }

  function htmlToText(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script,style,noscript').forEach(e => e.remove());
    doc.querySelectorAll('p,div,br,li,h1,h2,h3,h4,h5,h6,tr,section,article').forEach(e => e.append('\n'));
    return doc.body.textContent || '';
  }

  function rtfToText(r) {
    return r.replace(/\\par[d]?/g, '\n').replace(/\\'([0-9a-f]{2})/gi, (m, h) => String.fromCharCode(parseInt(h, 16)))
      .replace(/\{\\\*[^{}]*\}/g, '').replace(/\\[a-z]+-?\d* ?/gi, '').replace(/[{}]/g, '');
  }

  function reflow(lines) {
    const out = []; let cur = '';
    for (const raw of lines) {
      const l = raw.replace(/\s+/g, ' ').trim();
      if (!l) { if (cur) { out.push(cur); cur = ''; } continue; }
      if (/^\d{1,4}$/.test(l)) continue; // números de página
      if (!cur) { cur = l; continue; }
      if (/[a-záéíóúñ]-$/i.test(cur) && /^[a-záéíóúñü]/.test(l)) cur = cur.slice(0, -1) + l;
      else if (!/[.!?:;…"”»)]$/.test(cur) || /^[a-záéíóúñü,;]/.test(l)) cur += ' ' + l;
      else { out.push(cur); cur = l; }
    }
    if (cur) out.push(cur);
    return out.join('\n\n');
  }

  async function readPdf(buf, status) {
    if (!g.pdfjsLib) throw new Error('El lector de PDF no está disponible');
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js';
    const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
    const lines = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      status('Leyendo PDF… página ' + p + ' de ' + pdf.numPages);
      const tc = await (await pdf.getPage(p)).getTextContent();
      let line = '', lastY = null;
      for (const it of tc.items) {
        const y = it.transform ? it.transform[5] : 0;
        if (lastY !== null && Math.abs(y - lastY) > 3) { lines.push(line); line = ''; }
        line += it.str; lastY = y;
        if (it.hasEOL) { lines.push(line); line = ''; lastY = null; }
      }
      if (line) lines.push(line);
      lines.push('');
    }
    const text = reflow(lines);
    if (text.replace(/\s/g, '').length < 20) throw new Error('El PDF no tiene texto (parece escaneado). Usa un PDF con texto seleccionable.');
    return text;
  }

  async function readFile(file, status) {
    status = status || (() => {});
    const e = ext(file.name), buf = await file.arrayBuffer();
    let text;
    if (e === 'pdf') text = await readPdf(buf, status);
    else if (e === 'docx') {
      if (!g.mammoth) throw new Error('El lector de Word no está disponible');
      text = (await mammoth.extractRawText({ arrayBuffer: buf })).value;
    }
    else if (e === 'doc') throw new Error('El formato .doc antiguo no es compatible. Guárdalo como .docx y vuelve a abrirlo.');
    else if (e === 'html' || e === 'htm') text = htmlToText(decodeText(buf));
    else if (e === 'rtf') text = rtfToText(decodeText(buf));
    else text = decodeText(buf); // txt, md, csv, etc.
    text = clean(text);
    if (!text) throw new Error('No se encontró texto en el archivo');
    return { title: baseName(file.name), text };
  }

  g.Importers = { readFile };
})(window);
