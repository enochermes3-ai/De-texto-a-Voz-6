// Se ejecuta después de "npx cap add android":
// 1) permisos/queries para el motor de voz, 2) minSdk 29, 3) copia el plugin nativo e icono.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const android = path.join(root, 'android');
if (!fs.existsSync(android)) { console.error('Falta la carpeta android. Ejecuta primero: npx cap add android'); process.exit(1); }

// 1) AndroidManifest
const mf = path.join(android, 'app/src/main/AndroidManifest.xml');
let xml = fs.readFileSync(mf, 'utf8');
if (!xml.includes('TTS_SERVICE')) {
  xml = xml.replace('<application', '<queries>\n        <intent><action android:name="android.intent.action.TTS_SERVICE" /></intent>\n    </queries>\n\n    <application');
}
if (!xml.includes('largeHeap')) xml = xml.replace('<application', '<application android:largeHeap="true"');
fs.writeFileSync(mf, xml);

// 2) minSdk 29 (guardado en Descargas con MediaStore)
const vg = path.join(android, 'variables.gradle');
if (fs.existsSync(vg)) {
  fs.writeFileSync(vg, fs.readFileSync(vg, 'utf8').replace(/minSdkVersion\s*=\s*\d+/, 'minSdkVersion = 29'));
}

// 3) Overlay (plugin Java, MainActivity, icono)
function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name), d = path.join(dst, e.name);
    if (e.isDirectory()) copyDir(s, d); else { fs.copyFileSync(s, d); console.log('OK  ' + path.relative(root, d)); }
  }
}
copyDir(path.join(root, 'native/android-overlay'), android);
console.log('Android listo.');
