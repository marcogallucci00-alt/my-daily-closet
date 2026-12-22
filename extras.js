// ==================== FUNZIONI EXTRA ====================
// Vibrazioni, promemoria giornaliero, backup cifrato e statistiche di valore.
// Caricato prima di app.js: usa gli oggetti globali di app.js solo quando vengono chiamate le funzioni.

// Nell'app i plugin nativi vanno collegati con registerPlugin: senza, Capacitor.Plugins resta vuoto.
const __plugins = {};
function nativePlugin(name){
    const cap = window.Capacitor;
    if (!cap || !(cap.isNativePlatform && cap.isNativePlatform())) return null;
    if (__plugins[name]) return __plugins[name];
    try {
        if (cap.isPluginAvailable && cap.isPluginAvailable(name)){
            __plugins[name] = (cap.Plugins && cap.Plugins[name]) || cap.registerPlugin(name);
            return __plugins[name];
        }
    } catch(err){ console.warn('Plugin non collegato', name, err); }
    return null;
}
function isNativeApp(){
    return location.protocol === 'capacitor:' || !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
}

// ---------- vibrazioni leggere (solo app nativa) ----------
function haptic(kind){
    const h = nativePlugin('Haptics');
    if (!h) return;
    try {
        if (kind === 'success') h.notification({ type:'SUCCESS' });
        else h.impact({ style: kind === 'medium' ? 'MEDIUM' : 'LIGHT' });
    } catch(_){}
}

// ---------- promemoria giornaliero "cosa indossi oggi?" ----------
async function applyReminder(cfg){
    const ln = nativePlugin('LocalNotifications');
    if (!ln) return;
    try { await ln.cancel({ notifications:[{ id:1 }] }); } catch(_){}
    if (!cfg.on) return;
    const [hour, minute] = String(cfg.time || '08:00').split(':').map(Number);
    await ln.schedule({ notifications:[{
        id: 1,
        title: 'Cosa indossi oggi?',
        body: 'Apri My Daily Closet e crea il look di oggi ✨',
        schedule: { on:{ hour, minute }, allowWhileIdle:true }
    }] });
}
function renderReminderRow(cfg){
    document.getElementById('reminderToggle').classList.toggle('on', !!cfg.on);
    document.getElementById('reminderTime').value = cfg.time || '08:00';
}
async function toggleReminder(){
    const ln = nativePlugin('LocalNotifications');
    if (!ln){ showToast('Disponibile nell\'app per iPhone e Android'); return; }
    const cfg = await dbGetMeta('reminder', { on:false, time:'08:00' });
    if (!cfg.on){
        const perm = await ln.requestPermissions();
        if (perm.display !== 'granted'){ showToast('Consenti le notifiche dalle impostazioni del telefono'); return; }
        cfg.on = true;
    } else cfg.on = false;
    await dbSetMeta('reminder', cfg);
    await applyReminder(cfg).catch(err => console.error('Promemoria non programmato', err));
    renderReminderRow(cfg);
    haptic('light');
}
async function setReminderTime(value){
    const cfg = await dbGetMeta('reminder', { on:false, time:'08:00' });
    cfg.time = value || '08:00';
    await dbSetMeta('reminder', cfg);
    if (cfg.on) await applyReminder(cfg).catch(()=>{});
}

// ---------- condivisione di file nell'app (foglio di condivisione di Android / iOS) ----------
// Nel WebView dell'app il "scarica file" del browser non funziona: si scrive il file in cache e si apre la condivisione.
// Ritorna 'done' (condiviso), 'cancel' (annullato dall'utente) oppure null (non disponibile: si usa il metodo del browser).
async function nativeShare(file, title, text){
    const fs = nativePlugin('Filesystem'), share = nativePlugin('Share');
    if (!fs || !share) return null;
    try {
        const data = await new Promise((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(String(r.result).split(',')[1] || '');
            r.onerror = () => reject(r.error);
            r.readAsDataURL(file);
        });
        const written = await fs.writeFile({ path: file.name, data, directory: 'CACHE' });
        await share.share({ title: title || 'My Daily Closet', text: text || undefined, url: written.uri, dialogTitle: title || 'Condividi' });
        return 'done';
    } catch(err){
        if (/cancel/i.test(String(err && (err.message || err)))) return 'cancel';
        console.warn('Condivisione nativa non riuscita', err);
        return null;
    }
}

