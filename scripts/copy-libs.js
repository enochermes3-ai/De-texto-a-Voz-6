// Copia las librerías de node_modules a www/lib (la app funciona sin internet).
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const out = path.join(root, 'www', 'lib');
fs.mkdirSync(out, { recursive: true });

const files = [
  ['lamejs/lame.min.js', 'lame.min.js'],
  ['mammoth/mammoth.browser.min.js', 'mammoth.browser.min.js'],
  ['pdfjs-dist/build/pdf.min.js', 'pdf.min.js'],
  ['pdfjs-dist/build/pdf.worker.min.js', 'pdf.worker.min.js']
];
let fail = false;
for (const [rel, name] of files) {
  const src = path.join(root, 'node_modules', rel);
  if (!fs.existsSync(src)) { console.error('No se encontró ' + rel + ' (¿corriste npm install?)'); fail = true; continue; }
  fs.copyFileSync(src, path.join(out, name));
  console.log('OK  www/lib/' + name);
}
if (fail) process.exit(1);
