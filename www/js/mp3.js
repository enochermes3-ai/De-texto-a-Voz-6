/* WAV (PCM 16 bits) -> MP3 con lamejs, en flujo (sin cargar todo en memoria). */
(function (g) {
  'use strict';

  function b64ToBytes(b64) {
    const bin = atob(b64), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  }
  function bytesToB64(u8) {
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  }

  /** Lee un WAV y devuelve {pcm:Int16Array, sr, ch} o null si no hay audio. */
  function parseWav(u8) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    if (u8.length < 44) return null;
    let ch = 1, sr = 22050, bits = 16, pos = 12;
    while (pos + 8 <= u8.length) {
      const id = String.fromCharCode(u8[pos], u8[pos + 1], u8[pos + 2], u8[pos + 3]);
      let size = dv.getUint32(pos + 4, true);
      if (id === 'fmt ') { ch = dv.getUint16(pos + 10, true); sr = dv.getUint32(pos + 12, true); bits = dv.getUint16(pos + 22, true); }
      if (id === 'data') {
        const start = pos + 8;
        if (size === 0 || start + size > u8.length) size = u8.length - start;
        size -= size % 2;
        if (bits !== 16 || size <= 0) return null;
        return { pcm: new Int16Array(u8.slice(start, start + size).buffer), sr, ch };
      }
      pos += 8 + size + (size & 1);
    }
    return null;
  }

  class Mp3Writer {
    constructor(kbps) { this.kbps = kbps || 128; this.enc = null; this.parts = []; this.size = 0; this.pendingSilence = 0; }
    _init(sr, ch) { this.sr = sr; this.ch = ch; this.enc = new lamejs.Mp3Encoder(ch, sr, this.kbps); if (this.pendingSilence) { const p = this.pendingSilence; this.pendingSilence = 0; this.addSilence(p); } }
    _push(out) {
      if (!out || !out.length) return;
      const c = new Uint8Array(out.length); c.set(out);
      this.parts.push(c); this.size += c.length;
    }
    _encode(mono) {
      for (let i = 0; i < mono.length; i += 1152) this._push(this.enc.encodeBuffer(mono.subarray(i, i + 1152)));
    }
    addPcm(w, gain) {
      if (!this.enc) this._init(w.sr, w.ch === 2 ? 2 : 1);
      let pcm = w.pcm;
      if (Math.abs(gain - 1) > 0.01) {
        const o = new Int16Array(pcm.length);
        for (let i = 0; i < pcm.length; i++) { const v = pcm[i] * gain; o[i] = v > 32767 ? 32767 : v < -32768 ? -32768 : v; }
        pcm = o;
      }
      if (w.ch === 2) {
        const n = pcm.length >> 1, L = new Int16Array(n), R = new Int16Array(n);
        for (let i = 0; i < n; i++) { L[i] = pcm[2 * i]; R[i] = pcm[2 * i + 1]; }
        for (let i = 0; i < n; i += 1152) this._push(this.enc.encodeBuffer(L.subarray(i, i + 1152), R.subarray(i, i + 1152)));
      } else this._encode(pcm);
    }
    addSilence(ms) {
      if (!this.enc) { this.pendingSilence += ms; return; }
      const n = Math.round(this.sr * ms / 1000), z = new Int16Array(Math.min(n, this.sr * 5));
      if (this.ch === 2) { for (let i = 0; i < z.length; i += 1152) this._push(this.enc.encodeBuffer(z.subarray(i, i + 1152), z.subarray(i, i + 1152))); }
      else this._encode(z);
    }
    _drain() {
      const all = new Uint8Array(this.size); let o = 0;
      for (const p of this.parts) { all.set(p, o); o += p.length; }
      this.parts = []; this.size = 0;
      return bytesToB64(all);
    }
    /** Devuelve base64 cuando hay ≥ 384 KB acumulados. */
    take() { return this.size >= 393216 ? this._drain() : null; }
    finish() {
      if (this.enc) this._push(this.enc.flush());
      return this.size ? this._drain() : null;
    }
  }

  g.Mp3 = { b64ToBytes, bytesToB64, parseWav, Mp3Writer };
})(window);