// ---------- tasto indietro di Android ----------
function setupBackButton(){
    const app = nativePlugin('App');
    if (!app) return;
    // dal livello più alto al più basso
    const layers = [
        ['cameraModal', () => closeCameraModal()],
        ['selectScreen', () => closeSelector(null)],
        ['convertWishlistModal', () => closeConvertWishlistModal()],
        ['newWishlistModal', () => closeNewWishlistForm()],
        ['newTripModal', () => closeNewTripForm()],
        ['pickerSheet', () => closePicker()],
        ['filterSheet', () => closeFilters()],
        ['itemDetailModal', () => closeItemDetail()],
        ['statsModal', () => closeStats()],
        ['monthModal', () => closeMonthView()],
        ['quickSheet', () => closeQuick()],
        ['importScreen', () => closeImport()],
        ['wishlistScreen', () => closeWishlist()]
    ];
    app.addListener('backButton', () => {
        for (const [id, close] of layers){
            const el = document.getElementById(id);
            if (el && el.classList.contains('active')){ close(); return; }
        }
        const today = document.getElementById('tabBtnToday');
        if (today && !today.classList.contains('active')){ switchTab('today'); return; }
        app.exitApp();
    });
}

// ---------- backup: consegna del file e cifratura ----------
async function deliverBackup(text, filename){
    const file = new File([text], filename, { type:'application/json' });
    const viaApp = await nativeShare(file, 'Backup My Daily Closet');
    if (viaApp === 'done') return true;
    if (viaApp === 'cancel') return false;
    // sul telefono il foglio di condivisione permette "Salva su File" (iCloud Drive, Google Drive…)
    if (navigator.canShare && navigator.canShare({ files:[file] })){
        try {
            await navigator.share({ files:[file], title:'Backup My Daily Closet' });
            return true;
        } catch(err){
            if (err && err.name === 'AbortError') return false;
        }
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return true;
}
function bytesToB64(bytes){
    return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result).split(',')[1] || '');
        r.onerror = () => reject(r.error);
        r.readAsDataURL(new Blob([bytes]));
    });
}
async function b64ToBytes(b64){
    return new Uint8Array(await (await fetch('data:application/octet-stream;base64,' + b64)).arrayBuffer());
}
async function backupKey(password, salt){
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name:'PBKDF2', salt, iterations:250000, hash:'SHA-256' }, base, { name:'AES-GCM', length:256 }, false, ['encrypt','decrypt']);
}
async function encryptBackup(text, password){
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await backupKey(password, salt);
    const data = new Uint8Array(await crypto.subtle.encrypt({ name:'AES-GCM', iv }, key, new TextEncoder().encode(text)));
    return JSON.stringify({ mdcEnc:1, salt: await bytesToB64(salt), iv: await bytesToB64(iv), data: await bytesToB64(data) });
}
async function decryptBackup(obj, password){
    const key = await backupKey(password, await b64ToBytes(obj.salt));
    const plain = await crypto.subtle.decrypt({ name:'AES-GCM', iv: await b64ToBytes(obj.iv) }, key, await b64ToBytes(obj.data));
    return JSON.parse(new TextDecoder().decode(plain));
}
async function markBackupDone(){
    await dbSetMeta('lastBackupAt', Date.now());
    renderBackupInfo();
}
async function exportEncryptedBackup(){
    const pass = prompt('Scegli una password per il backup (serve per riaprirlo, non si può recuperare):');
    if (pass === null) return;
    if (pass.length < 6){ showToast('Usa almeno 6 caratteri'); return; }
    if (prompt('Ripeti la password:') !== pass){ showToast('Le password non coincidono'); return; }
    try {
        const text = await encryptBackup(JSON.stringify(backupPayload()), pass);
        if (await deliverBackup(text, `my-daily-closet-backup-${formatDateKey(new Date())}.mdc`)){
            await markBackupDone();
            showToast('Backup cifrato salvato');
        }
    } catch(err){
        console.error(err);
        showToast('Backup non riuscito');
    }
}
async function renderBackupInfo(){
    const el = document.getElementById('backupInfo');
    if (!el) return;
    const last = await dbGetMeta('lastBackupAt', 0);
    if (!last){ el.textContent = 'Mai fatto: i dati sono solo su questo telefono'; return; }
    const days = Math.floor((Date.now() - last) / 86400000);
    el.textContent = days === 0 ? 'Ultimo backup: oggi' : `Ultimo backup: ${days} ${days === 1 ? 'giorno' : 'giorni'} fa`;
}
async function remindBackupIfNeeded(){
    if (state.wardrobe.length < 3) return;
    const last = await dbGetMeta('lastBackupAt', 0);
    if (!last || Date.now() - last > 14*86400000){
        setTimeout(() => showToast('Fai un backup: i dati sono solo su questo telefono. Vai in Tu → Backup'), 2500);
    }
}

