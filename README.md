# VozMX · Texto a voz en español de México

App Android (Capacitor + plugin nativo en Java) para convertir texto, Word y PDF en voz.

## Qué incluye
- Varias voces del sistema, con filtro por región (México primero) y botón "Probar voz".
- **Modulador de voz**: presets (Mexicano natural, Locutor, Narrador cálido, Noticiero, Cuentacuentos, Voz grave…), velocidad, tono, volumen y pausa entre párrafos.
- Escuchar **desde donde esté el cursor** (o solo la selección); toca cualquier frase en modo *Lectura* para saltar ahí. Resaltado de frase y palabra mientras lee.
- Abrir **.docx, .pdf, .txt, .md, .html, .rtf**, escribir o pegar texto. Autoguardado.
- **Exportar a MP3** (desde el cursor, selección o todo) a `Descargas/VozMX`.
- **Audiolibro automático**: detecta capítulos y crea un MP3 por capítulo o uno solo.
- Diccionario de pronunciación, temporizador de sueño, tema claro/oscuro, pantalla activa durante la exportación.

## Compilar el APK con GitHub (sin instalar nada)
1. Crea un repositorio nuevo en GitHub y sube **todo el contenido de esta carpeta** (incluida `.github/`).
2. Ve a la pestaña **Actions** → "Compilar APK" (corre solo al hacer push; también con *Run workflow*).
3. Al terminar (5–10 min), abre la ejecución y descarga el artefacto **VozMX-apk** → contiene `app-debug.apk`.
4. Pásalo al teléfono e instálalo (permite "instalar apps de orígenes desconocidos").

## Requisitos en el teléfono
- Android 10 o superior.
- Motor "Síntesis de voz de Google" con la voz **Español (México)** descargada (Ajustes → Voz → Instalar datos de voz). La app tiene un botón que abre esos ajustes.

## Estructura
```
www/                      interfaz web (index.html, css, js)
native/android-overlay/   plugin Java VozTts, MainActivity e icono
scripts/copy-libs.js      copia lamejs, mammoth y pdf.js a www/lib
scripts/patch-android.js  aplica permisos, minSdk 29 y el plugin al proyecto Android
.github/workflows/        compilación automática del APK
```

## Probar en PC (solo interfaz)
`npm install && npm run serve` → abre http://localhost:8080. Usa las voces del navegador; el MP3 requiere la app Android.

## Notas
- El APK es *debug* (instalable directamente). Para publicar en Play Store hay que firmar una versión release.
- PDF escaneados (imágenes) no tienen texto y no se pueden leer sin OCR.
- La lectura en segundo plano depende del motor de voz del sistema; para audiolibros largos usa el MP3.
