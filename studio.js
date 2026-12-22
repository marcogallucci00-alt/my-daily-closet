// ==================== STUDIO FOTO ====================
// Ritaglio "tocca il capo" con SlimSAM (Apache-2.0): la persona indica cosa tenere,
// il modello gira sul dispositivo e la foto non viene inviata a nessun server.
// Si scaricano solo runtime e modello al primo uso. I pixel restano quelli originali.
const Studio = (() => {
    // Nell'app per gli store il runtime è incluso (cartella ort/, copiata dalla build): niente codice scaricato.
    const NATIVE = location.protocol === 'capacitor:' || !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
    const ORT_BASE = NATIVE ? './ort/' : 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';
    const REPO = 'https://huggingface.co/Xenova/slimsam-77-uniform/resolve/5850ab45f587c112167512ffef949107115e26a0/onnx/';
    const MODELS = {
        encoder: ['vision_encoder.onnx', '9f8433273a6750b587779baa0cf5508111001bf7e7acfcf585d370139fd366d0'],
        decoder: ['prompt_encoder_mask_decoder.onnx', 'f4514391764fbd56e08e119060d874ecd7d52994bfb1968af159e12d4943b5bb']
    };
    const LIGHT = {
        silueta: ['silueta.onnx', '75da6c8d2f8096ec743d071951be73b4a8bc7b3e51d9a6625d63644f90ffeedb'],   // U2-Net ridotto, 44 MB
        tiny: ['u2netp.onnx', '309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8']        // U2-Net piccolo, 4,5 MB
    };
    const LIGHT_SIZE = 320;
    const SIZE = 1024, LOW = 256;
    let sessionsPromise = null;
    let backend = (typeof navigator !== 'undefined' && navigator.gpu) ? 'webgpu' : 'wasm';  // GPU se c'è, altrimenti CPU
    let last = null;    // ultima foto preparata: riaprire la selezione è immediato
    let queue = Promise.resolve();
    // Il runtime non regge due calcoli insieme (annulla e riapri, tocchi ravvicinati): uno alla volta.
    const oneAtATime = fn => (...args) => {
        const result = queue.then(() => fn(...args));
        queue = result.catch(() => {});
        return result;
    };

    function loadScript(src){
        return new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = src;
            s.onload = resolve;
            s.onerror = () => { s.remove(); reject(new Error('Runtime non raggiungibile')); };
            document.head.appendChild(s);
        });
    }
    // ---- scelta del metodo, dal più preciso al più leggero: sam (PC) > silueta > tiny > off ----
    const LEVELS = ['sam', 'silueta', 'tiny', 'off'];
    const store = {
        get: k => { try { return localStorage.getItem(k); } catch(_){ return null; } },
        set: (k, v) => { try { localStorage.setItem(k, v); } catch(_){} },
        del: k => { try { localStorage.removeItem(k); } catch(_){} }
    };
    const isPhone = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/i.test(navigator.platform));
    let downgradeNotice = '';
    (function detectCrash(){
        // se l'ultima analisi non è finita, la pagina è stata chiusa dal sistema (memoria): scende di un livello
        const unfinished = store.get('studioRun');
        if (unfinished){
            const at = Math.max(LEVELS.indexOf(unfinished), LEVELS.indexOf(store.get('studioLevel') || 'sam'));
            const next = LEVELS[Math.min(at + 1, LEVELS.length - 1)];
            store.set('studioLevel', next);
            store.del('studioRun');
            const where = store.get('studioStage') || '?';
            downgradeNotice = next === 'off'
                ? 'Lo Studio automatico si è chiuso per memoria: su questo telefono usa «Incolla ritaglio» o la foto originale.'
                : 'Lo Studio si era chiuso per memoria (fase: ' + where + '): ora uso un metodo più leggero.';
        }
        const clear = () => store.del('studioRun');
        window.addEventListener('pagehide', clear);
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') clear(); });
    })();
    const stage = name => store.set('studioStage', name);
    function level(){
        if (isPhone && !NATIVE) return 'off';     // nel browser del telefono l'analisi chiudeva la pagina: solo nell'app
        const saved = store.get('studioLevel') || (NATIVE ? 'silueta' : 'sam');
        return NATIVE && saved === 'sam' ? 'silueta' : saved;    // l'app nativa non include il modello pesante
    }
    let progressFn = null;
    const hex = buf => Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2,'0')).join('');
    // Scarica con avanzamento. Prima dal nostro sito (stesso indirizzo dell'app: veloce, niente reindirizzamenti),
    // poi, se manca, dall'origine del modello.
    async function download(urls, label){
        let lastErr = null;
        for (const url of urls){
            for (let attempt = 0; attempt < 2; attempt++){
                try {
                    const res = await fetch(url, { cache:'no-store' });
                    if (!res.ok) throw new Error('HTTP ' + res.status);
                    const total = Number(res.headers.get('Content-Length')) || 0;
                    if (!res.body || !total){ return await res.arrayBuffer(); }
                    const reader = res.body.getReader();
                    const out = new Uint8Array(total);
                    let got = 0;
                    for (;;){
                        const { done, value } = await reader.read();
                        if (done) break;
                        if (got + value.length > total) throw new Error('dimensione inattesa');
                        out.set(value, got); got += value.length;
                        if (progressFn) progressFn(label, got / total);
                    }
                    if (got !== total) throw new Error('download incompleto');
                    return out.buffer;
                } catch (e){ lastErr = e; }
            }
        }
        throw new Error('Modello non scaricabile (' + (lastErr && lastErr.message || 'errore di rete') + ')');
    }
    async function checkedHash(bytes, sha){
        if (!(window.crypto && crypto.subtle)) return true;
        return hex(await crypto.subtle.digest('SHA-256', bytes)) === sha;
    }
    async function modelBytes([file, sha]){
        const local = new URL('models/' + file, document.baseURI).href;
        const cache = window.caches ? await caches.open('studio-models').catch(() => null) : null;
        if (cache){
            try {
                const hit = await cache.match(local);
                if (hit){
                    const bytes = await hit.arrayBuffer();
                    if (await checkedHash(bytes, sha)) return bytes;
                    await cache.delete(local);      // copia rovinata: si riscarica
                }
            } catch(_){}
        }
        const bytes = await download([local, REPO + file], file);
        if (!(await checkedHash(bytes, sha))) throw new Error('Modello non integro, riprova');
        // il salvataggio in cache è un di più: se il telefono non ha spazio non deve far fallire il ritaglio
        if (cache){ try { await cache.put(local, new Response(bytes.slice(0))); } catch(_){} }
        return bytes;
    }
    // Runtime caricato una volta sola. Il decoder (piccolo) resta in memoria; l'encoder, pesante,
    // viene creato per ogni foto e rilasciato subito: è questo che teneva occupata la RAM del telefono.
    let runtimePromise = null;
    function runtime(){
        if (!runtimePromise){
            runtimePromise = (async () => {
                if (!window.ort) await loadScript(ORT_BASE + (backend === 'webgpu' && level() === 'sam' ? 'ort.webgpu.min.js' : 'ort.wasm.min.js'));
                ort.env.wasm.wasmPaths = ORT_BASE;
                ort.env.wasm.numThreads = 1;
            })();
            runtimePromise.catch(() => { runtimePromise = null; });
        }
        return runtimePromise;
    }
    async function createSession(model, provider){
        await runtime();
        const bytes = await modelBytes(model);
        const opts = { executionProviders:[provider], graphOptimizationLevel:'all' };
        if (provider === 'wasm'){ opts.enableCpuMemArena = false; opts.enableMemPattern = false; }
        return ort.InferenceSession.create(bytes, opts);
    }
    function sessions(){
        if (!sessionsPromise){
            sessionsPromise = createSession(MODELS.decoder, 'wasm').then(decoder => ({ decoder }));
            sessionsPromise.catch(() => { sessionsPromise = null; });
        }
        return sessionsPromise;
    }
    async function encode(input){
        const tensor = () => new ort.Tensor('float32', input, [1,3,SIZE,SIZE]);
        for (const provider of backend === 'webgpu' ? ['webgpu','wasm'] : ['wasm']){
            let encoder = null;
            try {
                encoder = await createSession(MODELS.encoder, provider);
                return await encoder.run({ pixel_values: tensor() });
            } catch (e){
                console.warn('Encoder su ' + provider + ' non riuscito', e);
                if (provider === 'wasm') throw e;
                backend = 'wasm';    // la GPU non ce la fa: da qui in poi solo CPU
            } finally {
                if (encoder) { try { await encoder.release(); } catch(_){} }
            }
        }
    }
    // Libera la memoria dell'ultima foto analizzata.
    function release(){
        if (last){
            try { last.embeddings && last.embeddings.dispose && last.embeddings.dispose(); } catch(_){}
            try { last.positions && last.positions.dispose && last.positions.dispose(); } catch(_){}
        }
        last = null;
    }
    // iOS (Apple Vision) e Android (ML Kit): ritaglio del soggetto gratuito, sul dispositivo, in meno di un secondo.
    let nativeError = '';
    function nativeSubject(){
        return (NATIVE && typeof window.nativePlugin === 'function' && window.nativePlugin('SubjectLift')) || null;
    }
    // iOS (Apple Vision) e Android (ML Kit): ritaglio del soggetto gratuito, sul dispositivo, in meno di un secondo.
    async function nativeCutout(dataUrl, img){
        const plugin = nativeSubject();
        if (!plugin){ nativeError = NATIVE ? 'plugin non collegato' : ''; return null; }
        try {
            if (!(await plugin.isAvailable()).available){ nativeError = 'non disponibile su questo telefono'; return null; }
            // la foto viene ridisegnata e salvata di nuovo: così l'orientamento è quello che vedi (niente dati EXIF)
            const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
            const c = canvas(Math.max(1, Math.round(img.width*scale)), Math.max(1, Math.round(img.height*scale)));
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            const clean = c.toDataURL('image/jpeg', 0.92);
            c.width = c.height = 0;
            const out = await plugin.cutout({ image: clean.split(',')[1] });
            if (!out || !out.image){ nativeError = 'risposta vuota'; return null; }
            const cut = await loadImage('data:image/png;base64,' + out.image);
            const mask = canvas(img.width, img.height);
            mask.getContext('2d').drawImage(cut, 0, 0, img.width, img.height);
            nativeError = '';
            return mask;
        } catch (e){
            nativeError = String((e && (e.message || e.errorMessage)) || e).slice(0, 80);
            console.warn('Ritaglio nativo non riuscito, uso il modello', e);
            return null;
        }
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
    // ---- metodo leggero: U2-Net a 320 px, poche centinaia di MB di memoria ----
    async function lightMask(img, lvl){
        stage('carico-runtime'); await runtime();
        stage('scarico-modello'); const bytes = await modelBytes(LIGHT[lvl]);
        stage('avvio-modello');
        const opts = { executionProviders:['wasm'], graphOptimizationLevel:'all', enableCpuMemArena:false, enableMemPattern:false };
        const session = await ort.InferenceSession.create(bytes, opts);
        try {
            const n = LIGHT_SIZE;
            const c = canvas(n, n);
            const cx = c.getContext('2d', { willReadFrequently:true });
            cx.drawImage(img, 0, 0, n, n);
            const px = cx.getImageData(0, 0, n, n).data;
            let max = 1e-6;
            for (let i=0; i<px.length; i+=4) max = Math.max(max, px[i], px[i+1], px[i+2]);
            const mean = [0.485,0.456,0.406], std = [0.229,0.224,0.225];
            const input = new Float32Array(3*n*n);
            for (let i=0; i<n*n; i++) for (let ch=0; ch<3; ch++) input[ch*n*n+i] = (px[i*4+ch]/max - mean[ch]) / std[ch];
            stage('analisi');
            const out = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', input, [1,3,n,n]) });
            const map = out[session.outputNames[0]].data;
            let lo = Infinity, hi = -Infinity;
            for (let i=0; i<map.length; i++){ if (map[i] < lo) lo = map[i]; if (map[i] > hi) hi = map[i]; }
            const prob = new Float32Array(n*n);
            for (let i=0; i<prob.length; i++) prob[i] = (map[i] - lo) / Math.max(1e-6, hi - lo);
            return buildLightMask(prob, n, img.width, img.height);
        } finally { try { await session.release(); } catch(_){} }
    }
    // tiene la parte principale del soggetto (e i pezzi grandi quasi quanto lei), scarta macchie e ombre isolate
    function buildLightMask(prob, n, w, h){
        const on = new Uint8Array(n*n);
        for (let i=0; i<on.length; i++) on[i] = prob[i] > 0.5 ? 1 : 0;
        const label = new Int32Array(n*n), sizes = [0];
        let id = 0;
        for (let start=0; start<on.length; start++){
            if (!on[start] || label[start]) continue;
            id++; let size = 0;
            const stack = [start]; label[start] = id;
            while (stack.length){
                const p = stack.pop(); size++;
                const x = p % n, y = (p - x) / n;
                if (x > 0 && on[p-1] && !label[p-1]){ label[p-1] = id; stack.push(p-1); }
                if (x < n-1 && on[p+1] && !label[p+1]){ label[p+1] = id; stack.push(p+1); }
                if (y > 0 && on[p-n] && !label[p-n]){ label[p-n] = id; stack.push(p-n); }
                if (y < n-1 && on[p+n] && !label[p+n]){ label[p+n] = id; stack.push(p+n); }
            }
            sizes[id] = size;
        }
        const biggest = Math.max(0, ...sizes);
        const small = canvas(n, n);
        const sctx = small.getContext('2d');
        const data = sctx.createImageData(n, n);
        for (let i=0; i<n*n; i++){
            const keep = label[i] && sizes[label[i]] >= biggest * 0.25;
            data.data[i*4+3] = keep ? Math.round(255 * Math.min(1, prob[i] * 1.15)) : 0;
        }
        sctx.putImageData(data, 0, 0);
        const full = canvas(w, h);
        const fctx = full.getContext('2d', { willReadFrequently:true });
        fctx.imageSmoothingQuality = 'high';
        fctx.drawImage(small, 0, 0, w, h);
        const pixels = fctx.getImageData(0, 0, w, h);
        for (let i=3; i<pixels.data.length; i+=4){
            const t = Math.min(1, Math.max(0, (pixels.data[i]/255 - 0.35) / 0.3));
            pixels.data[i] = Math.round(255 * t*t*(3-2*t));
        }
        fctx.putImageData(pixels, 0, 0);
        return full;
    }
    // Analizza la foto una volta sola (è il passaggio lento); poi ogni tocco è rapido.
    async function prepare(dataUrl){
        if (last && last.dataUrl === dataUrl) return last;
        release();
        const img = await loadImage(dataUrl);
        const nativeMask = await nativeCutout(dataUrl, img);
        if (nativeMask){
            last = { dataUrl, img, native:true, mask:nativeMask };
            return last;
        }
        const lvl = level();
        if (lvl === 'off') throw new Error('Studio automatico disattivato su questo telefono');
        if (lvl !== 'sam'){
            store.set('studioRun', lvl);
            try {
                const mask = await lightMask(img, lvl);
                last = { dataUrl, img, native:true, light:true, mask };
            } finally { store.del('studioRun'); }
            return last;
        }
        store.set('studioRun', 'sam');
        try { return await prepareSam(dataUrl, img); } finally { store.del('studioRun'); }
    }
    async function prepareSam(dataUrl, img){
        await sessions();
        const scale = SIZE / Math.max(img.width, img.height);
        const rw = Math.round(img.width*scale), rh = Math.round(img.height*scale);
        const c = canvas(rw, rh);
        const ctx = c.getContext('2d', { willReadFrequently:true });
        ctx.drawImage(img, 0, 0, rw, rh);
        const px = ctx.getImageData(0, 0, rw, rh).data;
        c.width = c.height = 0;     // libera subito il canvas di appoggio
        const mean = [0.485,0.456,0.406], std = [0.229,0.224,0.225];
        const input = new Float32Array(3*SIZE*SIZE);    // il resto del quadrato resta a zero
        for (let y=0; y<rh; y++){
            for (let x=0; x<rw; x++){
                for (let ch=0; ch<3; ch++) input[ch*SIZE*SIZE + y*SIZE + x] = (px[(y*rw+x)*4+ch]/255 - mean[ch]) / std[ch];
            }
        }
        const out = await encode(input);
        last = { dataUrl, img, rw, rh, embeddings: out.image_embeddings, positions: out.image_positional_embeddings };
        return last;
    }
    // points: [{x, y, keep}] con x/y in frazioni della foto. Ritorna un canvas-maschera o null.
    async function select(prep, points){
        if (!points.some(p => p.keep)) return null;
        if (prep.native) return prep.mask;
        const { decoder } = await sessions();
        const coords = Float32Array.from(points.flatMap(p => [p.x*prep.rw, p.y*prep.rh]));
        const labels = BigInt64Array.from(points.map(p => BigInt(p.keep ? 1 : 0)));
        const out = await decoder.run({
            input_points: new ort.Tensor('float32', coords, [1,1,points.length,2]),
            input_labels: new ort.Tensor('int64', labels, [1,1,points.length]),
            image_embeddings: prep.embeddings,
            image_positional_embeddings: prep.positions
        });
        const scores = out.iou_scores.data, logits = out.pred_masks.data;
        const areas = [0,1,2].map(m => {
            let n = 0;
            for (let i=0; i<LOW*LOW; i++) if (logits[m*LOW*LOW+i] > 0) n++;
            return n;
        });
        // tra le proposte affidabili tiene la più ampia: il capo intero, non un dettaglio
        const top = Math.max(scores[0], scores[1], scores[2]);
        const best = [0,1,2].filter(m => scores[m] >= top-0.08).sort((a,b) => areas[b]-areas[a])[0];
        const mask = logits.subarray(best*LOW*LOW, (best+1)*LOW*LOW);

        // restano solo le zone collegate a un tocco "tieni": niente frammenti sparsi
        const lowW = Math.round(prep.rw/4), lowH = Math.round(prep.rh/4);
        const keep = new Uint8Array(LOW*LOW);
        const stack = points.filter(p => p.keep).map(p => [Math.min(lowW-1, Math.floor(p.x*lowW)), Math.min(lowH-1, Math.floor(p.y*lowH))]);
        while (stack.length){
            const [x, y] = stack.pop();
            if (x<0 || y<0 || x>=lowW || y>=lowH || keep[y*LOW+x] || mask[y*LOW+x] <= 0) continue;
            keep[y*LOW+x] = 1;
            stack.push([x+1,y], [x-1,y], [x,y+1], [x,y-1]);
        }
        if (!keep.some(v => v)) return null;
        const near = (x, y) => [[0,0],[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy]) => keep[(y+dy)*LOW+x+dx]);

        const small = canvas(lowW, lowH);
        const data = small.getContext('2d').createImageData(lowW, lowH);
        for (let y=0; y<lowH; y++){
            for (let x=0; x<lowW; x++){
                const v = near(x, y) ? 1/(1+Math.exp(-mask[y*LOW+x])) : 0;
                data.data[(y*lowW+x)*4+3] = Math.round(v*255);
            }
        }
        small.getContext('2d').putImageData(data, 0, 0);

        const full = canvas(prep.img.width, prep.img.height);
        const fctx = full.getContext('2d', { willReadFrequently:true });
        fctx.imageSmoothingQuality = 'high';
        fctx.drawImage(small, 0, 0, full.width, full.height);
        const pixels = fctx.getImageData(0, 0, full.width, full.height);
        for (let i=3; i<pixels.data.length; i+=4){
            const t = Math.min(1, Math.max(0, (pixels.data[i]/255 - 0.35) / 0.3));
            pixels.data[i] = Math.round(255 * t*t*(3-2*t));
        }
        fctx.putImageData(pixels, 0, 0);
        return full;
    }
    // Ritaglio automatico: prova qualche punto al centro della foto e tiene il primo risultato plausibile
    // (né un francobollo né tutta la foto). Ogni prova costa una frazione di secondo.
    async function autoSelect(prep){
        if (prep.native) return { points:[], mask: prep.mask };
        const tries = [[.5,.5],[.5,.42],[.5,.6],[.42,.5],[.58,.5],[.5,.33],[.5,.7]];
        let best = null;
        for (const [x, y] of tries){
            const points = [{ x, y, keep:true }];
            const mask = await select(prep, points);
            if (!mask) continue;
            const c = canvas(48, 48);
            const cx = c.getContext('2d', { willReadFrequently:true });
            cx.drawImage(mask, 0, 0, 48, 48);
            const d = cx.getImageData(0, 0, 48, 48).data;
            let on = 0;
            for (let i=3; i<d.length; i+=4) if (d[i] > 128) on++;
            const cover = on / (48*48);
            if (cover >= 0.06 && cover <= 0.88) return { points, mask };
            if (!best) best = { points, mask };
        }
        return best;
    }
    // Applica la maschera e restituisce un PNG trasparente, ritagliato e centrato.
    function render(prep, mask){
        const { img } = prep;
        const full = canvas(img.width, img.height);
        const fctx = full.getContext('2d', { willReadFrequently:true });
        fctx.drawImage(img, 0, 0);
        fctx.globalCompositeOperation = 'destination-in';
        fctx.drawImage(mask, 0, 0);
        const data = fctx.getImageData(0, 0, img.width, img.height).data;
        let x0 = img.width, y0 = img.height, x1 = -1, y1 = -1;
        for (let y=0; y<img.height; y++){
            for (let x=0; x<img.width; x++){
                if (data[(y*img.width+x)*4+3] > 40){
                    if (x<x0) x0=x; if (x>x1) x1=x; if (y<y0) y0=y; if (y>y1) y1=y;
                }
            }
        }
        if (x1 < 0) return null;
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
    // Ritaglio già pronto (es. «Copia soggetto» di iPhone): lo centra e lo ritaglia.
    // Ritorna null se l'immagine non ha trasparenza, cioè se non è un ritaglio.
    async function normalizeCutout(dataUrl){
        const img = await loadImage(dataUrl);
        const probe = Math.min(1, 300 / Math.max(img.width, img.height));
        const c = canvas(Math.max(1, Math.round(img.width*probe)), Math.max(1, Math.round(img.height*probe)));
        const ctx = c.getContext('2d', { willReadFrequently:true });
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const px = ctx.getImageData(0, 0, c.width, c.height).data;
        let clear = 0;
        for (let i=3; i<px.length; i+=4) if (px[i] < 250) clear++;
        if (clear / (px.length/4) < 0.02) return null;
        const full = canvas(img.width, img.height);
        full.getContext('2d').drawImage(img, 0, 0);
        return render({ img }, full);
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
        // un capo scuro ma colorato (verde oliva, blu notte) non è nero
        if (v < 0.13 || (v < 0.24 && s < 0.12)) return 'nero';
        if (s < 0.12) return v > 0.78 ? 'bianco' : (v < 0.3 ? 'nero' : 'grigio');
        const d = max-min;
        let h = max===r ? ((g-b)/d)%6 : max===g ? (b-r)/d+2 : (r-g)/d+4;
        h = (h*60+360)%360;
        if (h >= 55 && h < 170 && v < 0.6) return 'verde';    // verde oliva e militare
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
    return { prepare: oneAtATime(prepare), select: oneAtATime(select), render, dominantColor, release, normalizeCutout, autoSelect: oneAtATime(autoSelect), hasNative: () => !!nativeSubject(), nativeError: () => nativeError, notice: () => { const n = downgradeNotice; downgradeNotice = ''; return n; }, level, onProgress: fn => { progressFn = fn; } };
})();