// ---------- statistiche di valore ----------
function wearStreak(){
    // giorni consecutivi con un look salvato, contando da oggi (o da ieri se oggi è ancora vuoto)
    const days = new Set(Object.keys(state.outfits).filter(d => Object.keys(state.outfits[d]||{}).length));
    const d = new Date();
    if (!days.has(formatDateKey(d))) d.setDate(d.getDate()-1);
    let n = 0;
    while (days.has(formatDateKey(d))){ n++; d.setDate(d.getDate()-1); }
    return n;
}
function extraStatsHTML(){
    const counts = computeWearCounts();
    const priced = state.wardrobe.filter(i => i.price > 0);
    const total = priced.reduce((s,i) => s + i.price, 0);
    const money = n => n.toLocaleString('it-IT', { style:'currency', currency:'EUR', maximumFractionDigits: n < 100 ? 2 : 0 });
    const streak = wearStreak();
    let html = `<div class="stat-chips">
        <div class="stat-chip"><strong>${streak}</strong><span>${streak === 1 ? 'giorno' : 'giorni'} di fila con un look</span></div>
        <div class="stat-chip"><strong>${priced.length ? money(total) : '–'}</strong><span>valore dell'armadio${priced.length ? '' : ' (aggiungi i prezzi)'}</span></div>
    </div>`;
    const worth = priced.filter(i => counts[i.id] > 0)
        .map(i => ({ item:i, cpw: i.price / counts[i.id], n: counts[i.id] }))
        .sort((a,b) => a.cpw - b.cpw);
    if (worth.length){
        html += `<p class="field-label" style="margin-top:6px;">Costo per utilizzo</p>` + worth.slice(0,5).map(({item,cpw,n}) => `
            <div class="stats-item-row">
                <img src="${item.segmentedImage||item.image}" alt="${esc(item.name)}">
                <span class="name">${esc(item.name)}</span>
                <span class="count">${money(cpw)} · ${n}×</span>
            </div>`).join('');
    }
    return html;
}

// ---------- crediti e licenze ----------
function openCredits(){
    document.getElementById('statsTitle').textContent = 'Crediti e licenze';
    document.getElementById('statsContent').innerHTML = `
        <p style="font-size:13.5px;line-height:1.6;color:var(--text-2);">
        Dati meteo: <strong>Open-Meteo.com</strong> (licenza CC BY 4.0).<br>
        Ritaglio foto: <strong>SlimSAM</strong> (Apache 2.0) con <strong>ONNX Runtime Web</strong> (MIT); su iPhone Apple Vision, su Android Google ML Kit.<br>
        Font: <strong>Inter</strong> e <strong>Instrument Serif</strong> (SIL Open Font License).<br>
        App nativa: <strong>Capacitor</strong> (MIT).<br><br>
        Foto e dati restano sul tuo dispositivo. <a href="privacy.html">Informativa sulla privacy</a>.</p>`;
    document.getElementById('statsModal').classList.add('active');
}

async function initExtras(){
    setupBackButton();
    renderBackupInfo();
    remindBackupIfNeeded();
    if (nativePlugin('LocalNotifications')){
        document.getElementById('reminderRow').style.display = '';
        const cfg = await dbGetMeta('reminder', { on:false, time:'08:00' });
        renderReminderRow(cfg);
    }
}
