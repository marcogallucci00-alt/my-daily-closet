// ==================== SINCRONIZZAZIONE TRA DISPOSITIVI ====================
// Nessun account: ogni utente ha un codice casuale (128 bit) che resta sui suoi dispositivi.
// Dal codice si ricavano, solo sul dispositivo, tre cose: l'identificativo anonimo, il token di accesso
// e la chiave di cifratura. Al server arrivano solo dati già cifrati (AES-256-GCM).
// Caricato dopo app.js: avvolge dbPut/dbDelete/dbClear per accorgersi di cosa cambia.
const Sync = (() => {
    const URL_BASE = 'https://mydailycloset-sync.decima-demo.workers.dev';
    const STORES = { wardrobe:'id', outfits:'date', trips:'id', wishlist:'id' };
    const CHUNK = 900000;                  // caratteri base64 per riga (il server accetta 1.000.000)
    const PUSH_BYTES = 3 * 1024 * 1024;
    const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';   // Crockford: niente I, L, O, U

    const raw = { put: dbPut, del: dbDelete, clear: dbClear };
    let cfg = null;            // { code, since, last }
    let dirty = {};            // 'store/rid' -> { u, d }
    let ver = {};              // 'store/rid' -> versione (u) che questo dispositivo conosce
    let creds = null;
    let running = false, again = false, timer = null, lastU = 0, status = { text:'', error:false };

    // ---------- codice e chiavi ----------
    function newCode(){
        const bytes = crypto.getRandomValues(new Uint8Array(16));
        let bits = 0, acc = 0, out = '';
        for (const b of bytes){ acc = (acc << 8) | b; bits += 8; while (bits >= 5){ out += ALPHABET[(acc >> (bits-5)) & 31]; bits -= 5; } }
        if (bits) out += ALPHABET[(acc << (5-bits)) & 31];
        return out;     // 26 caratteri
    }
    function parseCode(text){
        const clean = String(text||'').toUpperCase().replace(/O/g,'0').replace(/[IL]/g,'1').replace(/[^0-9A-Z]/g,'');
        if (clean.length !== 26 || [...clean].some(ch => !ALPHABET.includes(ch))) return null;
        return clean;
    }
    function pretty(code){ return code.match(/.{1,5}/g).join('-'); }
    async function deriveCreds(code){
        const bytes = new Uint8Array(16);
        let acc = 0, bits = 0, i = 0;
        for (const ch of code){ acc = (acc << 5) | ALPHABET.indexOf(ch); bits += 5; if (bits >= 8 && i < 16){ bytes[i++] = (acc >> (bits-8)) & 255; bits -= 8; acc &= (1 << bits) - 1; } }
        const base = await crypto.subtle.importKey('raw', bytes, 'HKDF', false, ['deriveBits','deriveKey']);
        const salt = new TextEncoder().encode('my-daily-closet-v1');
        const hex = async info => [...new Uint8Array(await crypto.subtle.deriveBits({ name:'HKDF', hash:'SHA-256', salt, info:new TextEncoder().encode(info) }, base, 256))].map(b => b.toString(16).padStart(2,'0')).join('');
        const key = await crypto.subtle.deriveKey({ name:'HKDF', hash:'SHA-256', salt, info:new TextEncoder().encode('enc') }, base, { name:'AES-GCM', length:256 }, false, ['encrypt','decrypt']);
        return { id: await hex('id'), token: await hex('auth'), key };
    }
    async function seal(text){
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const ct = new Uint8Array(await crypto.subtle.encrypt({ name:'AES-GCM', iv }, creds.key, new TextEncoder().encode(text)));
        const all = new Uint8Array(12 + ct.length); all.set(iv); all.set(ct, 12);
        return bytesToB64(all);
    }
    async function open(b64){
        const all = await b64ToBytes(b64);
        const plain = await crypto.subtle.decrypt({ name:'AES-GCM', iv: all.slice(0,12) }, creds.key, all.slice(12));
        return JSON.parse(new TextDecoder().decode(plain));
    }

    // ---------- stato salvato ----------
    async function loadState(){
        cfg = await dbGetMeta('syncCfg', null);
        dirty = await dbGetMeta('syncDirty', {});
        ver = await dbGetMeta('syncVer', {});
        creds = cfg ? await deriveCreds(cfg.code) : null;
    }
    let saveTimer = null;
    function persist(now){
        clearTimeout(saveTimer);
        const go = async () => {
            await raw.put('meta', { key:'syncCfg', value: cfg });
            await raw.put('meta', { key:'syncDirty', value: dirty });
            await raw.put('meta', { key:'syncVer', value: ver });
        };
        if (now) return go();
        saveTimer = setTimeout(() => go().catch(()=>{}), 400);
    }
    function nextU(){ lastU = Math.max(Date.now(), lastU + 1); return lastU; }
    function mark(store, rid, deleted){
        if (!cfg || !STORES[store] || rid == null) return;
        const u = nextU();
        dirty[store + '/' + rid] = { u, d: deleted ? 1 : 0 };
        ver[store + '/' + rid] = u;
        persist();
        schedule(4000);
    }
    dbPut = async function(store, value){
        await raw.put(store, value);
        if (cfg && STORES[store]) mark(store, value[STORES[store]], false);
    };
    dbDelete = async function(store, key){
        await raw.del(store, key);
        if (cfg && STORES[store]) mark(store, key, true);
    };
    dbClear = async function(store){
        const old = cfg && STORES[store] ? (await dbGetAll(store)).map(r => r[STORES[store]]) : [];
        await raw.clear(store);
        old.forEach(rid => mark(store, rid, true));
    };

    // ---------- rete ----------
    async function call(body){
        const res = await fetch(URL_BASE + '/v1/sync', {
            method:'POST',
            headers:{ 'Content-Type':'application/json', 'X-Sync-Id': creds.id, 'Authorization': 'Bearer ' + creds.token },
            body: JSON.stringify(body)
        });
        if (!res.ok){
            const err = new Error(res.status === 507 ? 'Spazio online esaurito' : res.status === 403 ? 'Codice non valido' : 'Server non raggiungibile (' + res.status + ')');
            err.status = res.status;
            throw err;
        }
        return res.json();
    }
    function setStatus(text, error){ status = { text, error:!!error }; renderInfo(); }

    // ---------- invio ----------
    async function buildChanges(){
        const cache = {};
        const changes = [];
        for (const [key, entry] of Object.entries(dirty)){
            const [store, ...rest] = key.split('/'); const rid = rest.join('/');
            if (entry.d){ changes.push({ store, rid, part:0, n:1, u:entry.u, d:1, blob:'', _key:key }); continue; }
            cache[store] = cache[store] || await dbGetAll(store);
            const rec = cache[store].find(r => String(r[STORES[store]]) === rid);
            if (!rec){ changes.push({ store, rid, part:0, n:1, u:entry.u, d:1, blob:'', _key:key }); continue; }
            const blob = await seal(JSON.stringify(rec));
            const n = Math.max(1, Math.ceil(blob.length / CHUNK));
            if (n > 60){ console.warn('Record troppo grande, non sincronizzato', key); continue; }
            for (let p = 0; p < n; p++) changes.push({ store, rid, part:p, n, u:entry.u, d:0, blob: blob.slice(p*CHUNK, (p+1)*CHUNK), _key:key });
        }
        return changes;
    }
    async function push(){
        const changes = await buildChanges();
        const sent = {};
        for (let i = 0; i < changes.length;){
            let size = 0; const batch = [];
            while (i < changes.length && (!batch.length || size + changes[i].blob.length < PUSH_BYTES)){ size += changes[i].blob.length; batch.push(changes[i++]); }
            await call({ since: Number.MAX_SAFE_INTEGER, changes: batch.map(({ _key, ...c }) => c) });
            batch.forEach(c => { sent[c._key] = c.u; });
        }
        // le voci modificate nel frattempo restano da inviare
        Object.entries(sent).forEach(([key, u]) => { if (dirty[key] && dirty[key].u === u) delete dirty[key]; });
        persist(true);
        return changes.length > 0;
    }

    // ---------- ricezione ----------
    async function applyRemote(store, rid, v, deleted, payload){
        const key = store + '/' + rid;
        const mine = dirty[key];
        if (mine && mine.u >= v) return false;            // la mia modifica è più recente: vince
        if ((ver[key] || 0) >= v) return false;           // già aggiornato
        if (deleted){
            await raw.del(store, rid);
        } else {
            let rec = payload;
            if (store === 'wardrobe') rec = applyItemDefaults(rec);
            else if (store === 'trips') rec = applyTripDefaults(rec);
            else if (store === 'wishlist') rec = applyWishlistDefaults(rec);
            else if (store === 'outfits') rec = { date: rec.date, items: cleanOutfit(rec.items), layout: rec.layout };
            await raw.put(store, rec);
        }
        ver[key] = v;
        if (mine) delete dirty[key];
        return true;
    }
    async function pull(startSince, probe){
        let since = startSince, changed = false, rows = 0, failures = 0;
        const partial = {};
        for (;;){
            const out = await call({ since, probe: !!probe });
            for (const r of out.changes){
                rows++;
                const key = r.store + '/' + r.rid;
                const entry = partial[key] = partial[key] && partial[key].u >= r.u ? partial[key] : { store:r.store, rid:r.rid, u:r.u, n:r.n, d:r.d, parts:{} };
                if (r.u === entry.u) entry.parts[r.part] = r.blob;
                if (r.part === 0){ entry.n = r.n; entry.d = r.d; }
            }
            since = out.next;
            for (const [key, e] of Object.entries(partial)){
                const complete = e.d || Array.from({ length:e.n }, (_, i) => e.parts[i]).every(x => typeof x === 'string');
                if (!complete) continue;
                delete partial[key];
                if (!STORES[e.store]) continue;
                try {
                    const payload = e.d ? null : await open(Array.from({ length:e.n }, (_, i) => e.parts[i]).join(''));
                    if (await applyRemote(e.store, e.rid, e.u, !!e.d, payload)) changed = true;
                } catch(err){ failures++; console.warn('Record non leggibile', key, err); }
            }
            if (!out.more) break;
        }
        return { since, changed, rows, failures };
    }

    function refreshUI(){
        if (typeof loadData !== 'function') return;
        loadData().then(() => {
            renderCategories(); initCalendar(); loadOutfitForDate(state.selectedDate); refreshDepartureBanner(); renderMe();
            if (typeof refreshWardrobeView === 'function') refreshWardrobeView();
        }).catch(()=>{});
    }

    async function syncNow(){
        if (!cfg) return;
        if (running){ again = true; return; }
        if (!navigator.onLine){ setStatus('Offline: riprovo appena torna la rete'); return; }
        running = true; clearTimeout(timer);
        setStatus('Sincronizzo…');
        try {
            await push();
            const res = await pull(cfg.since || 0, false);
            cfg.since = res.since; cfg.last = Date.now();
            persist(true);
            if (res.changed) refreshUI();
            setStatus('Sincronizzato', false);
        } catch(err){
            console.warn('Sincronizzazione non riuscita', err);
            setStatus(err.message || 'Sincronizzazione non riuscita', true);
        } finally {
            running = false;
            if (again){ again = false; schedule(1500); }
        }
    }
    function schedule(ms){
        if (!cfg) return;
        clearTimeout(timer);
        timer = setTimeout(syncNow, ms);
    }

    // ---------- attivazione ----------
    async function markEverything(){
        for (const store of Object.keys(STORES)){
            (await dbGetAll(store)).forEach(r => { const rid = r[STORES[store]]; const u = nextU(); dirty[store + '/' + rid] = { u, d:0 }; ver[store + '/' + rid] = u; });
        }
    }
    async function enable(code, joining){
        const clean = code ? parseCode(code) : newCode();
        if (!clean) throw new Error('Codice non valido: controlla le 26 lettere e cifre');
        const prev = { cfg, creds };
        cfg = { code: clean, since: 0, last: 0 };
        creds = await deriveCreds(clean);
        if (joining){
            try { await call({ since: 0, probe: true }); }
            catch(err){ cfg = prev.cfg; creds = prev.creds; throw new Error(err.status === 404 ? 'Nessun dato online con questo codice' : err.message); }
        }
        dirty = {}; ver = {};
        await markEverything();
        persist(true);
        await syncNow();
        return clean;
    }
    async function disable(){
        cfg = null; creds = null; dirty = {}; ver = {};
        await raw.put('meta', { key:'syncCfg', value:null });
        await raw.put('meta', { key:'syncDirty', value:{} });
        await raw.put('meta', { key:'syncVer', value:{} });
        renderInfo();
    }
    async function wipeOnline(){
        const res = await fetch(URL_BASE + '/v1/account', { method:'DELETE', headers:{ 'X-Sync-Id': creds.id, 'Authorization': 'Bearer ' + creds.token } });
        if (!res.ok && res.status !== 404) throw new Error('Cancellazione non riuscita');
        await disable();
    }

    // ---------- interfaccia ----------
    function renderInfo(){
        const el = document.getElementById('syncInfo');
        if (!el) return;
        if (!cfg){ el.textContent = 'Spenta: i dati sono solo su questo dispositivo'; el.style.color = ''; return; }
        el.style.color = status.error ? 'var(--danger)' : '';
        if (status.text && (status.error || status.text.startsWith('Sincronizzo') || status.text.startsWith('Offline'))){ el.textContent = status.text; return; }
        if (!cfg.last){ el.textContent = 'Attiva'; return; }
        const min = Math.floor((Date.now() - cfg.last) / 60000);
        el.textContent = 'Attiva · ' + (min < 1 ? 'aggiornata ora' : min < 60 ? `aggiornata ${min} min fa` : `aggiornata ${Math.floor(min/60)} h fa`);
    }
    function openSheet(){
        document.getElementById('statsTitle').textContent = 'Sincronizzazione';
        const box = document.getElementById('statsContent');
        const btn = (cls, label, fn) => `<button class="${cls}" style="margin-top:10px;" onclick="${fn}">${label}</button>`;
        if (!cfg){
            box.innerHTML = `<p style="font-size:13.5px;line-height:1.6;color:var(--text-2);">Tieni armadio, look e viaggi uguali su tutti i tuoi dispositivi, anche tra iPhone e Android. Senza account né password: ti basta un <strong>codice</strong>.<br><br>I dati sono cifrati sul dispositivo prima di partire: nemmeno il server può leggerli.</p>
                ${btn('btn-primary-full','Attiva su questo dispositivo','Sync.start()')}
                ${btn('btn-outline','Ho già un codice (collega questo dispositivo)','Sync.join()')}`;
        } else {
            box.innerHTML = `<p class="field-label">Il tuo codice</p>
                <div style="font-family:ui-monospace,Menlo,monospace;font-size:19px;letter-spacing:.04em;background:var(--surface-2);border-radius:14px;padding:14px;word-break:break-all;user-select:all;">${pretty(cfg.code)}</div>
                <p style="font-size:12.5px;line-height:1.55;color:var(--text-3);margin-top:10px;">Per collegare un altro dispositivo: Tu → Sincronizzazione → «Ho già un codice». Non condividerlo: chi lo ha può leggere i tuoi dati. Se lo perdi e perdi anche il telefono, i dati online non si recuperano. Conservalo (o fai uno screenshot).</p>
                ${btn('btn-outline','Copia il codice','Sync.copy()')}
                ${btn('btn-outline','Sincronizza ora','Sync.now()')}
                ${btn('btn-ghost-outline','Disattiva su questo dispositivo','Sync.off()')}
                ${btn('btn-link-danger','Elimina i dati online','Sync.wipe()')}`;
        }
        document.getElementById('statsModal').classList.add('active');
    }
    async function start(){
        try { await enable(null, false); showToast('Sincronizzazione attiva'); openSheet(); }
        catch(err){ showToast(err.message); }
    }
    async function join(){
        const code = prompt('Inserisci il codice di sincronizzazione (26 lettere e cifre):');
        if (code === null) return;
        try {
            await enable(code, true);
            showToast('Dispositivo collegato');
            openSheet();
        } catch(err){ showToast(err.message); }
    }
    async function copy(){
        try { await navigator.clipboard.writeText(pretty(cfg.code)); showToast('Codice copiato'); }
        catch(_){ showToast('Copia non riuscita: selezionalo a mano'); }
    }
    async function off(){
        if (!confirm('Disattivare la sincronizzazione su questo dispositivo? I dati restano qui e online.')) return;
        await disable(); closeStats(); showToast('Sincronizzazione disattivata');
    }
    async function wipe(){
        if (!confirm('Eliminare tutti i dati online? Resteranno solo le copie sui dispositivi.')) return;
        try { await wipeOnline(); closeStats(); showToast('Dati online eliminati'); }
        catch(err){ showToast(err.message); }
    }

    async function init(){
        await loadState();
        renderInfo();
        if (cfg){
            schedule(1500);
            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'visible' && cfg && (!cfg.last || Date.now() - cfg.last > 60000)) schedule(500);
                else if (document.visibilityState === 'hidden') persist(true);
            });
            window.addEventListener('online', () => schedule(1000));
        }
    }
    return { init, start, join, copy, off, wipe, now: syncNow, openSheet, enabled: () => !!cfg };
})();
