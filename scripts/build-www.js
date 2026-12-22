// Prepara la cartella www/ per Capacitor: i file della PWA + il runtime del ritaglio in locale.
// Il service worker non serve nell'app nativa (i file sono già dentro il pacchetto).
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = path.join(root, 'www');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const f of ['index.html','styles.css','app.js','studio.js','extras.js','sync.js','manifest.webmanifest','privacy.html','icon-192.png','icon-512.png','apple-touch-icon.png'])
    fs.copyFileSync(path.join(root, f), path.join(out, f));
fs.cpSync(path.join(root, 'fonts'), path.join(out, 'fonts'), { recursive: true });
// I modelli del ritaglio stanno dentro l'app nativa: funziona subito e offline, senza scaricare nulla.
// L'app nativa usa Apple Vision / ML Kit e, in riserva, i modelli leggeri: il modello pesante (SlimSAM) resta solo per il web da computer.
fs.cpSync(path.join(root, 'models'), path.join(out, 'models'), { recursive: true, filter: src => !/(vision_encoder|prompt_encoder_mask_decoder)\.onnx$/.test(src) });
const dist = path.join(root, 'node_modules', 'onnxruntime-web', 'dist');
fs.mkdirSync(path.join(out, 'ort'), { recursive: true });
// Ritaglio su CPU (wasm) e su GPU (webgpu): i file effettivamente usati dal runtime.
for (const f of ['ort.wasm.min.js','ort-wasm-simd-threaded.wasm','ort-wasm-simd-threaded.mjs']) {
    const src = path.join(dist, f);
    if (!fs.existsSync(src)) { console.error('Manca ' + f + ': esegui prima "npm install"'); process.exit(1); }
    fs.copyFileSync(src, path.join(out, 'ort', f));
}
// Il Capacitor nativo inietta il proprio runtime: il tag <script> del web non serve altro.
console.log('www/ pronta');
