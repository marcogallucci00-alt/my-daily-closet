// ==================== STUDIO FOTO ====================
// Scontorna il capo con un modello di segmentazione (U2-Netp, Apache-2.0) che gira
// sul dispositivo: la foto non viene inviata a nessun server, si scaricano solo
// runtime e modello al primo uso. I pixel del capo restano quelli originali.
const Studio = (() => {
    const ORT_BASE = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';
    const MODEL_URL = 'https://huggingface.co/BritishWerewolf/U-2-Netp/resolve/7112208d/onnx/model.onnx';
    const MODEL_SHA256 = '309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8';
    const SIZE = 320;
    let sessionPromise = null;

    function loadScript(src){
        return new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = src;
            s.onload = resolve;
            s.onerror = () => { s.remove(); reject(new Error('Runtime non raggiungibile')); };
            document.head.appendChild(s);
        });
    }
    async function modelBytes(){
        const cache = window.caches ? await caches.open('studio-models') : null;
        let res = cache ? await cache.match(MODEL_URL) : null;
        const cached = !!res;
        if (!res){
            res = await fetch(MODEL_URL);
            if (!res.ok) throw new Error('Modello non scaricabile');
        }
        const copy = res.clone();
        const bytes = await res.arrayBuffer();
        if (window.crypto && crypto.subtle){
            const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)))
                .map(b => b.toString(16).padStart(2,'0')).join('');
            if (hash !== MODEL_SHA256) throw new Error('Modello non integro');
        }
        if (cache && !cached) await cache.put(MODEL_URL, copy);
        return bytes;
    }
    function session(){
        if (!sessionPromise){
            sessionPromise = (async () => {
                if (!window.ort) await loadScript(ORT_BASE + 'ort.wasm.min.js');
                ort.env.wasm.wasmPaths = ORT_BASE;
                ort.env.wasm.numThreads = 1;
                return ort.InferenceSession.create(await modelBytes(), { executionProviders:['wasm'] });
            })();
            sessionPromise.catch(() => { sessionPromise = null; });
        }
        return sessionPromise;
    }
    function loadImage(src){
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error('Immagine non leggibile'));
            img.src = src;
        });
    }
    function canvas(w, h){
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        return c;
    }
    async function predictMask(img){
        const s = await session();
        const c = canvas(SIZE, SIZE);
        const ctx = c.getContext('2d', { willReadFrequently:true });
        ctx.drawImage(img, 0, 0, SIZE, SIZE);
        const px = ctx.getImageData(0, 0, SIZE, SIZE).data;
        let max = 1;
        for (let i=0; i<px.length; i+=4) max = Math.max(max, px[i], px[i+1], px[i+2]);
        const mean = [0.485,0.456,0.406], std = [0.229,0.224,0.225];
        const input = new Float32Array(3*SIZE*SIZE);
        for (let p=0; p<SIZE*SIZE; p++){
            for (let ch=0; ch<3; ch++) input[ch*SIZE*SIZE+p] = (px[p*4+ch]/max - mean[ch]) / std[ch];
        }
        const out = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', input, [1,3,SIZE,SIZE]) });
        return out[s.outputNames[0]].data;
    }
    // Ritorna un PNG trasparente, ritagliato e centrato, oppure null se non trova un soggetto.
    async function cutout(dataUrl){
        const img = await loadImage(dataUrl);
        const pred = await predictMask(img);
        let lo = Infinity, hi = -Infinity;
        for (let i=0; i<SIZE*SIZE; i++){ lo = Math.min(lo, pred[i]); hi = Math.max(hi, pred[i]); }
        if (hi - lo < 1e-6) return null;

        const small = canvas(SIZE, SIZE);
        const smallData = small.getContext('2d').createImageData(SIZE, SIZE);
        for (let i=0; i<SIZE*SIZE; i++){
            const v = (pred[i]-lo) / (hi-lo);
            const t = Math.min(1, Math.max(0, (v-0.2)/0.6));
            smallData.data[i*4+3] = Math.round(255 * t*t*(3-2*t));
        }
        small.getContext('2d').putImageData(smallData, 0, 0);

        const full = canvas(img.width, img.height);
        const fctx = full.getContext('2d', { willReadFrequently:true });
        fctx.drawImage(img, 0, 0);
        fctx.globalCompositeOperation = 'destination-in';
        fctx.imageSmoothingQuality = 'high';
        fctx.drawImage(small, 0, 0, img.width, img.height);

        const data = fctx.getImageData(0, 0, img.width, img.height).data;
        let x0 = img.width, y0 = img.height, x1 = 0, y1 = 0, count = 0;
        for (let y=0; y<img.height; y++){
            for (let x=0; x<img.width; x++){
                if (data[(y*img.width+x)*4+3] > 40){
                    count++;
                    if (x<x0) x0=x; if (x>x1) x1=x; if (y<y0) y0=y; if (y>y1) y1=y;
                }
            }
        }
        const coverage = count / (img.width*img.height);
        if (coverage < 0.02 || coverage > 0.97) return null;

        const w = x1-x0+1, h = y1-y0+1;
        const side = Math.round(Math.max(w, h) * 1.08);
        const outSide = Math.min(side, 900);
        const scale = outSide / side;
        const result = canvas(outSide, outSide);
        const rctx = result.getContext('2d');
        rctx.imageSmoothingQuality = 'high';
        rctx.drawImage(full, x0, y0, w, h, (outSide-w*scale)/2, (outSide-h*scale)/2, w*scale, h*scale);
        return result.toDataURL('image/png');
    }
    // Colore dominante tra quelli della palette, contando solo i pixel opachi.
    async function dominantColor(dataUrl, palette){
        const img = await loadImage(dataUrl);
        const c = canvas(64, 64);
        const ctx = c.getContext('2d', { willReadFrequently:true });
        ctx.drawImage(img, 0, 0, 64, 64);
        const px = ctx.getImageData(0, 0, 64, 64).data;
        const counts = {};
        let total = 0;
        for (let i=0; i<px.length; i+=4){
            if (px[i+3] < 200) continue;
            const id = classify(px[i], px[i+1], px[i+2]);
            counts[id] = (counts[id]||0)+1;
            total++;
        }
        if (!total) return null;
        const [id, n] = Object.entries(counts).sort((a,b)=>b[1]-a[1])[0];
        const chosen = n/total < 0.4 ? 'multicolore' : id;
        return palette.some(p => p.id === chosen) ? chosen : null;
    }
    function classify(r, g, b){
        const max = Math.max(r,g,b), min = Math.min(r,g,b);
        const v = max/255, s = max ? (max-min)/max : 0;
        if (v < 0.2) return 'nero';
        if (s < 0.12) return v > 0.78 ? 'bianco' : (v < 0.3 ? 'nero' : 'grigio');
        const d = max-min;
        let h = max===r ? ((g-b)/d)%6 : max===g ? (b-r)/d+2 : (r-g)/d+4;
        h = (h*60+360)%360;
        if (h >= 15 && h < 50){
            if (s < 0.4 && v > 0.55) return 'beige';
            return v < 0.6 ? 'marrone' : 'arancione';
        }
        if (h >= 50 && h < 70) return s < 0.3 ? 'beige' : 'giallo';
        if (h >= 70 && h < 170) return 'verde';
        if (h >= 170 && h < 205) return 'azzurro';
        if (h >= 205 && h < 255) return v > 0.75 && s < 0.55 ? 'azzurro' : 'blu';
        if (h >= 255 && h < 300) return 'viola';
        if (h >= 300 && h < 345) return 'rosa';
        return s < 0.5 && v > 0.75 ? 'rosa' : 'rosso';
    }
    return { cutout, dominantColor, warmUp: () => session().catch(() => {}) };
})();
