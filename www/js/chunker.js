/* Divide el texto en frases/bloques con posiciones exactas, y detecta capítulos. */
(function (g) {
  'use strict';
  const ABBR = new Set(['sr','sra','srta','dr','dra','lic','ing','prof','arq','mtro','mtra','av','núm','tel','ud','uds','vs','pág','pp','cap','art','col','gral','dpto','depto','vol','ed','fig','ej','mr','mrs','ms','st','jr']);
  const HAS_WORD = /[\p{L}\p{N}]/u;
  const CLOSERS = /[.!?…"”’»)\]]/;

  function sentenceSpans(t, from, to) {
    const spans = [];
    let s = from, i = from;
    while (i < to) {
      const ch = t[i];
      if (ch === '.' || ch === '!' || ch === '?' || ch === '…') {
        let j = i + 1;
        while (j < to && CLOSERS.test(t[j])) j++;
        let boundary = true;
        if (ch === '.' && j === i + 1) {
          const prev = t[i - 1] || '', next = t[j];
          if (/\d/.test(prev) && next !== undefined && /\d/.test(next)) boundary = false;      // 3.5
          else if (next !== undefined && !/\s/.test(next)) boundary = false;                     // sitio.com
          else {
            const m = /([A-Za-zÁÉÍÓÚÜáéíóúüÑñ]+)$/.exec(t.slice(Math.max(s, i - 12), i));
            if (m && (ABBR.has(m[1].toLowerCase()) || m[1].length === 1)) boundary = false;      // Dr. / J.
          }
        }
        if (boundary) { spans.push([s, j]); s = j; }
        i = j;
      } else i++;
    }
    if (s < to) spans.push([s, to]);
    return spans;
  }

  function trimSpan(t, s, e) {
    while (s < e && /\s/.test(t[s])) s++;
    while (e > s && /\s/.test(t[e - 1])) e--;
    return e > s ? [s, e] : null;
  }

  function splitLong(t, s, e, max, out) {
    while (e - s > max) {
      let k = -1;
      for (let p = s + max; p > s + max * 0.4; p--) if (',;:'.includes(t[p - 1])) { k = p; break; }
      if (k < 0) for (let p = s + max; p > s + max * 0.4; p--) if (t[p - 1] === ' ') { k = p; break; }
      if (k < 0) k = s + max;
      const sp = trimSpan(t, s, k); if (sp) out.push(sp);
      s = k;
    }
    const sp = trimSpan(t, s, e); if (sp) out.push(sp);
  }

  /** Devuelve [{s,e,text,paraEnd}] con posiciones absolutas en `text`. */
  function chunkText(text, maxLen) {
    maxLen = maxLen || 280;
    const chunks = [];
    const lineRe = /[^\n]+/g;
    let m;
    while ((m = lineRe.exec(text))) {
      const ls = m.index, le = ls + m[0].length;
      const pieces = [];
      for (const [a, b] of sentenceSpans(text, ls, le)) {
        const sp = trimSpan(text, a, b);
        if (sp) splitLong(text, sp[0], sp[1], maxLen, pieces);
      }
      const line = [];
      let cur = null;
      for (const [s, e] of pieces) {
        if (cur && e - cur[0] <= maxLen) cur[1] = e;
        else { if (cur) line.push(cur); cur = [s, e]; }
      }
      if (cur) line.push(cur);
      line.forEach((c, i) => {
        const t = text.slice(c[0], c[1]);
        const last = i === line.length - 1;
        if (HAS_WORD.test(t)) chunks.push({ s: c[0], e: c[1], text: t, paraEnd: last });
        else if (last && chunks.length) chunks[chunks.length - 1].paraEnd = true;
      });
    }
    return chunks;
  }

  /** Primer bloque que termina después de `pos` (o -1). */
  function indexAt(chunks, pos) {
    let lo = 0, hi = chunks.length - 1, ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (chunks[mid].e > pos) { ans = mid; hi = mid - 1; } else lo = mid + 1;
    }
    return ans;
  }

  function detectChapters(text) {
    const re = /^[ \t]*(#{1,2}[ \t]+[^\n]+|(?:cap[ií]tulo|chapter|parte|libro|pr[oó]logo|ep[ií]logo|introducci[oó]n|secci[oó]n)\b[^\n]{0,70})[ \t]*$/gim;
    const marks = [];
    let m;
    while ((m = re.exec(text))) marks.push({ i: m.index + m[0].indexOf(m[1]), t: m[1].replace(/^#+\s*/, '').trim() });
    if (!marks.length) return [{ title: 'Documento completo', start: 0, end: text.length, chars: text.length }];
    const out = [];
    if (marks[0].i > 0 && text.slice(0, marks[0].i).replace(/\s/g, '').length >= 200) out.push({ title: 'Inicio', start: 0, end: marks[0].i });
    marks.forEach((k, n) => out.push({ title: k.t.slice(0, 80), start: k.i, end: n + 1 < marks.length ? marks[n + 1].i : text.length }));
    out.forEach(c => { c.chars = c.end - c.start; });
    return out;
  }

  g.Chunker = { chunkText, indexAt, detectChapters };
})(typeof window !== 'undefined' ? window : globalThis);
