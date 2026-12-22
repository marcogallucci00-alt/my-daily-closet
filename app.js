// ==================== DATA ====================
const CATEGORIES = [
    { id: 'tops', name: 'Top', icon: '👚' },
    { id: 'tshirts', name: 'T-Shirt', icon: '👕' },
    { id: 'skirts', name: 'Gonne', icon: '👗' },
    { id: 'pants', name: 'Pantaloni', icon: '👖' },
    { id: 'jeans', name: 'Jeans', icon: '👖' },
    { id: 'dresses', name: 'Vestiti', icon: '👗' },
    { id: 'jackets', name: 'Giacche', icon: '🧥' },
    { id: 'sweaters', name: 'Maglioni', icon: '🧶' },
    { id: 'shoes', name: 'Scarpe', icon: '👠' },
    { id: 'sneakers', name: 'Sneakers', icon: '👟' },
    { id: 'boots', name: 'Stivali', icon: '🥾' },
    { id: 'swimwear', name: 'Costumi', icon: '👙' },
    { id: 'underwear', name: 'Intimo', icon: '🩲' },
    { id: 'leggings', name: 'Leggings', icon: '🩳' },
    { id: 'shorts', name: 'Shorts', icon: '🩳' },
    { id: 'accessories', name: 'Accessori', icon: '👛' },
    { id: 'bags', name: 'Borse', icon: '👜' },
    { id: 'hats', name: 'Cappelli', icon: '👒' }
];

// Ordine con cui i capi selezionati compaiono nella lista "Outfit di oggi"
// (dalla testa ai piedi, per leggerla come si indosserebbe davvero).
const CATEGORY_ORDER = ['hats','accessories','jackets','sweaters','tops','tshirts','dresses',
                         'skirts','pants','jeans','leggings','shorts','swimwear','underwear',
                         'boots','shoes','sneakers','bags'];

const WEEKDAY_SHORT = ['Dom','Lun','Mar','Mer','Gio','Ven','Sab'];
const MONTHS_IT = ['Gennaio','Febbraio','Marzo','Aprile','Maggio','Giugno','Luglio','Agosto','Settembre','Ottobre','Novembre','Dicembre'];

const COLOR_PALETTE = [
    { id:'nero', name:'Nero', hex:'#2B2530' },
    { id:'bianco', name:'Bianco', hex:'#FFFFFF' },
    { id:'grigio', name:'Grigio', hex:'#9B96A0' },
    { id:'beige', name:'Beige', hex:'#DCC7A8' },
    { id:'marrone', name:'Marrone', hex:'#8A5A3B' },
    { id:'rosso', name:'Rosso', hex:'#D64545' },
    { id:'arancione', name:'Arancione', hex:'#E38B3C' },
    { id:'giallo', name:'Giallo', hex:'#EACB3E' },
    { id:'verde', name:'Verde', hex:'#5E9B6B' },
    { id:'blu', name:'Blu', hex:'#3E5FA3' },
    { id:'azzurro', name:'Azzurro', hex:'#7EB6D9' },
    { id:'viola', name:'Viola', hex:'#8E6BB0' },
    { id:'rosa', name:'Rosa', hex:'#F293AC' },
    { id:'multicolore', name:'Multicolore', hex:'conic-gradient(#F293AC,#EACB3E,#5E9B6B,#3E5FA3,#8E6BB0,#F293AC)' }
];
const SEASONS = [
    { id:'primavera', name:'Primavera', icon:'🌸' },
    { id:'estate', name:'Estate', icon:'☀️' },
    { id:'autunno', name:'Autunno', icon:'🍂' },
    { id:'inverno', name:'Inverno', icon:'❄️' }
];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const isId = v => typeof v === 'string' && /^[\w-]+$/.test(v);
const cleanImg = v => (typeof v === 'string' && /^data:image\/[\w+.-]+;base64,[A-Za-z0-9+\/=]*$/.test(v)) ? v : '';
const isDateKey = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
function cleanOutfit(items){
    return Object.fromEntries(Object.entries(items || {}).filter(([cat, id]) => CATEGORY_ORDER.includes(cat) && isId(id)));
}
// Normalizza anche i dati che arrivano da un file di backup.
function applyItemDefaults(item){
    if (!isId(item.id)) item.id = genId();
    if (!CATEGORY_ORDER.includes(item.category)) item.category = 'accessories';
    item.name = String(item.name || 'Capo');
    item.image = cleanImg(item.image);
    item.segmentedImage = cleanImg(item.segmentedImage) || item.image;
    item.tags = Array.isArray(item.tags) ? item.tags.map(String) : [];
    item.color = COLOR_PALETTE.some(c => c.id === item.color) ? item.color : null;
    item.seasons = Array.isArray(item.seasons) ? item.seasons.filter(x => SEASONS.some(z => z.id === x)) : [];
    item.inLaundry = !!item.inLaundry;
    item.favorite = !!item.favorite;
    item.price = Number.isFinite(+item.price) && +item.price > 0 ? Math.round(+item.price*100)/100 : null;
    return item;
}

let state = {
    selectedDate: new Date(),
    currentWeekStart: getWeekStart(new Date()),
    monthViewDate: new Date(),
    selectedCategory: null,
    selectedItems: {},
    wardrobe: [],
    outfits: {},
    layouts: {},
    layout: {},
    locked: new Set(),
    activePiece: null,
    pickerReplace: null,
    importMode: 'studio',
    importColor: null,
    studioImage: null,
    currentImage: null,
    selectedImportCategory: null,
    searchQuery: '',
    favOnly: false,
    colorFilter: null,
    seasonFilter: null,
    tagFilter: null,
    activeItemDetailId: null,
    detailSeasons: [],
    detailTags: [],
    weatherEnabled: false,
    weatherCoords: null,
    weatherCache: {},
    trips: [],
    wishlist: [],
    activeTripId: null,
    tripDestinationCandidates: [],
    tripWeatherCache: {},
    currentWishlistImage: null,
    convertingWishlistId: null
};

let cameraStream = null;
let currentFacingMode = 'environment';

// ==================== INDEXEDDB LAYER ====================
const DB_NAME = 'myDailyClosetDB';
const DB_VERSION = 3;
let dbPromise = null;

function dbOpen(){
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
        if (!window.indexedDB){
            reject(new Error('IndexedDB non disponibile in questo browser'));
            return;
        }
        try {
            const req = indexedDB.open(DB_NAME, DB_VERSION);
            req.onupgradeneeded = (e) => {
                const db = req.result;
                const tx = req.transaction;
                if (!db.objectStoreNames.contains('wardrobe')) db.createObjectStore('wardrobe', { keyPath:'id' });
                if (!db.objectStoreNames.contains('outfits')) db.createObjectStore('outfits', { keyPath:'date' });
                if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath:'key' });
                if (!db.objectStoreNames.contains('trips')) db.createObjectStore('trips', { keyPath:'id' });
                if (!db.objectStoreNames.contains('wishlist')) db.createObjectStore('wishlist', { keyPath:'id' });
                if (e.oldVersion < 2 && tx){
                    const store = tx.objectStore('wardrobe');
                    store.openCursor().onsuccess = (ev) => {
                        const cursor = ev.target.result;
                        if (!cursor) return;
                        const item = cursor.value;
                        const before = JSON.stringify(item);
                        applyItemDefaults(item);
                        if (JSON.stringify(item) !== before) cursor.update(item);
                        cursor.continue();
                    };
                }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
            req.onblocked = () => reject(new Error('Database bloccato: chiudi altre schede con questa app aperta'));
        } catch(err){
            reject(err);
        }
    });
    return dbPromise;
}
async function dbGetAll(storeName){
    const db = await dbOpen();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
    });
}
async function dbPut(storeName, value){
    const db = await dbOpen();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).put(value);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}
async function dbDelete(storeName, key){
    const db = await dbOpen();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}
async function dbClear(storeName){
    const db = await dbOpen();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}
async function dbGetMeta(key, fallback){
    const all = await dbGetAll('meta');
    const found = all.find(m => m.key === key);
    return found ? found.value : fallback;
}
async function dbSetMeta(key, value){ return dbPut('meta', { key, value }); }

// ==================== DATE HELPERS ====================
function formatDateKey(date){
    const y = date.getFullYear();
    const m = String(date.getMonth()+1).padStart(2,'0');
    const d = String(date.getDate()).padStart(2,'0');
    return `${y}-${m}-${d}`;
}
function isSameDay(a,b){ return formatDateKey(a) === formatDateKey(b); }
function getWeekStart(date){
    const d = new Date(date);
    d.setHours(0,0,0,0);
    const day = d.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    d.setDate(d.getDate() + diff);
    return d;
}

// ==================== INIT ====================
async function init(){
    await loadData();
    initCalendar();
    renderCategories();
    renderCategoryChips();

    try {
        const onboarded = await dbGetMeta('onboardingCompleted', false);
        if (onboarded) document.getElementById('onboardingScreen').classList.add('hidden');
        state.weatherEnabled = await dbGetMeta('weatherEnabled', false);
        state.weatherCoords = await dbGetMeta('weatherLocation', null);
        document.getElementById('weatherToggle').classList.toggle('on', state.weatherEnabled);
        state.themeMode = await dbGetMeta('themeMode', 'auto');
        applyTheme(state.themeMode);
    } catch(err){
        console.error('Impossibile leggere le preferenze salvate', err);
        document.getElementById('onboardingScreen').classList.add('hidden');
        showToast('Salvataggio locale non disponibile: le modifiche non verranno ricordate');
    }

    loadOutfitForDate(state.selectedDate);
    refreshDepartureBanner();
    document.addEventListener('keydown', handleGlobalKeydown);
    setupDragAndDrop();
    setupInstallPrompt();
    setupTilt();
    setupBoard();
    setupSelector();
    renderGreeting();
    renderMe();
    handleShortcut();
    initExtras();
    if (typeof Sync !== 'undefined') Sync.init();
    if (window.matchMedia){
        window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
            if ((state.themeMode||'auto') === 'auto') applyTheme('auto');
        });
    }
}

// ==================== DARK MODE ====================
function applyTheme(mode){
    const root = document.documentElement;
    if (mode === 'light' || mode === 'dark') root.setAttribute('data-theme', mode);
    else root.removeAttribute('data-theme');
    const isDark = mode === 'dark' || (mode !== 'light' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    const meta = document.getElementById('themeColorMeta');
    if (meta) meta.setAttribute('content', isDark ? '#151015' : '#FAF6F4');
    document.querySelectorAll('#themeChipRow .chip').forEach(el => el.classList.toggle('selected', el.dataset.mode === mode));
}
async function setThemeMode(mode){
    state.themeMode = mode;
    await dbSetMeta('themeMode', mode);
    applyTheme(mode);
}

// ==================== TAB BAR (mobile) ====================
const VIEWS = { today:['viewToday','tabBtnToday'], wardrobe:['viewWardrobe','tabBtnWardrobe'], trips:['tripsScreen','tabBtnTrips'], me:['viewMe','tabBtnMe'] };
function switchTab(tab){
    Object.entries(VIEWS).forEach(([key, [view, btn]]) => {
        document.getElementById(view).classList.toggle('is-active', key === tab);
        document.getElementById(btn).classList.toggle('active', key === tab);
    });
    if (tab === 'me') renderMe();
    haptic('light');
    window.scrollTo(0, 0);
}
function renderGreeting(){
    const now = new Date();
    const h = now.getHours();
    document.getElementById('greeting').textContent = h < 13 ? 'Buongiorno' : h < 18 ? 'Buon pomeriggio' : 'Buonasera';
    document.getElementById('todayEyebrow').textContent = now.toLocaleDateString('it-IT', { weekday:'long', day:'numeric', month:'long' });
}
function renderMe(){
    document.getElementById('statItems').textContent = state.wardrobe.length;
    document.getElementById('statOutfits').textContent = Object.keys(state.outfits).length;
    document.getElementById('statFavs').textContent = state.wardrobe.filter(i => i.favorite).length;
    const n = state.wishlist.length;
    document.getElementById('wishlistSummary').textContent = n ? `${n} ${n === 1 ? 'desiderio salvato' : 'desideri salvati'}` : 'I capi che vorresti';
}
function openQuick(){ document.getElementById('quickSheet').classList.add('active'); }
function closeQuick(){ document.getElementById('quickSheet').classList.remove('active'); }
function quickAction(action){
    closeQuick();
    if (action === 'camera'){ openImport(); openCamera(); }
    if (action === 'library'){ openImport(); document.getElementById('fileInput').click(); }
    if (action === 'surprise'){ switchTab('today'); generateOutfit(); }
    if (action === 'trip'){ openTrips(); openNewTripForm(); }
    if (action === 'wish'){ openWishlist(); openNewWishlistForm(); }
}
// Scorciatoie dall'icona dell'app (manifest "shortcuts").
function handleShortcut(){
    const action = new URLSearchParams(location.search).get('action');
    if (action === 'add') openImport();
    if (action === 'trip'){ openTrips(); openNewTripForm(); }
    if (action === 'surprise') generateOutfit();
}

function handleGlobalKeydown(e){
    if (e.key === 'Escape'){
        if (selector){ closeSelector(); return; }
        closeMonthView(); closeItemDetail(); closeStats(); closeQuick(); closePicker(); closeFilters();
        closeNewTripForm(); closeNewWishlistForm(); closeConvertWishlistModal();
        if (document.getElementById('cameraModal').classList.contains('active')) closeCameraModal();
        else if (document.getElementById('importScreen').classList.contains('active')) closeImport();
        else closeWishlist();
    }
    if (document.getElementById('monthModal').classList.contains('active')){
        if (e.key === 'ArrowLeft') navigateMonth(-1);
        if (e.key === 'ArrowRight') navigateMonth(1);
    }
}

function applyTripDefaults(trip){
    if (!isId(trip.id)) trip.id = genId();
    trip.name = String(trip.name || 'Viaggio');
    trip.destination = String(trip.destination || '');
    if (!isDateKey(trip.startDate)) trip.startDate = formatDateKey(new Date());
    if (!isDateKey(trip.endDate)) trip.endDate = trip.startDate;
    trip.packedItemIds = (Array.isArray(trip.packedItemIds) ? trip.packedItemIds : []).filter(isId);
    trip.checkedItemIds = (Array.isArray(trip.checkedItemIds) ? trip.checkedItemIds : []).filter(isId);
    trip.extraChecklist = (Array.isArray(trip.extraChecklist) ? trip.extraChecklist : [])
        .map(x => ({ id: isId(x.id) ? x.id : genId(), text: String(x.text || ''), checked: !!x.checked }));
    if (trip.destinationCoords === undefined) trip.destinationCoords = null;
    return trip;
}
function applyWishlistDefaults(item){
    if (!isId(item.id)) item.id = genId();
    item.name = String(item.name || 'Desiderio');
    item.image = cleanImg(item.image);
    item.note = String(item.note || '');
    const price = item.price === null || item.price === '' || item.price === undefined ? NaN : Number(item.price);
    item.price = Number.isFinite(price) ? price : null;
    if (item.category === undefined) item.category = null;
    return item;
}
async function loadData(){
    try {
        state.wardrobe = (await dbGetAll('wardrobe')).map(applyItemDefaults);
        const outfitRows = await dbGetAll('outfits');
        state.outfits = {};
        state.layouts = {};
        outfitRows.forEach(row => {
            state.outfits[row.date] = cleanOutfit(row.items);
            if (row.layout) state.layouts[row.date] = row.layout;
        });
        state.trips = (await dbGetAll('trips')).map(applyTripDefaults);
        state.wishlist = (await dbGetAll('wishlist')).map(applyWishlistDefaults);
    } catch(e){
        console.error('Errore caricamento dati', e);
        showToast('Errore nel caricamento dei dati salvati');
    }
}
function refreshWardrobeCount(){
    document.getElementById('wardrobeCount').textContent = `${state.wardrobe.length} cap${state.wardrobe.length===1?'o':'i'}`;
}

// ==================== ONBOARDING ====================
async function completeOnboarding(){
    await dbSetMeta('onboardingCompleted', true);
    document.getElementById('onboardingScreen').classList.add('hidden');
}

// ==================== CALENDAR ====================
function initCalendar(){
    const el = document.getElementById('calendarWeek');
    const today = new Date();
    let html = '';
    for (let i=0;i<7;i++){
        const date = new Date(state.currentWeekStart);
        date.setDate(date.getDate()+i);
        const dateStr = formatDateKey(date);
        const hasOutfit = !!state.outfits[dateStr];
        const isSelected = isSameDay(date, state.selectedDate);
        const isToday = isSameDay(date, today);
        const hasTrip = getTripsForDate(dateStr).length > 0;
        html += `
            <div class="cal-day ${isSelected?'active':''} ${hasOutfit?'has-outfit':''} ${isToday?'today':''} ${hasTrip?'has-trip':''}" onclick="selectWeekDay(${i})">
                ${hasTrip?'<span class="trip-mark" aria-label="Viaggio">🧳</span>':''}
                <span class="lbl">${WEEKDAY_SHORT[date.getDay()]}</span>
                <span class="num">${date.getDate()}</span>
                <span class="dot"></span>
            </div>`;
    }
    el.innerHTML = html;
    updateCalendarLabel();
}
function updateCalendarLabel(){
    const label = document.getElementById('calendarLabel');
    const start = state.currentWeekStart;
    const end = new Date(start); end.setDate(end.getDate()+6);
    label.textContent = start.getMonth() === end.getMonth()
        ? `${MONTHS_IT[start.getMonth()]} ${start.getFullYear()}`
        : `${MONTHS_IT[start.getMonth()]} - ${MONTHS_IT[end.getMonth()]}`;
}
function navigateWeek(dir){
    state.currentWeekStart.setDate(state.currentWeekStart.getDate() + dir*7);
    initCalendar();
}
function selectWeekDay(index){
    const date = new Date(state.currentWeekStart);
    date.setDate(date.getDate()+index);
    state.selectedDate = date;
    initCalendar();
    loadOutfitForDate(date);
}
function goToToday(){
    const today = new Date();
    state.selectedDate = today;
    state.currentWeekStart = getWeekStart(today);
    initCalendar();
    loadOutfitForDate(today);
}

// ==================== MONTH MODAL ====================
function openMonthView(){
    state.monthViewDate = new Date(state.selectedDate);
    renderMonthGrid();
    document.getElementById('monthModal').classList.add('active');
}
function closeMonthView(){ document.getElementById('monthModal').classList.remove('active'); }
function navigateMonth(dir){
    state.monthViewDate.setMonth(state.monthViewDate.getMonth()+dir);
    renderMonthGrid();
}
function renderMonthGrid(){
    const y = state.monthViewDate.getFullYear();
    const m = state.monthViewDate.getMonth();
    document.getElementById('monthModalLabel').textContent = `${MONTHS_IT[m]} ${y}`;
    const firstOfMonth = new Date(y,m,1);
    const startOffset = firstOfMonth.getDay() === 0 ? 6 : firstOfMonth.getDay()-1;
    const daysInMonth = new Date(y,m+1,0).getDate();
    const today = new Date();
    let html = '';
    for (let i=0;i<startOffset;i++) html += `<div class="month-day empty"></div>`;
    for (let d=1; d<=daysInMonth; d++){
        const date = new Date(y,m,d);
        const dateStr = formatDateKey(date);
        const hasOutfit = !!state.outfits[dateStr];
        const isSelected = isSameDay(date, state.selectedDate);
        const isToday = isSameDay(date, today);
        html += `
            <div class="month-day ${isSelected?'selected':''} ${isToday?'today':''} ${getTripsForDate(dateStr).length?'has-trip':''}" onclick="selectDayFromMonth(${y},${m},${d})">
                ${getTripsForDate(dateStr).length?'<span class="trip-mark" aria-label="Viaggio">🧳</span>':''}
                <span>${d}</span>${hasOutfit?'<span class="dot"></span>':''}
            </div>`;
    }
    document.getElementById('monthGrid').innerHTML = html;
}
function selectDayFromMonth(y,m,d){
    const date = new Date(y,m,d);
    state.selectedDate = date;
    state.currentWeekStart = getWeekStart(date);
    closeMonthView();
    initCalendar();
    loadOutfitForDate(date);
}

// ==================== VIAGGI NEL CALENDARIO ====================
function getTripsForDate(dateKey){
    return state.trips.filter(t => t.startDate <= dateKey && dateKey <= t.endDate);
}
function renderTripDayInfo(){
    const box = document.getElementById('tripDayInfo');
    const trips = getTripsForDate(formatDateKey(state.selectedDate));
    box.classList.toggle('hidden', trips.length === 0);
    box.replaceChildren(...trips.map(trip => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'trip-day-chip';
        chip.textContent = `🧳 ${trip.name} · ${formatDateIt(trip.startDate)} - ${formatDateIt(trip.endDate)}`;
        chip.onclick = () => { openTrips(); openTripDetail(trip.id); };
        return chip;
    }));
}

// ==================== OUTFIT <-> DATE ====================
function loadOutfitForDate(date){
    const dateKey = formatDateKey(date);
    updateAvatarDateLabel(date);
    renderTripDayInfo();
    state.selectedItems = { ...(state.outfits[dateKey] || {}) };
    state.layout = { ...(state.layouts[dateKey] || {}) };
    state.locked = new Set();
    state.activePiece = null;
    renderOutfitList();
    refreshWardrobeView();
    refreshWeatherWidget();
}
function updateAvatarDateLabel(date){
    document.getElementById('avatarDateLabel').textContent = isSameDay(date, new Date()) ? 'Look di oggi' : `Look del ${date.getDate()} ${MONTHS_IT[date.getMonth()]}`;
}
async function saveOutfit(){
    if (Object.keys(state.selectedItems).length === 0){
        showToast('Scegli almeno un capo prima di salvare');
        return;
    }
    const dateKey = formatDateKey(state.selectedDate);
    state.outfits[dateKey] = { ...state.selectedItems };
    state.layouts[dateKey] = { ...state.layout };
    await dbPut('outfits', { date: dateKey, items: state.outfits[dateKey], layout: state.layouts[dateKey] });
    initCalendar();
    renderRecent();
    haptic('success');
    showToast('Look salvato ✓');
}
function clearOutfitSelection(){
    state.selectedItems = {};
    state.layout = {};
    state.locked = new Set();
    state.activePiece = null;
    renderOutfitList();
    refreshWardrobeView();
}

// ==================== ARMADIO ====================
function matchesFilters(item){
    if (state.favOnly && !item.favorite) return false;
    if (state.colorFilter && item.color !== state.colorFilter) return false;
    if (state.seasonFilter && !(item.seasons||[]).includes(state.seasonFilter)) return false;
    if (state.tagFilter && !(item.tags||[]).includes(state.tagFilter)) return false;
    if (state.searchQuery){
        const haystack = [item.name, ...(item.tags||[])].join(' ').toLowerCase();
        if (!haystack.includes(state.searchQuery.toLowerCase())) return false;
    }
    return true;
}
function renderCategories(){
    const counts = {};
    state.wardrobe.forEach(i => counts[i.category] = (counts[i.category]||0)+1);
    if (state.selectedCategory && !counts[state.selectedCategory]) state.selectedCategory = null;
    const chip = (id, label) => `<button class="filter-chip ${state.selectedCategory===id?'selected':''}" onclick="selectCategory(${id ? `'${id}'` : 'null'})">${label}</button>`;
    document.getElementById('categoriesGrid').innerHTML = chip(null, 'Tutti') +
        CATEGORIES.filter(c => counts[c.id]).map(c => chip(c.id, `${c.name} · ${counts[c.id]}`)).join('');
    refreshWardrobeCount();
    renderColorFilterRow();
    renderSeasonFilterRow();
    renderTagFilterRow();
    renderWardrobeGrid();
    renderRecent();
}
function renderColorFilterRow(){
    const used = new Set(state.wardrobe.map(i => i.color).filter(Boolean));
    document.getElementById('colorFilterRow').innerHTML = COLOR_PALETTE.filter(c => used.has(c.id)).map(c => `
        <button class="filter-chip ${state.colorFilter===c.id?'selected':''}" onclick="toggleColorFilter('${c.id}')" style="display:flex;align-items:center;gap:6px;">
            <span style="width:12px;height:12px;border-radius:50%;background:${c.hex};border:1px solid var(--border-strong);"></span>${c.name}
        </button>`).join('') || '<span class="item-meta">Assegna un colore ai capi per filtrarli.</span>';
}
function renderSeasonFilterRow(){
    document.getElementById('seasonFilterRow').innerHTML = SEASONS.map(s => `
        <button class="filter-chip ${state.seasonFilter===s.id?'selected':''}" onclick="toggleSeasonFilter('${s.id}')">${s.icon} ${s.name}</button>`).join('');
}
function renderTagFilterRow(){
    const row = document.getElementById('tagFilterRow');
    const tags = Array.from(new Set(state.wardrobe.flatMap(i => i.tags || []))).sort();
    row.classList.toggle('hidden', tags.length === 0);
    row.innerHTML = tags.map(t => `
        <button class="filter-chip ${state.tagFilter===t?'selected':''}" data-tag="${esc(t)}" onclick="toggleTagFilter(this.dataset.tag)">#${esc(t)}</button>`).join('');
}
function toggleColorFilter(colorId){
    state.colorFilter = state.colorFilter === colorId ? null : colorId;
    renderColorFilterRow();
    refreshWardrobeView();
}
function toggleSeasonFilter(seasonId){
    state.seasonFilter = state.seasonFilter === seasonId ? null : seasonId;
    renderSeasonFilterRow();
    refreshWardrobeView();
}
function toggleTagFilter(tag){
    state.tagFilter = state.tagFilter === tag ? null : tag;
    renderTagFilterRow();
    refreshWardrobeView();
}
function renderCategoryChips(){
    document.getElementById('categoryChips').innerHTML = CATEGORIES.map(c =>
        `<button type="button" class="chip" data-cat="${c.id}" onclick="selectImportCategory('${c.id}', this)">${c.icon} ${c.name}</button>`).join('');
}
function toggleFavFilter(){
    state.favOnly = !state.favOnly;
    document.getElementById('favChip').classList.toggle('selected', state.favOnly);
    refreshWardrobeView();
}
function onSearchInput(value){
    state.searchQuery = value.trim();
    refreshWardrobeView();
}
function openFilters(){ document.getElementById('filterSheet').classList.add('active'); }
function closeFilters(){ document.getElementById('filterSheet').classList.remove('active'); }
function resetFilters(){
    state.favOnly = false; state.colorFilter = null; state.seasonFilter = null; state.tagFilter = null;
    document.getElementById('favChip').classList.remove('selected');
    renderColorFilterRow(); renderSeasonFilterRow(); renderTagFilterRow();
    refreshWardrobeView();
}
function refreshWardrobeView(){ renderWardrobeGrid(); }
function selectCategory(categoryId){
    state.selectedCategory = categoryId;
    renderCategories();
}
function isItemInUpcomingTrip(itemId){
    const todayKey = formatDateKey(new Date());
    return state.trips.some(t => t.endDate >= todayKey && t.packedItemIds.includes(itemId));
}
function itemImg(item){
    const src = item.segmentedImage || item.image;
    return `<img src="${src}" alt="${esc(item.name)}" class="${src === item.image ? 'photo' : ''}" loading="lazy">`;
}
function buildItemCardHTML(item, onTap, withAdd){
    const selected = state.selectedItems[item.category] === item.id;
    const color = COLOR_PALETTE.find(c => c.id === item.color);
    const meta = [isItemInUpcomingTrip(item.id) ? '🧳 in valigia' : '', color ? color.name : ''].filter(Boolean).join(' · ');
    return `
        <div class="item-card ${selected?'selected':''}">
            <div class="item-thumb" role="button" tabindex="0" onclick="${onTap}">
                ${itemImg(item)}
                ${item.favorite ? '<span class="item-fav">♥</span>' : ''}
                ${item.inLaundry ? '<span class="laundry-badge">🧺 Lavanderia</span>' : ''}
            </div>
            ${withAdd && !item.inLaundry ? `<button class="item-add" onclick="selectItem('${item.category}','${item.id}')" aria-label="${selected?'Togli dal look':'Aggiungi al look'}">${selected?'✓':'+'}</button>` : ''}
            <span class="item-name-tag">${esc(item.name)}</span>
            <span class="item-meta">${meta || '&nbsp;'}</span>
        </div>`;
}
function renderWardrobeGrid(){
    const grid = document.getElementById('itemsGrid');
    const items = state.wardrobe
        .filter(i => !state.selectedCategory || i.category === state.selectedCategory)
        .filter(matchesFilters)
        .sort((a,b) => String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
    const active = [state.favOnly, state.colorFilter, state.seasonFilter, state.tagFilter].filter(Boolean).length;
    const badge = document.getElementById('filterCount');
    badge.textContent = active;
    badge.classList.toggle('hidden', !active);
    if (!items.length){
        grid.innerHTML = state.wardrobe.length
            ? '<div class="empty-state"><p>Nessun capo corrisponde a ricerca e filtri.</p></div>'
            : '<div class="empty-state"><p>Il tuo armadio è vuoto.<br>Fotografa il primo capo: poi tocchi il capo e lo Studio lo ritaglia.</p><button class="btn-save" onclick="openImport()">Aggiungi un capo</button></div>';
        return;
    }
    grid.innerHTML = items.map(i => buildItemCardHTML(i, `openItemDetail('${i.id}')`, true)).join('');
}
function selectItem(category, itemId){
    const item = state.wardrobe.find(i => i.id === itemId);
    if (!item) return;
    if (state.selectedItems[category] === itemId) removeFromOutfitList(category);
    else if (item.inLaundry) showToast('Questo capo è in lavanderia');
    else { putInOutfit(item); showToast('Aggiunto al look'); }
}

// ==================== ITEM DETAIL (rinomina / colore / stagione / tag / lavanderia / elimina) ====================
function openItemDetail(itemId){
    const item = state.wardrobe.find(i => i.id === itemId);
    if (!item) return;
    state.activeItemDetailId = itemId;
    state.detailSeasons = [...(item.seasons||[])];
    state.detailTags = [...(item.tags||[])];
    document.getElementById('itemDetailImg').src = item.segmentedImage || item.image;
    document.getElementById('itemDetailName').value = item.name;
    document.getElementById('itemDetailPrice').value = item.price || '';
    syncStudioButtons(item);
    document.getElementById('tiltCard').style.transform = '';
    const favBtn = document.getElementById('itemDetailFavBtn');
    favBtn.textContent = item.favorite ? '★ Preferito' : '☆ Preferito';
    favBtn.classList.toggle('active-toggle', !!item.favorite);
    const laundryBtn = document.getElementById('itemDetailLaundryBtn');
    laundryBtn.textContent = item.inLaundry ? '🧺 In lavanderia' : '🧺 Lavanderia';
    laundryBtn.classList.toggle('active-toggle', !!item.inLaundry);
    renderColorSwatchRow(item.color);
    renderSeasonChipsInDetail();
    renderTagChipsInDetail();
    document.getElementById('tagInput').value = '';
    document.getElementById('itemDetailModal').classList.add('active');
}
function closeItemDetail(){
    document.getElementById('itemDetailModal').classList.remove('active');
    state.activeItemDetailId = null;
}
function syncStudioButtons(item){
    const cut = item.image && item.segmentedImage !== item.image;
    document.getElementById('restoreOriginalPhotoBtn').classList.toggle('hidden', !cut);
    document.getElementById('restudioBtn').classList.toggle('hidden', !item.image);
}
async function toggleItemDetailFav(){
    const item = state.wardrobe.find(i => i.id === state.activeItemDetailId);
    if (!item) return;
    item.favorite = !item.favorite;
    document.getElementById('itemDetailFavBtn').textContent = item.favorite ? '★ Preferito' : '☆ Preferito';
    document.getElementById('itemDetailFavBtn').classList.toggle('active-toggle', item.favorite);
    await dbPut('wardrobe', item);
    renderCategories();
}
async function restoreOriginalPhoto(){
    const item = state.wardrobe.find(i => i.id === state.activeItemDetailId);
    if (!item || !item.image) return;
    item.segmentedImage = item.image;
    document.getElementById('itemDetailImg').src = item.image;
    syncStudioButtons(item);
    await dbPut('wardrobe', item);
    renderCategories(); renderOutfitList();
}
async function restudioActiveItem(){
    const item = state.wardrobe.find(i => i.id === state.activeItemDetailId);
    if (!item) return;
    const cut = await openSelector(item.image);
    if (!cut) return;
    item.segmentedImage = cut;
    if (!item.color) item.color = await Studio.dominantColor(cut, COLOR_PALETTE);
    await dbPut('wardrobe', item);
    if (state.activeItemDetailId === item.id){
        document.getElementById('itemDetailImg').src = cut;
        renderColorSwatchRow(item.color);
        syncStudioButtons(item);
    }
    renderCategories(); renderOutfitList();
    showToast('Ritaglio salvato');
}
function wearActiveItem(){
    const item = state.wardrobe.find(i => i.id === state.activeItemDetailId);
    if (!item) return;
    if (item.inLaundry){ showToast('Questo capo è in lavanderia'); return; }
    putInOutfit(item);
    closeItemDetail();
    switchTab('today');
    showToast('Aggiunto al look: ricordati di salvare');
}
async function completeLookWithActive(){
    const item = state.wardrobe.find(i => i.id === state.activeItemDetailId);
    if (!item) return;
    if (item.inLaundry){ showToast('Questo capo è in lavanderia'); return; }
    putInOutfit(item);
    state.locked.add(item.category);
    closeItemDetail();
    switchTab('today');
    await generateOutfit();
}
// Rotazione prospettica del ritaglio: dà profondità usando solo i pixel reali del capo.
function setupTilt(){
    const stage = document.getElementById('tiltStage');
    const card = document.getElementById('tiltCard');
    let start = null;
    const clamp = (v, m) => Math.max(-m, Math.min(m, v));
    stage.addEventListener('pointerdown', e => { start = { x:e.clientX, y:e.clientY }; stage.setPointerCapture(e.pointerId); stage.classList.add('dragging'); });
    stage.addEventListener('pointermove', e => {
        if (!start) return;
        card.style.transform = `rotateY(${clamp((e.clientX-start.x)*0.3, 35)}deg) rotateX(${clamp((start.y-e.clientY)*0.2, 20)}deg)`;
    });
    const end = () => { start = null; stage.classList.remove('dragging'); card.style.transform = ''; };
    stage.addEventListener('pointerup', end);
    stage.addEventListener('pointercancel', end);
}
async function toggleItemDetailLaundry(){
    const item = state.wardrobe.find(i => i.id === state.activeItemDetailId);
    if (!item) return;
    item.inLaundry = !item.inLaundry;
    const laundryBtn = document.getElementById('itemDetailLaundryBtn');
    laundryBtn.textContent = item.inLaundry ? '🧺 In lavanderia' : '🧺 Lavanderia';
    laundryBtn.classList.toggle('active-toggle', item.inLaundry);
    await dbPut('wardrobe', item);
    renderCategories();
    refreshDepartureBanner();
}
function renderColorSwatchRow(selectedColor){
    const row = document.getElementById('colorSwatchRow');
    row.innerHTML = COLOR_PALETTE.map(c => `
        <div class="color-swatch ${selectedColor===c.id?'selected':''}" style="background:${c.hex};" onclick="selectItemDetailColor('${c.id}')" title="${c.name}" aria-label="${c.name}">
            ${selectedColor===c.id?'<span class="check">✓</span>':''}
        </div>`).join('');
}
function selectItemDetailColor(colorId){
    const item = state.wardrobe.find(i => i.id === state.activeItemDetailId);
    if (!item) return;
    item.color = item.color === colorId ? null : colorId;
    renderColorSwatchRow(item.color);
}
function renderSeasonChipsInDetail(){
    const row = document.getElementById('seasonChips');
    row.innerHTML = SEASONS.map(s => `
        <div class="chip ${state.detailSeasons.includes(s.id)?'selected':''}" onclick="toggleItemDetailSeason('${s.id}')">${s.icon} ${s.name}</div>`).join('');
}
function toggleItemDetailSeason(seasonId){
    const idx = state.detailSeasons.indexOf(seasonId);
    if (idx === -1) state.detailSeasons.push(seasonId); else state.detailSeasons.splice(idx, 1);
    renderSeasonChipsInDetail();
}
function renderTagChipsInDetail(){
    document.getElementById('tagChipRow').innerHTML = state.detailTags.map(t => `
        <div class="tag-chip">#${esc(t)}<button type="button" data-tag="${esc(t)}" onclick="removeItemDetailTag(this.dataset.tag)" aria-label="Rimuovi tag">✕</button></div>`).join('');
}
function addTagToItemDetail(){
    const input = document.getElementById('tagInput');
    const value = input.value.trim().toLowerCase().replace(/\s+/g,'-');
    if (!value) return;
    if (!state.detailTags.includes(value)) state.detailTags.push(value);
    input.value = '';
    renderTagChipsInDetail();
}
function removeItemDetailTag(tag){
    state.detailTags = state.detailTags.filter(t => t !== tag);
    renderTagChipsInDetail();
}
async function saveItemDetail(){
    const item = state.wardrobe.find(i => i.id === state.activeItemDetailId);
    if (!item) return;
    const newName = document.getElementById('itemDetailName').value.trim();
    item.name = newName || item.name;
    const price = parseFloat(String(document.getElementById('itemDetailPrice').value).replace(',', '.'));
    item.price = price > 0 ? Math.round(price*100)/100 : null;
    item.seasons = [...state.detailSeasons];
    item.tags = [...state.detailTags];
    await dbPut('wardrobe', item);
    closeItemDetail();
    renderCategories();
    refreshWardrobeView();
    showToast('Capo aggiornato');
}
async function deleteItemDetail(){
    const itemId = state.activeItemDetailId;
    if (!itemId) return;
    state.wardrobe = state.wardrobe.filter(i => i.id !== itemId);
    Object.keys(state.selectedItems).forEach(cat => { if (state.selectedItems[cat] === itemId) delete state.selectedItems[cat]; });
    await dbDelete('wardrobe', itemId);
    closeItemDetail();
    renderCategories();
    refreshWardrobeView();
    renderOutfitList();
    showToast('Capo rimosso');
}

// ==================== SELEZIONE DEL CAPO (tocca per ritagliare) ====================
let selector = null;    // { dataUrl, prep, points, mask, keep, resolve, seq }

// Apre la schermata di selezione; risolve con il ritaglio (PNG) oppure null se annullata.
function openSelector(dataUrl){
    closeSelector();
    return new Promise(resolve => {
        const current = selector = { dataUrl, prep:null, points:[], mask:null, keep:true, resolve, seq:0 };
        document.getElementById('selectScreen').classList.add('active');
        setSelectorMode(true);
        const cv = document.getElementById('selectCanvas');
        cv.width = cv.height = 0;
        setSelectorStatus('Analizzo la foto… può richiedere fino a un minuto, resta su questa schermata.', true);
        loadImageAsync(dataUrl).then(img => {
            if (selector !== current || !img) return;
            current.img = img;
            drawSelector();
        });
        // lascia disegnare la schermata prima del calcolo, che occupa il telefono
        setTimeout(async () => {
            try {
                Studio.onProgress((file, frac) => {
                    if (selector === current) setSelectorStatus(`Scarico il modello dello Studio (solo la prima volta)… ${Math.round(frac*100)}%`, true);
                });
                const prep = await Studio.prepare(dataUrl);
                if (selector !== current) return;
                current.prep = prep;
                if (prep.native){
                    current.mask = prep.mask;
                    drawSelector();
                    setSelectorStatus('Ritagliato in automatico' + (prep.light && Studio.nativeError() ? ' (metodo di riserva: ' + Studio.nativeError() + ')' : '') + '. Conferma, oppure Annulla per tenere la foto originale.');
                    const note = Studio.notice();
                    if (note) showToast(note);
                } else {
                    const auto = await Studio.autoSelect(prep).catch(() => null);
                    if (selector !== current) return;
                    if (auto && auto.mask){
                        current.points = auto.points;
                        current.mask = auto.mask;
                        drawSelector();
                        setSelectorStatus('Ritagliato in automatico. Manca un pezzo? Toccalo. Qualcosa di troppo? Usa Escludi.');
                    } else {
                        setSelectorStatus('Tocca il capo che vuoi ritagliare.');
                    }
                }
            } catch(err){
                console.error('Studio non disponibile', err);
                Studio.release();
                const why = String((err && err.message) || err || '').slice(0, 90);
                if (selector === current) setSelectorStatus('Studio non disponibile' + (why ? ' (' + why + ')' : '') + '. Tocca Annulla e usa la foto originale, oppure incolla il ritaglio di Apple. Se succede spesso, chiudi e riapri l\'app.');
            }
        }, 80);
    });
}
function closeSelector(result){
    if (!selector) return;
    const { resolve } = selector;
    selector = null;
    setTimeout(() => Studio.release(), 0);    // la memoria dell'analisi non serve più
    document.getElementById('selectScreen').classList.remove('active');
    resolve(result || null);
}
function setSelectorStatus(text, busy){
    document.getElementById('selectStatus').textContent = text;
    document.getElementById('selectScreen').classList.toggle('busy', !!busy);
}
function setSelectorMode(keep){
    if (selector) selector.keep = keep;
    document.getElementById('selectKeep').classList.toggle('selected', keep);
    document.getElementById('selectDrop').classList.toggle('selected', !keep);
}
function drawSelector(){
    const { img, mask, points } = selector;
    if (!img) return;
    const cv = document.getElementById('selectCanvas');
    cv.width = img.width; cv.height = img.height;
    const ctx = cv.getContext('2d');
    ctx.drawImage(img, 0, 0);
    if (mask){
        // scurisce tutto ciò che resterà fuori
        const dim = document.createElement('canvas');
        dim.width = img.width; dim.height = img.height;
        const d = dim.getContext('2d');
        d.fillStyle = 'rgba(12,6,12,.78)';
        d.fillRect(0, 0, img.width, img.height);
        d.globalCompositeOperation = 'destination-out';
        d.drawImage(mask, 0, 0);
        ctx.drawImage(dim, 0, 0);
    }
    const r = Math.max(img.width, img.height) / 90;
    points.forEach(p => {
        ctx.beginPath();
        ctx.arc(p.x*img.width, p.y*img.height, r, 0, Math.PI*2);
        ctx.fillStyle = p.keep ? '#2F7DFF' : '#F0405B';
        ctx.fill();
        ctx.lineWidth = r/3; ctx.strokeStyle = '#fff'; ctx.stroke();
    });
    document.getElementById('selectConfirm').disabled = !mask;
    document.getElementById('selectUndo').disabled = !points.length;
}
async function updateSelection(){
    const current = selector;
    const seq = ++current.seq;
    drawSelector();
    let mask;
    try {
        mask = await Studio.select(current.prep, current.points);
    } catch(err){
        console.error('Selezione non riuscita', err);
        showToast('Selezione non riuscita, riprova');
        return;
    }
    if (selector !== current || current.seq !== seq) return;
    current.mask = mask;
    drawSelector();
    setSelectorStatus(mask ? 'Manca un pezzo? Toccalo. C\'è qualcosa di troppo? Usa Escludi.' : 'Tocca il capo che vuoi ritagliare.');
}
function onSelectorTap(e){
    if (!selector || !selector.prep) return;
    if (selector.prep.native){ showToast('Ritaglio automatico già pronto: conferma o annulla'); return; }
    const cv = e.currentTarget, box = cv.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width, y = (e.clientY - box.top) / box.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) return;
    if (!selector.keep && !selector.points.some(p => p.keep)){ showToast('Prima tocca il capo da tenere'); return; }
    selector.points.push({ x, y, keep: selector.keep });
    updateSelection();
}
function undoSelectorTap(){
    if (!selector || !selector.points.length) return;
    selector.points.pop();
    if (!selector.points.some(p => p.keep)){ selector.points = []; selector.mask = null; }
    updateSelection();
}
function confirmSelector(){
    if (!selector || !selector.mask) return;
    closeSelector(Studio.render(selector.prep, selector.mask));
}
function setupSelector(){
    document.getElementById('selectCanvas').addEventListener('click', onSelectorTap);
}

// ==================== TAVOLA DEL LOOK ====================
// x/y = centro del capo in % della tavola, w = larghezza in %, z = sovrapposizione.
const SLOTS = [
    { id:'hat', label:'Testa', cats:['hats'], x:21, y:13, w:26, z:6 },
    { id:'outer', label:'Capospalla', cats:['jackets'], x:27, y:39, w:46, z:2 },
    { id:'top', label:'Sopra', cats:['tops','tshirts','sweaters','swimwear','underwear'], x:64, y:27, w:48, z:3 },
    { id:'dress', label:'Vestito', cats:['dresses'], x:58, y:44, w:66, z:3 },
    { id:'bottom', label:'Sotto', cats:['pants','jeans','skirts','leggings','shorts'], x:56, y:63, w:50, z:1 },
    { id:'shoes', label:'Scarpe', cats:['shoes','sneakers','boots'], x:28, y:83, w:34, z:4 },
    { id:'extra', label:'Accessori', cats:['bags','accessories'], x:80, y:82, w:30, z:5 }
];
const slotOf = cat => SLOTS.find(s => s.cats.includes(cat));
function putInOutfit(item){
    const slot = slotOf(item.category).id;
    const clear = ids => Object.keys(state.selectedItems).forEach(cat => {
        if (ids.includes(slotOf(cat).id)){ delete state.selectedItems[cat]; delete state.layout[cat]; state.locked.delete(cat); }
    });
    if (slot === 'dress') clear(['top','bottom']);
    if (slot === 'top' || slot === 'bottom') clear(['dress']);
    if (slot === 'bottom' || slot === 'shoes') clear([slot]);
    state.selectedItems[item.category] = item.id;
    renderOutfitList();
    refreshWardrobeView();
}
function boardPieces(){
    const seen = {};
    return Object.entries(state.selectedItems)
        .map(([cat, id]) => ({ cat, item: state.wardrobe.find(i => i.id === id) }))
        .filter(e => e.item)
        .sort((a,b) => CATEGORY_ORDER.indexOf(a.cat) - CATEGORY_ORDER.indexOf(b.cat))
        .map(e => {
            const slot = slotOf(e.cat);
            const n = seen[slot.id] = (seen[slot.id] || 0) + 1;
            const moved = state.layout[e.cat];
            const x = moved ? Number(moved.x) : slot.x + (n-1)*14;
            const y = moved ? Number(moved.y) : slot.y + (n-1)*7;
            return { ...e, x, y, w: slot.w, z: slot.z + n };
        });
}
function renderOutfitList(){
    const board = document.getElementById('outfitBoard');
    const pieces = boardPieces();
    if (!pieces.some(p => p.cat === state.activePiece)) state.activePiece = null;
    board.innerHTML = pieces.length ? pieces.map(p => {
        const src = p.item.segmentedImage || p.item.image;
        return `<div class="piece ${state.activePiece===p.cat?'is-active':''}" data-cat="${p.cat}" style="left:${p.x}%;top:${p.y}%;width:${p.w}%;z-index:${p.z};">
            <img src="${src}" alt="${esc(p.item.name)}" class="${src===p.item.image?'photo':''}">
            ${state.locked.has(p.cat)?'<span class="piece-lock">🔒</span>':''}
        </div>`;
    }).join('') : `<div class="board-empty"><strong>Cosa metti?</strong><span>${state.wardrobe.length ? 'Scegli i capi qui sotto, o lascia fare a Sorprendimi.' : 'Aggiungi i tuoi capi con il pulsante + per comporre il primo look.'}</span></div>`;
    if (state.activePiece){
        const cat = state.activePiece;
        board.insertAdjacentHTML('beforeend', `<div class="piece-bar">
            <button onclick="openPicker('${slotOf(cat).id}','${cat}')">Cambia</button>
            <button onclick="toggleLock('${cat}')">${state.locked.has(cat)?'Sblocca':'Blocca'}</button>
            <button onclick="openItemDetail('${state.selectedItems[cat]}')">Scheda</button>
            <button onclick="removeFromOutfitList('${cat}')">Togli</button>
        </div>`);
    }
    const hasDress = state.wardrobe.some(i => i.category === 'dresses');
    document.getElementById('slotRail').innerHTML = SLOTS.filter(s => s.id !== 'dress' || hasDress).map(s => {
        const filled = pieces.some(p => slotOf(p.cat).id === s.id);
        return `<button class="slot-chip ${filled?'filled':''}" onclick="openPicker('${s.id}')">${filled?'✓':'+'} ${s.label}</button>`;
    }).join('');
}
// Trascinamento dei capi sulla tavola (mouse e touch); un tocco apre le azioni.
function setupBoard(){
    const board = document.getElementById('outfitBoard');
    let drag = null;
    // il capo resta per intero dentro la tavola
    const clamp = (v, half) => Math.max(half, Math.min(100 - half, v));
    board.addEventListener('pointerdown', e => {
        if (e.target.closest('.piece-bar')) return;
        const piece = e.target.closest('.piece');
        if (!piece){ if (state.activePiece){ state.activePiece = null; renderOutfitList(); } return; }
        drag = { piece, cat: piece.dataset.cat, x:e.clientX, y:e.clientY, left:parseFloat(piece.style.left), top:parseFloat(piece.style.top), moved:false };
        piece.setPointerCapture(e.pointerId);
    });
    board.addEventListener('pointermove', e => {
        if (!drag) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (!drag.moved && Math.hypot(dx, dy) < 6) return;
        drag.moved = true;
        drag.piece.classList.add('is-active');
        drag.pos = {
            x: clamp(drag.left + dx/board.clientWidth*100, drag.piece.offsetWidth/2/board.clientWidth*100),
            y: clamp(drag.top + dy/board.clientHeight*100, drag.piece.offsetHeight/2/board.clientHeight*100)
        };
        drag.piece.style.left = drag.pos.x + '%';
        drag.piece.style.top = drag.pos.y + '%';
    });
    const end = e => {
        if (!drag) return;
        if (drag.moved) state.layout[drag.cat] = drag.pos;
        else if (e.type === 'pointerup') state.activePiece = state.activePiece === drag.cat ? null : drag.cat;
        drag = null;
        renderOutfitList();
    };
    board.addEventListener('pointerup', end);
    board.addEventListener('pointercancel', end);
}
function toggleLock(cat){
    if (state.locked.has(cat)) state.locked.delete(cat); else state.locked.add(cat);
    renderOutfitList();
}
function removeFromOutfitList(cat){
    delete state.selectedItems[cat];
    delete state.layout[cat];
    state.locked.delete(cat);
    state.activePiece = null;
    renderOutfitList();
    refreshWardrobeView();
}
function openPicker(slotId, replaceCat){
    const slot = SLOTS.find(s => s.id === slotId);
    state.pickerReplace = replaceCat || null;
    const items = state.wardrobe.filter(i => slot.cats.includes(i.category))
        .sort((a,b) => (a.inLaundry - b.inLaundry) || (b.favorite - a.favorite));
    document.getElementById('pickerGrid').innerHTML = items.length
        ? items.map(i => buildItemCardHTML(i, `pickItem('${i.id}')`, false)).join('')
        : `<div class="empty-state"><p>Nessun capo per "${slot.label}".</p><button class="btn-save" onclick="closePicker(); openImport();">Aggiungine uno</button></div>`;
    document.getElementById('pickerSheet').classList.add('active');
}
function closePicker(){ document.getElementById('pickerSheet').classList.remove('active'); }
function pickItem(itemId){
    const item = state.wardrobe.find(i => i.id === itemId);
    if (!item) return;
    if (item.inLaundry){ showToast('Questo capo è in lavanderia'); return; }
    if (state.pickerReplace && state.pickerReplace !== item.category) removeFromOutfitList(state.pickerReplace);
    closePicker();
    putInOutfit(item);
}
function renderRecent(){
    const seen = new Set();
    const looks = Object.entries(state.outfits).sort((a,b) => b[0].localeCompare(a[0])).filter(([, items]) => {
        const sig = comboSignature(items);
        if (seen.has(sig) || !Object.values(items).some(id => state.wardrobe.some(i => i.id === id))) return false;
        seen.add(sig);
        return true;
    }).slice(0, 10);
    document.getElementById('recentLooks').classList.toggle('hidden', looks.length === 0);
    document.getElementById('recentStrip').innerHTML = looks.map(([dateKey, items]) => {
        const thumbs = Object.values(items).map(id => state.wardrobe.find(i => i.id === id)).filter(Boolean).slice(0,4)
            .map(i => `<img src="${i.segmentedImage || i.image}" alt="${esc(i.name)}">`).join('');
        return `<button class="recent-card" onclick="applyLook('${esc(dateKey)}')"><div class="recent-thumbs">${thumbs}</div><span>${formatDateIt(dateKey)} · Riusa</span></button>`;
    }).join('');
}
function applyLook(dateKey){
    state.selectedItems = Object.fromEntries(Object.entries(state.outfits[dateKey] || {})
        .filter(([, id]) => state.wardrobe.some(i => i.id === id && !i.inLaundry)));
    state.layout = { ...(state.layouts[dateKey] || {}) };
    state.locked = new Set();
    state.activePiece = null;
    renderOutfitList();
    refreshWardrobeView();
    document.getElementById('avatarDateLabel').scrollIntoView({ behavior:'smooth', block:'start' });
    showToast('Look copiato: premi Salva per confermarlo');
}

// ==================== SORPRENDIMI (generazione smart outfit) ====================
const OUTFIT_SLOTS = {
    top: ['tops','tshirts','sweaters'],
    bottom: ['pants','jeans','skirts','leggings','shorts'],
    dress: ['dresses'],
    shoes: ['shoes','sneakers','boots'],
    jacket: ['jackets'],
    accessory: ['accessories','bags','hats']
};
function getSeasonForDate(date){
    const m = date.getMonth();
    if (m===11||m===0||m===1) return 'inverno';
    if (m>=2&&m<=4) return 'primavera';
    if (m>=5&&m<=7) return 'estate';
    return 'autunno';
}
function pickWeighted(candidates){
    if (candidates.length === 0) return null;
    const favs = candidates.filter(i => i.favorite);
    const pool = (favs.length > 0 && Math.random() < 0.7) ? favs : candidates;
    return pool[Math.floor(Math.random()*pool.length)];
}
function candidatesForSlot(categories, season){
    const available = state.wardrobe.filter(i => categories.includes(i.category) && !i.inLaundry);
    const seasonal = available.filter(i => !i.seasons || i.seasons.length===0 || i.seasons.includes(season));
    return seasonal.length > 0 ? seasonal : available;
}
function comboSignature(items){
    return Object.entries(items).sort().map(([c,id])=>`${c}:${id}`).join('|');
}
function wasRecentlyUsed(signature, beforeDate){
    const cutoff = new Date(beforeDate); cutoff.setDate(cutoff.getDate()-5);
    for (const [dateKey, items] of Object.entries(state.outfits)){
        const d = new Date(dateKey);
        if (d >= cutoff && d < beforeDate && comboSignature(items) === signature) return true;
    }
    return false;
}
async function generateOutfit(){
    if (state.wardrobe.filter(i=>!i.inLaundry).length === 0){
        showToast('Aggiungi qualche capo prima di usare Sorprendimi');
        return;
    }
    const season = getSeasonForDate(state.selectedDate);
    const weather = await getWeatherForDate(state.selectedDate).catch(()=>null);
    const isCold = weather && weather.tempMax !== null && weather.tempMax < 15;
    const isRainy = weather && weather.isRainy;
    const kept = Object.fromEntries(Object.entries(state.selectedItems).filter(([cat]) => state.locked.has(cat)));
    const lockedSlots = new Set(Object.keys(kept).map(cat => slotOf(cat).id));
    const free = slot => !lockedSlots.has(slot);

    let attempt = null;
    for (let tries=0; tries<6; tries++){
        const combo = { ...kept };
        const add = group => {
            const item = pickWeighted(candidatesForSlot(OUTFIT_SLOTS[group], season));
            if (item) combo[item.category] = item.id;
        };
        const hasDress = candidatesForSlot(OUTFIT_SLOTS.dress, season).length > 0;
        const hasSeparates = candidatesForSlot(OUTFIT_SLOTS.top, season).length > 0 && candidatesForSlot(OUTFIT_SLOTS.bottom, season).length > 0;
        const useDress = free('dress') && free('top') && free('bottom') && hasDress && (!hasSeparates || Math.random() < 0.4);
        if (useDress) add('dress');
        else if (free('dress')){
            if (free('top')) add('top');
            if (free('bottom')) add('bottom');
        }
        if (free('shoes')) add('shoes');
        if (free('outer') && (isCold || isRainy || Math.random() < 0.3)) add('jacket');
        if (free('extra') && Math.random() < 0.35) add('accessory');
        attempt = combo;
        if (!wasRecentlyUsed(comboSignature(combo), state.selectedDate)) break;
    }
    if (!attempt || Object.keys(attempt).length === 0){
        showToast('Non ho trovato abbastanza capi per comporre un look');
        return;
    }
    state.selectedItems = attempt;
    Object.keys(state.layout).forEach(cat => { if (!state.locked.has(cat)) delete state.layout[cat]; });
    state.activePiece = null;
    renderOutfitList();
    refreshWardrobeView();
}

// ==================== METEO (Open-Meteo, opt-in) ====================
function weatherCodeInfo(code){
    if (code === 0) return { icon:'☀️', label:'Sereno' };
    if (code <= 2) return { icon:'🌤️', label:'Poco nuvoloso' };
    if (code === 3) return { icon:'☁️', label:'Nuvoloso' };
    if (code >= 45 && code <= 48) return { icon:'🌫️', label:'Nebbia' };
    if (code >= 51 && code <= 67) return { icon:'🌦️', label:'Pioggia leggera' };
    if (code >= 71 && code <= 77) return { icon:'🌨️', label:'Neve' };
    if (code >= 80 && code <= 82) return { icon:'🌧️', label:'Rovesci' };
    if (code >= 95) return { icon:'⛈️', label:'Temporale' };
    return { icon:'🌡️', label:'—' };
}
async function toggleWeatherSetting(){
    const willEnable = !state.weatherEnabled;
    if (willEnable){
        if (!navigator.geolocation){
            showToast('Geolocalizzazione non supportata su questo browser');
            return;
        }
        try {
            const pos = await new Promise((resolve,reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { timeout:10000 }));
            state.weatherCoords = { lat: pos.coords.latitude, lon: pos.coords.longitude };
            await dbSetMeta('weatherLocation', state.weatherCoords);
        } catch(err){
            console.error('Geolocalizzazione negata/fallita', err);
            showToast('Permesso posizione negato: il meteo resta disattivato');
            return;
        }
    }
    state.weatherEnabled = willEnable;
    await dbSetMeta('weatherEnabled', state.weatherEnabled);
    document.getElementById('weatherToggle').classList.toggle('on', state.weatherEnabled);
    state.weatherCache = {};
    refreshWeatherWidget();
}
async function getWeatherForDate(date){
    if (!state.weatherEnabled || !state.weatherCoords) return null;
    const dateKey = formatDateKey(date);
    if (state.weatherCache[dateKey] !== undefined) return state.weatherCache[dateKey];
    const { lat, lon } = state.weatherCoords;
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=weathercode,temperature_2m_max,temperature_2m_min&timezone=auto&past_days=7&forecast_days=16`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Meteo non disponibile');
    const data = await res.json();
    const idx = (data.daily.time || []).indexOf(dateKey);
    let result = null;
    if (idx !== -1){
        const code = data.daily.weathercode[idx];
        result = {
            tempMax: data.daily.temperature_2m_max[idx],
            tempMin: data.daily.temperature_2m_min[idx],
            code,
            isRainy: (code>=51&&code<=67)||(code>=80&&code<=82)||(code>=95)
        };
    }
    state.weatherCache[dateKey] = result;
    return result;
}
async function refreshWeatherWidget(){
    const widget = document.getElementById('weatherWidget');
    if (!state.weatherEnabled || !state.weatherCoords){
        widget.classList.add('hidden');
        return;
    }
    widget.classList.remove('hidden');
    widget.innerHTML = `<span class="w-icon">⏳</span> Meteo in caricamento...`;
    try {
        const weather = await getWeatherForDate(state.selectedDate);
        if (!weather){
            widget.innerHTML = `<span class="w-icon">📅</span> Previsioni non disponibili per questa data`;
            return;
        }
        const info = weatherCodeInfo(weather.code);
        const suggestion = weather.tempMax < 12 ? ' · valuta una giacca' : (weather.isRainy ? ' · porta un ombrello' : '');
        widget.innerHTML = `<span class="w-icon">${info.icon}</span> <span class="w-temp">${Math.round(weather.tempMin)}°/${Math.round(weather.tempMax)}°</span> ${info.label}${suggestion}`;
    } catch(err){
        console.error('Errore meteo', err);
        widget.innerHTML = `<span class="w-icon">📡</span> Meteo non disponibile (offline?)`;
    }
}

// ==================== METEO DESTINAZIONE VIAGGIO ====================
// Il meteo "di casa" sopra usa la posizione attuale, inutile per sapere cosa
// mettere in valigia per un'altra città: qui si usano le coordinate ottenute
// dalla ricerca destinazione (geocoding) invece della geolocalizzazione.
async function getTripWeatherRange(trip){
    if (!trip.destinationCoords) return { unavailable:'no-coords' };
    if (state.tripWeatherCache[trip.id] !== undefined) return state.tripWeatherCache[trip.id];
    const { lat, lon } = trip.destinationCoords;
    try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=weathercode,temperature_2m_max,temperature_2m_min&timezone=auto&past_days=7&forecast_days=16`;
        const res = await fetch(url);
        if (!res.ok) throw new Error('Meteo non disponibile');
        const data = await res.json();
        const times = data.daily.time || [];
        const startIdx = times.indexOf(trip.startDate);
        const endIdx = times.indexOf(trip.endDate);
        if (startIdx === -1 && endIdx === -1){
            const result = { unavailable:'out-of-range' };
            state.tripWeatherCache[trip.id] = result;
            return result;
        }
        const from = Math.max(0, startIdx === -1 ? 0 : startIdx);
        const to = Math.min(times.length-1, endIdx === -1 ? times.length-1 : endIdx);
        let tempMin = Infinity, tempMax = -Infinity, anyRain = false, sampleCode = null;
        for (let i=from; i<=to; i++){
            tempMin = Math.min(tempMin, data.daily.temperature_2m_min[i]);
            tempMax = Math.max(tempMax, data.daily.temperature_2m_max[i]);
            const code = data.daily.weathercode[i];
            if (sampleCode === null) sampleCode = code;
            if ((code>=51&&code<=67)||(code>=80&&code<=82)||(code>=95)){ anyRain = true; sampleCode = code; }
        }
        const result = { tempMin, tempMax, anyRain, code: sampleCode };
        state.tripWeatherCache[trip.id] = result;
        return result;
    } catch(err){
        console.warn('Meteo destinazione non disponibile', err);
        return { unavailable:'error' };
    }
}
async function refreshTripWeatherWidget(trip){
    const widget = document.getElementById('tripWeatherWidget');
    if (!widget) return;
    if (!trip.destinationCoords){
        widget.classList.add('hidden');
        return;
    }
    widget.classList.remove('hidden');
    widget.innerHTML = `<span class="w-icon">⏳</span> Meteo destinazione in caricamento...`;
    const weather = await getTripWeatherRange(trip);
    if (weather.unavailable === 'out-of-range'){
        widget.innerHTML = `<span class="w-icon">📅</span> Previsioni non ancora disponibili, troppo lontane nel tempo`;
        return;
    }
    if (weather.unavailable){
        widget.innerHTML = `<span class="w-icon">📡</span> Meteo destinazione non disponibile`;
        return;
    }
    const info = weatherCodeInfo(weather.code);
    const suggestion = weather.tempMax < 15 ? ' · porta una giacca' : (weather.anyRain ? ' · metti in valigia un ombrello' : '');
    widget.innerHTML = `<span class="w-icon">${info.icon}</span> <span class="w-temp">${Math.round(weather.tempMin)}°/${Math.round(weather.tempMax)}°</span> durante il viaggio${suggestion}`;
}

// ==================== STATISTICHE D'USO ====================
function computeWearCounts(){
    const counts = {};
    Object.values(state.outfits).forEach(items => {
        Object.values(items).forEach(itemId => { counts[itemId] = (counts[itemId]||0)+1; });
    });
    return counts;
}
function openStats(){
    document.getElementById('statsTitle').textContent = 'Statistiche d\'uso';
    const counts = computeWearCounts();
    const withCounts = state.wardrobe.map(i => ({ item:i, count: counts[i.id]||0 }));
    const topWorn = withCounts.filter(x=>x.count>0).sort((a,b)=>b.count-a.count).slice(0,5);
    const neverWorn = withCounts.filter(x=>x.count===0);
    const byCategory = {};
    state.wardrobe.forEach(i => byCategory[i.category] = (byCategory[i.category]||0)+1);
    const maxCatCount = Math.max(1, ...Object.values(byCategory));

    let html = extraStatsHTML() + `<p class="field-label">Più indossati</p>`;
    if (topWorn.length === 0){
        html += `<p style="font-size:12.5px;color:var(--text-3);margin-bottom:16px;">Nessun outfit salvato ancora.</p>`;
    } else {
        html += topWorn.map(({item,count}) => `
            <div class="stats-item-row">
                <img src="${item.segmentedImage||item.image}" alt="${esc(item.name)}">
                <span class="name">${esc(item.name)}</span>
                <span class="count">${count}×</span>
            </div>`).join('');
    }

    html += `<p class="field-label" style="margin-top:18px;">Per categoria</p>`;
    html += CATEGORIES.filter(c => byCategory[c.id]).map(c => `
        <div class="stats-bar-row">
            <div class="stats-bar-label"><span>${c.icon} ${c.name}</span><span>${byCategory[c.id]}</span></div>
            <div class="stats-bar-track"><div class="stats-bar-fill" style="width:${(byCategory[c.id]/maxCatCount)*100}%"></div></div>
        </div>`).join('');

    html += `<p class="field-label" style="margin-top:18px;">Mai indossati (${neverWorn.length})</p>`;
    html += neverWorn.length === 0
        ? `<p style="font-size:12.5px;color:var(--text-3);">Hai indossato tutto almeno una volta, bravo/a!</p>`
        : neverWorn.slice(0,20).map(({item}) => `
            <div class="stats-item-row">
                <img src="${item.segmentedImage||item.image}" alt="${esc(item.name)}">
                <span class="name">${esc(item.name)}</span>
            </div>`).join('');

    document.getElementById('statsContent').innerHTML = html;
    document.getElementById('statsModal').classList.add('active');
}
function closeStats(){ document.getElementById('statsModal').classList.remove('active'); }

// ==================== VALIGIE ====================
function genId(){ return Date.now().toString(36) + Math.random().toString(36).slice(2,8); }
function formatDateIt(dateStr){
    const d = new Date(dateStr + 'T00:00:00');
    return `${d.getDate()} ${MONTHS_IT[d.getMonth()].slice(0,3)}`;
}
function tripProgress(trip){
    const total = trip.packedItemIds.length + trip.extraChecklist.length;
    if (total === 0) return 0;
    const done = trip.checkedItemIds.length + trip.extraChecklist.filter(x=>x.checked).length;
    return Math.round((done/total)*100);
}
function openTrips(){
    switchTab('trips');
    backToTripsList();
}
function closeTrips(){ switchTab('today'); }
function renderTripsList(){
    const container = document.getElementById('tripsListContainer');
    if (state.trips.length === 0){
        container.innerHTML = `<div class="empty-state">
            <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="3.5" y="7.5" width="17" height="12.5" rx="2" stroke="currentColor" stroke-width="1.6"/><path d="M9 7.5V5.8a1.8 1.8 0 0 1 1.8-1.8h2.4A1.8 1.8 0 0 1 15 5.8v1.7" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>
            <p>Nessun viaggio pianificato.<br>Crea una valigia per iniziare.</p>
        </div>`;
        return;
    }
    const sorted = [...state.trips].sort((a,b)=> a.startDate.localeCompare(b.startDate));
    container.innerHTML = sorted.map(trip => `
        <div class="trip-card" onclick="openTripDetail('${trip.id}')">
            <div class="name">${esc(trip.name)}</div>
            <div class="dest">📍 ${esc(trip.destination || 'Destinazione non specificata')} · ${formatDateIt(trip.startDate)} - ${formatDateIt(trip.endDate)}</div>
            <div class="progress-track"><div class="progress-fill" style="width:${tripProgress(trip)}%"></div></div>
            <div class="progress-label">${tripProgress(trip)}% pronto</div>
        </div>`).join('');
}
function openNewTripForm(){
    document.getElementById('tripNameInput').value = '';
    document.getElementById('tripDestinationInput').value = '';
    document.getElementById('tripDestinationCandidates').innerHTML = '';
    document.getElementById('tripStartInput').value = '';
    document.getElementById('tripEndInput').value = '';
    state.tripDestinationCandidates = [];
    state.pendingTripDestinationCoords = null;
    document.getElementById('newTripModal').classList.add('active');
}
function closeNewTripForm(){ document.getElementById('newTripModal').classList.remove('active'); }
let tripGeocodeTimer = null;
function searchTripDestination(query){
    state.pendingTripDestinationCoords = null;
    clearTimeout(tripGeocodeTimer);
    if (query.trim().length < 3){ document.getElementById('tripDestinationCandidates').innerHTML = ''; return; }
    tripGeocodeTimer = setTimeout(async () => {
        try {
            const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query.trim())}&count=5&language=it&format=json`);
            const data = await res.json();
            state.tripDestinationCandidates = data.results || [];
            renderTripDestinationCandidates();
        } catch(err){
            console.warn('Geocoding non disponibile', err);
        }
    }, 400);
}
function renderTripDestinationCandidates(){
    const el = document.getElementById('tripDestinationCandidates');
    el.innerHTML = state.tripDestinationCandidates.map((c,i) => `
        <div class="destination-candidate" onclick="selectTripDestinationCandidate(${i})">📍 ${esc([c.name, c.admin1, c.country].filter(Boolean).join(', '))}</div>`).join('');
}
function selectTripDestinationCandidate(i){
    const c = state.tripDestinationCandidates[i];
    if (!c) return;
    document.getElementById('tripDestinationInput').value = `${c.name}, ${c.country}`;
    state.pendingTripDestinationCoords = { lat: c.latitude, lon: c.longitude };
    document.getElementById('tripDestinationCandidates').innerHTML = '';
}
async function createTrip(){
    const name = document.getElementById('tripNameInput').value.trim();
    const destination = document.getElementById('tripDestinationInput').value.trim();
    const startDate = document.getElementById('tripStartInput').value;
    const endDate = document.getElementById('tripEndInput').value;
    if (!name || !startDate || !endDate){ showToast('Compila almeno nome e date del viaggio'); return; }
    if (startDate > endDate){ showToast('La data di rientro deve essere dopo la partenza'); return; }
    const trip = {
        id: genId(),
        name,
        destination,
        destinationCoords: state.pendingTripDestinationCoords || null,
        startDate,
        endDate,
        packedItemIds: [],
        checkedItemIds: [],
        extraChecklist: [],
        createdAt: new Date().toISOString()
    };
    state.trips.push(trip);
    await dbPut('trips', trip);
    closeNewTripForm();
    renderTripsList();
    openTripDetail(trip.id);
    refreshDepartureBanner();
    initCalendar();
    renderTripDayInfo();
}
async function deleteTrip(tripId){
    if (!confirm('Eliminare questo viaggio e la sua lista valigia?')) return;
    state.trips = state.trips.filter(t => t.id !== tripId);
    await dbDelete('trips', tripId);
    backToTripsList();
    refreshDepartureBanner();
    initCalendar();
    renderTripDayInfo();
}
function openTripDetail(tripId){
    state.activeTripId = tripId;
    document.getElementById('tripsListView').classList.add('hidden');
    document.getElementById('tripDetailView').classList.remove('hidden');
    document.getElementById('tripsScreenTitle').textContent = getActiveTrip().name;
    document.getElementById('tripsHeaderActionBtn').style.visibility = 'hidden';
    renderTripDetail();
}
function backToTripsList(){
    state.activeTripId = null;
    document.getElementById('tripsListView').classList.remove('hidden');
    document.getElementById('tripDetailView').classList.add('hidden');
    document.getElementById('tripsScreenTitle').textContent = 'Viaggi';
    document.getElementById('tripsHeaderActionBtn').style.visibility = 'visible';
    renderTripsList();
}
function refreshDepartureBanner(){
    const banner = document.getElementById('departureBanner');
    if (!banner) return;
    const todayKey = formatDateKey(new Date());
    const upcoming = state.trips
        .filter(t => t.startDate >= todayKey)
        .sort((a,b) => a.startDate.localeCompare(b.startDate))[0];
    if (!upcoming){ banner.classList.add('hidden'); return; }
    const daysUntil = Math.round((new Date(upcoming.startDate+'T00:00:00') - new Date(todayKey+'T00:00:00')) / 86400000);
    if (daysUntil > 3){ banner.classList.add('hidden'); return; }
    const progress = tripProgress(upcoming);
    const laundryConflicts = upcoming.packedItemIds
        .map(id => state.wardrobe.find(i=>i.id===id))
        .filter(item => item && item.inLaundry).length;
    const dayLabel = daysUntil <= 0 ? 'Parti oggi' : (daysUntil === 1 ? 'Parti domani' : `Parti tra ${daysUntil} giorni`);
    const warnLine = laundryConflicts > 0
        ? `⚠️ ${laundryConflicts} capo/i scelto/i per il viaggio è/sono ancora in lavanderia`
        : `Valigia pronta al ${progress}%`;
    banner.innerHTML = `<span class="icon">🧳</span><div class="text">${dayLabel} per ${esc(upcoming.destination || upcoming.name)}<small>${warnLine}</small></div>`;
    banner.onclick = () => { openTrips(); openTripDetail(upcoming.id); };
    banner.classList.remove('hidden');
}
function getActiveTrip(){ return state.trips.find(t => t.id === state.activeTripId); }
async function persistActiveTrip(){
    const trip = getActiveTrip();
    if (trip) await dbPut('trips', trip);
}
function renderTripDetail(){
    const trip = getActiveTrip();
    if (!trip){ backToTripsList(); return; }
    const packedItems = trip.packedItemIds.map(id => state.wardrobe.find(i=>i.id===id)).filter(Boolean);
    const availableItems = state.wardrobe.filter(i => !trip.packedItemIds.includes(i.id));

    let html = `
        <div class="trip-detail-header">
            <p class="dest">📍 ${esc(trip.destination || 'Destinazione non specificata')}</p>
            <p class="dates">${formatDateIt(trip.startDate)} → ${formatDateIt(trip.endDate)}</p>
        </div>
        <div id="tripWeatherWidget" class="weather-widget hidden"></div>
        <button class="btn-surprise" onclick="suggestCapsuleForTrip('${trip.id}')">
            <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
            Riempi valigia smart
        </button>
        <div class="detail-actions" style="margin-top:0;">
            <button class="btn-ghost-outline" onclick="shareTripImage('${trip.id}')">🖼️ Esporta lista</button>
            <button class="btn-danger-outline" onclick="deleteTrip('${trip.id}')">🗑 Elimina viaggio</button>
        </div>

        <p class="field-label" style="margin-top:18px;">Capi da portare (${packedItems.length})</p>
        <div id="tripPackedList">${packedItems.length === 0 ? '<p style="font-size:12.5px;color:var(--text-3);margin-bottom:10px;">Nessun capo aggiunto ancora.</p>' : packedItems.map(item => `
            <div class="pack-item-row">
                <div class="pack-checkbox ${trip.checkedItemIds.includes(item.id)?'checked':''}" onclick="toggleTripItemChecked('${item.id}')">${trip.checkedItemIds.includes(item.id)?'✓':''}</div>
                <img src="${item.segmentedImage||item.image}" alt="${esc(item.name)}">
                <span class="name">${esc(item.name)}${item.inLaundry?' · 🧺 in lavanderia':''}</span>
                <button class="pack-item-remove" onclick="removeItemFromTrip('${item.id}')" aria-label="Rimuovi">
                    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
                </button>
            </div>`).join('')}
        </div>
        <button class="btn-outline" style="width:100%; margin:10px 0 18px;" onclick="toggleTripItemPicker()">+ Aggiungi capi dall'armadio</button>
        <div id="tripItemPicker" class="hidden" style="max-height:260px; overflow-y:auto; background:var(--surface-2); border-radius:var(--radius-md); padding:8px; margin-bottom:18px;">
            ${availableItems.length === 0 ? '<p style="font-size:12px;color:var(--text-3);padding:8px;">Tutti i capi sono già in valigia.</p>' : availableItems.map(item => `
                <div class="pack-item-row">
                    <img src="${item.segmentedImage||item.image}" alt="${esc(item.name)}">
                    <span class="name">${esc(item.name)}</span>
                    <button class="btn-outline" style="flex:0 0 auto; padding:7px 12px;" onclick="addItemToTrip('${item.id}')">+</button>
                </div>`).join('')}
        </div>

        <p class="field-label">Altro da portare</p>
        <div class="tag-input-row">
            <input class="text-input" id="tripExtraInput" placeholder="Es. Passaporto, caricabatterie..." style="margin-bottom:0;" onkeydown="if(event.key==='Enter'){event.preventDefault(); addExtraChecklistItem();}">
            <button class="btn-outline" type="button" onclick="addExtraChecklistItem()" style="flex:0 0 auto; padding:12px 16px;">+</button>
        </div>
        <div id="tripExtraList" style="margin-top:8px;">${trip.extraChecklist.map(x => `
            <div class="extra-checklist-row">
                <div class="pack-checkbox ${x.checked?'checked':''}" onclick="toggleExtraChecklistItem('${x.id}')">${x.checked?'✓':''}</div>
                <span class="text ${x.checked?'checked':''}">${esc(x.text)}</span>
                <button class="pack-item-remove" onclick="removeExtraChecklistItem('${x.id}')" aria-label="Rimuovi">
                    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
                </button>
            </div>`).join('')}
        </div>
        <button class="sheet-close" style="margin-top:18px;" onclick="backToTripsList()">← Torna alle valigie</button>
    `;
    document.getElementById('tripDetailContent').innerHTML = html;
    refreshTripWeatherWidget(trip);
}
function toggleTripItemPicker(){
    document.getElementById('tripItemPicker').classList.toggle('hidden');
}
async function addItemToTrip(itemId){
    const trip = getActiveTrip();
    if (!trip || trip.packedItemIds.includes(itemId)) return;
    trip.packedItemIds.push(itemId);
    await persistActiveTrip();
    renderTripDetail();
    document.getElementById('tripItemPicker').classList.remove('hidden');
    refreshDepartureBanner();
}
async function removeItemFromTrip(itemId){
    const trip = getActiveTrip();
    if (!trip) return;
    trip.packedItemIds = trip.packedItemIds.filter(id => id !== itemId);
    trip.checkedItemIds = trip.checkedItemIds.filter(id => id !== itemId);
    await persistActiveTrip();
    renderTripDetail();
    refreshDepartureBanner();
}
async function toggleTripItemChecked(itemId){
    const trip = getActiveTrip();
    if (!trip) return;
    const idx = trip.checkedItemIds.indexOf(itemId);
    if (idx === -1) trip.checkedItemIds.push(itemId); else trip.checkedItemIds.splice(idx,1);
    await persistActiveTrip();
    renderTripDetail();
    refreshDepartureBanner();
}
async function addExtraChecklistItem(){
    const input = document.getElementById('tripExtraInput');
    const text = input.value.trim();
    if (!text) return;
    const trip = getActiveTrip();
    if (!trip) return;
    trip.extraChecklist.push({ id: genId(), text, checked:false });
    await persistActiveTrip();
    input.value = '';
    renderTripDetail();
}
async function toggleExtraChecklistItem(entryId){
    const trip = getActiveTrip();
    if (!trip) return;
    const entry = trip.extraChecklist.find(x => x.id === entryId);
    if (entry) entry.checked = !entry.checked;
    await persistActiveTrip();
    renderTripDetail();
}
async function removeExtraChecklistItem(entryId){
    const trip = getActiveTrip();
    if (!trip) return;
    trip.extraChecklist = trip.extraChecklist.filter(x => x.id !== entryId);
    await persistActiveTrip();
    renderTripDetail();
}

// Capsule wardrobe: invece di un outfit completo per ogni giorno, sceglie un
// piccolo set di capi combinabili tra loro (meno capi, più combinazioni),
// riusando gli stessi helper di "Sorprendimi" (slot, stagione, preferiti, lavanderia).
function pickDistinctWeighted(candidates, n){
    const pool = [...candidates];
    const picked = [];
    while (picked.length < n && pool.length > 0){
        const item = pickWeighted(pool);
        if (!item) break;
        picked.push(item);
        pool.splice(pool.indexOf(item), 1);
    }
    return picked;
}
async function suggestCapsuleForTrip(tripId){
    const trip = state.trips.find(t => t.id === tripId);
    if (!trip) return;
    const start = new Date(trip.startDate + 'T00:00:00');
    const end = new Date(trip.endDate + 'T00:00:00');
    const days = Math.max(1, Math.round((end - start) / 86400000) + 1);
    const season = getSeasonForDate(start);
    let isCold = false, isRainy = false;
    if (trip.destinationCoords){
        const w = await getTripWeatherRange(trip);
        if (!w.unavailable){ isCold = w.tempMax < 15; isRainy = w.anyRain; }
    }
    const excludeIds = new Set(trip.packedItemIds);
    const availableFor = (categories) => candidatesForSlot(categories, season).filter(i => !excludeIds.has(i.id));

    const numTops = Math.min(days, Math.max(2, Math.ceil(days*0.6)), 7);
    const numBottoms = Math.min(Math.max(1, Math.ceil(days/2)), 4);
    const numShoes = 2;
    const numDresses = availableFor(OUTFIT_SLOTS.dress).length > 0 ? Math.min(2, Math.ceil(days/3)) : 0;
    const numJackets = (isCold || isRainy) ? 1 : 0;
    const numAccessories = Math.min(2, Math.ceil(days/4));

    const picks = [
        ...pickDistinctWeighted(availableFor(OUTFIT_SLOTS.top), numTops),
        ...pickDistinctWeighted(availableFor(OUTFIT_SLOTS.bottom), numBottoms),
        ...pickDistinctWeighted(availableFor(OUTFIT_SLOTS.shoes), numShoes),
        ...pickDistinctWeighted(availableFor(OUTFIT_SLOTS.dress), numDresses),
        ...pickDistinctWeighted(availableFor(OUTFIT_SLOTS.jacket), numJackets),
        ...pickDistinctWeighted(availableFor(OUTFIT_SLOTS.accessory), numAccessories)
    ];

    if (picks.length === 0){
        showToast('Non ho trovato abbastanza capi disponibili (esclusi quelli in lavanderia)');
        return;
    }
    picks.forEach(item => { if (!trip.packedItemIds.includes(item.id)) trip.packedItemIds.push(item.id); });
    await dbPut('trips', trip);
    renderTripDetail();
    refreshDepartureBanner();
    showToast(`Aggiunti ${picks.length} capi per ${days} giorni di viaggio ✨`);
}

// Esportazione lista valigia: riusa i colori/helper canvas già definiti per
// la condivisione dell'outfit (SHARE_COLORS, loadImageAsync, roundRectPath).
async function buildTripCanvas(trip){
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const packedItems = trip.packedItemIds.map(id => state.wardrobe.find(i=>i.id===id)).filter(Boolean);
    const rows = packedItems.length + trip.extraChecklist.length;
    if (rows === 0) return null;

    const width = 640, padding = 40, headerH = 130, rowH = 56;
    const height = headerH + rows*rowH + padding;
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = SHARE_COLORS.bg;
    ctx.fillRect(0,0,width,height);
    ctx.fillStyle = SHARE_COLORS.ink;
    ctx.font = '700 28px Inter, sans-serif';
    ctx.fillText(trip.name, padding, 48);
    ctx.fillStyle = SHARE_COLORS.textSoft;
    ctx.font = '600 15px Inter, sans-serif';
    ctx.fillText(`📍 ${trip.destination||'—'}  ·  ${formatDateIt(trip.startDate)} - ${formatDateIt(trip.endDate)}`, padding, 74);
    ctx.font = '600 13px Inter, sans-serif';
    ctx.fillText('My Daily Closet', padding, 98);

    const images = await Promise.all(packedItems.map(i => loadImageAsync(i.segmentedImage||i.image)));
    const drawCheckRow = (y, label, checked, img) => {
        ctx.fillStyle = SHARE_COLORS.card;
        roundRectPath(ctx, padding, y, width-padding*2, rowH-10, 14);
        ctx.fill();
        let textX = padding+18;
        if (img && img.width){
            const size = rowH-22;
            const scale = Math.min(size/img.width, size/img.height);
            const w = img.width*scale, h = img.height*scale;
            ctx.drawImage(img, padding+12 + (size-w)/2, y+5 + (size-h)/2, w, h);
            textX = padding+12+size+14;
        }
        ctx.fillStyle = SHARE_COLORS.ink;
        ctx.font = '600 15px Inter, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(label, textX, y+(rowH-10)/2+5);
        ctx.font = '700 18px Inter, sans-serif';
        ctx.fillStyle = checked ? '#5E9B6B' : SHARE_COLORS.border;
        ctx.textAlign = 'right';
        ctx.fillText(checked ? '✓' : '○', width-padding-16, y+(rowH-10)/2+6);
        ctx.textAlign = 'left';
    };
    let y = headerH;
    packedItems.forEach((item, i) => { drawCheckRow(y, item.name, trip.checkedItemIds.includes(item.id), images[i]); y += rowH; });
    trip.extraChecklist.forEach(entry => { drawCheckRow(y, entry.text, entry.checked, null); y += rowH; });

    return canvas;
}
async function shareTripImage(tripId){
    const trip = state.trips.find(t => t.id === tripId);
    if (!trip) return;
    const canvas = await buildTripCanvas(trip);
    if (!canvas){ showToast('Aggiungi almeno un capo o una voce alla lista prima di esportare'); return; }
    const filename = `valigia-${trip.name.replace(/\s+/g,'-').toLowerCase()}.png`;
    canvas.toBlob(async (blob) => {
        if (!blob){ showToast('Errore nella generazione dell\'immagine'); return; }
        const file = new File([blob], filename, { type:'image/png' });
        const viaApp = await nativeShare(file, trip.name, 'La mia lista valigia');
        if (viaApp) return;
        if (navigator.canShare && navigator.canShare({ files:[file] })){
            try {
                await navigator.share({ files:[file], title: trip.name, text:'La mia lista valigia' });
                return;
            } catch(err){
                if (err && err.name === 'AbortError') return;
                console.warn('Condivisione non riuscita, scarico il file', err);
            }
        }
        downloadCanvasAsPng(canvas, filename);
        showToast('Lista valigia scaricata');
    }, 'image/png');
}

// ==================== WISHLIST (capi da comprare) ====================
function openWishlist(){
    document.getElementById('wishlistScreen').classList.add('active');
    renderWishlistList();
}
function closeWishlist(){ document.getElementById('wishlistScreen').classList.remove('active'); }
function renderWishlistList(){
    const container = document.getElementById('wishlistListContainer');
    if (state.wishlist.length === 0){
        container.innerHTML = `<div class="empty-state">
            <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 20.5s-7.5-4.6-9.8-9C.7 8.2 2 4.8 5.2 4.1c2-.4 3.9.5 5 2.1 1-1.6 3-2.5 4.9-2.1 3.2.7 4.6 4.1 3.1 7.4-2.3 4.4-6.2 9-6.2 9Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>
            <p>Nessun desiderio ancora.<br>Salva qui i capi che vorresti comprare.</p>
        </div>`;
        return;
    }
    container.innerHTML = state.wishlist.map(item => `
        <div class="wishlist-card">
            ${item.image ? `<img src="${item.image}" alt="${esc(item.name)}">` : ''}
            <div class="info">
                <div class="name">${esc(item.name)}</div>
                ${item.note ? `<div class="note">${esc(item.note)}</div>` : ''}
                ${item.price!==null ? `<div class="price">€ ${Number(item.price).toFixed(2)}</div>` : ''}
            </div>
            <div class="actions">
                <button class="btn-outline" onclick="convertWishlistToWardrobe('${item.id}')">Ho comprato</button>
                <button class="btn-danger-outline" onclick="deleteWishlistItem('${item.id}')">Elimina</button>
            </div>
        </div>`).join('');
}
function openNewWishlistForm(){
    document.getElementById('wishlistNameInput').value = '';
    document.getElementById('wishlistNoteInput').value = '';
    document.getElementById('wishlistPriceInput').value = '';
    document.getElementById('wishlistPreviewImg').style.display = 'none';
    document.getElementById('wishlistPreviewPlaceholder').style.display = 'block';
    state.currentWishlistImage = null;
    document.getElementById('newWishlistModal').classList.add('active');
}
function closeNewWishlistForm(){ document.getElementById('newWishlistModal').classList.remove('active'); }
function handleWishlistFileSelect(event){
    const file = event.target.files[0];
    event.target.value = '';
    if (!file || !file.type || !file.type.startsWith('image/')){ showToast('Seleziona un\'immagine valida'); return; }
    const reader = new FileReader();
    reader.onload = async e => {
        const resized = await downscaleImage(e.target.result, 800);
        state.currentWishlistImage = resized;
        document.getElementById('wishlistPreviewImg').src = resized;
        document.getElementById('wishlistPreviewImg').style.display = 'block';
        document.getElementById('wishlistPreviewPlaceholder').style.display = 'none';
    };
    reader.onerror = () => showToast('Errore nella lettura del file');
    reader.readAsDataURL(file);
}
async function createWishlistItem(){
    const name = document.getElementById('wishlistNameInput').value.trim();
    if (!name){ showToast('Dai un nome al capo desiderato'); return; }
    const note = document.getElementById('wishlistNoteInput').value.trim();
    const priceRaw = document.getElementById('wishlistPriceInput').value;
    const item = applyWishlistDefaults({
        id: genId(),
        name,
        image: state.currentWishlistImage || '',
        note,
        price: priceRaw ? parseFloat(priceRaw) : null,
        category: null,
        createdAt: new Date().toISOString()
    });
    state.wishlist.push(item);
    await dbPut('wishlist', item);
    closeNewWishlistForm();
    renderWishlistList();
}
async function deleteWishlistItem(id){
    if (!confirm('Rimuovere questo capo dalla wishlist?')) return;
    state.wishlist = state.wishlist.filter(i => i.id !== id);
    await dbDelete('wishlist', id);
    renderWishlistList();
}
let pendingConvertCategory = null;
function convertWishlistToWardrobe(id){
    state.convertingWishlistId = id;
    pendingConvertCategory = null;
    const chips = document.getElementById('convertCategoryChips');
    chips.innerHTML = CATEGORIES.map(c => `<div class="chip" onclick="selectConvertCategory('${c.id}', this)">${c.icon} ${c.name}</div>`).join('');
    document.getElementById('convertWishlistModal').classList.add('active');
}
function closeConvertWishlistModal(){
    document.getElementById('convertWishlistModal').classList.remove('active');
    state.convertingWishlistId = null;
}
function selectConvertCategory(catId, el){
    pendingConvertCategory = catId;
    document.querySelectorAll('#convertCategoryChips .chip').forEach(c => c.classList.remove('selected'));
    el.classList.add('selected');
}
async function confirmConvertWishlist(){
    if (!pendingConvertCategory){ showToast('Scegli una categoria'); return; }
    const wish = state.wishlist.find(i => i.id === state.convertingWishlistId);
    if (!wish) return;
    const newItem = applyItemDefaults({
        id: genId(),
        category: pendingConvertCategory,
        image: wish.image,
        segmentedImage: wish.image,
        name: wish.name,
        favorite: false,
        createdAt: new Date().toISOString()
    });
    state.wardrobe.push(newItem);
    await dbPut('wardrobe', newItem);
    state.wishlist = state.wishlist.filter(i => i.id !== wish.id);
    await dbDelete('wishlist', wish.id);
    closeConvertWishlistModal();
    renderWishlistList();
    renderCategories();
    showToast('Capo spostato nell\'armadio 🎉');
}


// ==================== IMPORT ====================
function openImport(){
    document.getElementById('importScreen').classList.add('active');
    resetImportForm();
}
function closeImport(){
    document.getElementById('importScreen').classList.remove('active');
    closeCameraModal();
}
function resetImportForm(){
    state.currentImage = null;
    state.studioImage = null;
    state.importMode = 'studio';
    state.importColor = null;
    state.selectedImportCategory = null;
    document.getElementById('uploadPlaceholder').style.display = 'block';
    document.getElementById('uploadedImage').style.display = 'none';
    document.getElementById('uploadedImage').src = '';
    document.getElementById('uploadArea').classList.remove('has-image');
    document.getElementById('studioBar').classList.add('hidden');
    document.getElementById('importNameInput').value = '';
    document.getElementById('saveItemBtn').disabled = true;
    document.querySelectorAll('#categoryChips .chip').forEach(c => c.classList.remove('selected'));
    renderImportColors();
}
function renderImportColors(){
    document.getElementById('importColorRow').innerHTML = COLOR_PALETTE.map(c => `
        <div class="color-swatch ${state.importColor===c.id?'selected':''}" style="background:${c.hex};" role="button" tabindex="0" title="${c.name}" aria-label="${c.name}" onclick="selectImportColor('${c.id}')">${state.importColor===c.id?'<span class="check">✓</span>':''}</div>`).join('');
}
function selectImportColor(colorId){
    state.importColor = state.importColor === colorId ? null : colorId;
    renderImportColors();
}
function updateImportPreview(){
    const useStudio = state.importMode === 'studio' && state.studioImage;
    document.getElementById('uploadedImage').src = useStudio ? state.studioImage : state.currentImage;
    document.getElementById('studioModeCut').classList.toggle('selected', state.importMode === 'studio');
    document.getElementById('studioModeRaw').classList.toggle('selected', state.importMode !== 'studio');
    document.getElementById('retouchBtn').classList.toggle('hidden', !state.studioImage);
    document.getElementById('saveItemBtn').disabled = !state.currentImage || !state.selectedImportCategory;
}
function setImportMode(mode){
    if (mode === 'studio' && !state.studioImage){ selectImportCutout(); return; }
    state.importMode = mode;
    updateImportPreview();
}
function selectImportCategory(categoryId, element){
    state.selectedImportCategory = categoryId;
    document.querySelectorAll('#categoryChips .chip').forEach(c => c.classList.remove('selected'));
    element.classList.add('selected');
    if (state.currentImage) updateImportPreview();
}
async function setUploadedImage(dataUrl){
    const resized = await downscaleImage(dataUrl, 1400);
    state.currentImage = resized;
    state.studioImage = null;
    state.importMode = 'original';
    document.getElementById('uploadedImage').style.display = 'block';
    document.getElementById('uploadPlaceholder').style.display = 'none';
    document.getElementById('studioBar').classList.remove('hidden');
    document.getElementById('uploadArea').classList.add('has-image');
    document.getElementById('studioStatus').textContent = '';
    updateImportPreview();
    await selectImportCutout();
}
// Ritaglio già pronto (incollato): niente analisi, si usa subito.
async function useReadyCutout(cut){
    if (!state.currentImage) state.currentImage = cut;
    state.studioImage = cut;
    state.importMode = 'studio';
    document.getElementById('uploadedImage').style.display = 'block';
    document.getElementById('uploadPlaceholder').style.display = 'none';
    document.getElementById('studioBar').classList.remove('hidden');
    document.getElementById('uploadArea').classList.add('has-image');
    document.getElementById('studioStatus').textContent = 'Ritaglio incollato. I dettagli del capo sono quelli della tua foto.';
    const color = await Studio.dominantColor(cut, COLOR_PALETTE);
    if (!state.importColor){ state.importColor = color; renderImportColors(); }
    updateImportPreview();
}
function blobToDataUrl(blob){
    return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = () => reject(r.error);
        r.readAsDataURL(blob);
    });
}
async function acceptPastedImage(blob){
    const dataUrl = await blobToDataUrl(blob);
    const cut = await Studio.normalizeCutout(dataUrl);
    if (cut){ await useReadyCutout(cut); showToast('Ritaglio incollato ✓'); }
    else { await setUploadedImage(dataUrl); }    // foto normale: segue il flusso di sempre
}
async function pasteCutout(){
    try {
        const items = await navigator.clipboard.read();
        for (const it of items){
            const type = it.types.find(t => t.startsWith('image/'));
            if (type){ await acceptPastedImage(await it.getType(type)); return; }
        }
        showToast('Negli appunti non c\'è nessuna immagine. Nelle Foto tieni premuto sul capo e tocca Copia.');
    } catch(err){
        console.warn('Incolla non riuscito', err);
        showToast('Non riesco a leggere gli appunti: tieni premuto sul capo nelle Foto, tocca Copia, poi riprova');
    }
}
document.addEventListener('paste', e => {
    if (!document.getElementById('importScreen').classList.contains('active')) return;
    const file = Array.from((e.clipboardData && e.clipboardData.files) || []).find(f => f.type.startsWith('image/'));
    if (file){ e.preventDefault(); acceptPastedImage(file).catch(() => showToast('Immagine non leggibile')); }
});
async function selectImportCutout(){
    const source = state.currentImage;
    if (!source) return;
    if (Studio.level() === 'off' && !Studio.hasNative()){
        // niente analisi automatica qui: foto originale, oppure ritaglio incollato
        state.importMode = state.studioImage ? 'studio' : 'original';
        document.getElementById('studioStatus').textContent = 'Per ritagliare il capo: nelle Foto tieni premuto sul capo, tocca Copia, poi qui «Incolla ritaglio». Nell\'app per iPhone e Android il ritaglio è automatico.';
        updateImportPreview();
        return;
    }
    const cut = await openSelector(source);
    if (state.currentImage !== source) return;   // nel frattempo è stata scelta un'altra foto
    const status = document.getElementById('studioStatus');
    if (cut){
        state.studioImage = cut;
        state.importMode = 'studio';
        status.textContent = 'Fatto. I dettagli del capo sono quelli della tua foto.';
        const color = await Studio.dominantColor(cut, COLOR_PALETTE);
        if (!state.importColor){ state.importColor = color; renderImportColors(); }
    } else if (!state.studioImage){
        state.importMode = 'original';
        status.textContent = 'Uso la foto originale. Puoi ritagliare il capo quando vuoi.';
    }
    updateImportPreview();
}
function downscaleImage(dataUrl, maxDim){
    return new Promise(resolve => {
        const img = new Image();
        img.onload = () => {
            let { width, height } = img;
            if (Math.max(width, height) <= maxDim){ resolve(dataUrl); return; }
            const scale = maxDim / Math.max(width, height);
            width = Math.round(width * scale);
            height = Math.round(height * scale);
            const canvas = document.createElement('canvas');
            canvas.width = width; canvas.height = height;
            canvas.getContext('2d').drawImage(img, 0, 0, width, height);
            resolve(canvas.toDataURL('image/jpeg', 0.9));
        };
        img.onerror = () => resolve(dataUrl);
        img.src = dataUrl;
    });
}

function handleFileSelect(event){
    const file = event.target.files[0];
    if (!file) return;
    readFileAsImage(file);
    event.target.value = '';
}
const MAX_UPLOAD_MB = 20;
function readFileAsImage(file){
    if (!file.type || !file.type.startsWith('image/')){ showToast('Seleziona un file immagine valido (jpg, png...)'); return; }
    if (file.size > MAX_UPLOAD_MB * 1024 * 1024){ showToast(`Immagine troppo pesante (max ${MAX_UPLOAD_MB}MB)`); return; }
    const reader = new FileReader();
    reader.onload = e => setUploadedImage(e.target.result);
    reader.onerror = () => showToast('Errore nella lettura del file, riprova');
    reader.readAsDataURL(file);
}
function setupDragAndDrop(){
    const area = document.getElementById('uploadArea');
    ['dragenter','dragover'].forEach(evt => area.addEventListener(evt, e => {
        e.preventDefault(); area.classList.add('dragover');
    }));
    ['dragleave','drop'].forEach(evt => area.addEventListener(evt, e => {
        e.preventDefault(); area.classList.remove('dragover');
    }));
    area.addEventListener('drop', e => {
        const file = e.dataTransfer.files && e.dataTransfer.files[0];
        if (file) readFileAsImage(file);
    });
}

// ==================== CAMERA ====================
async function openCamera(){
    document.getElementById('cameraError').classList.remove('active');
    document.getElementById('cameraModal').classList.add('active');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){ showCameraError(); return; }
    try {
        cameraStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: currentFacingMode, width:{ideal:1280}, height:{ideal:1280} }, audio:false
        });
        document.getElementById('cameraVideo').srcObject = cameraStream;
    } catch(err){ console.error('Camera error:', err); showCameraError(); }
}
function showCameraError(){ document.getElementById('cameraError').classList.add('active'); }
function closeCameraModal(){
    if (cameraStream){ cameraStream.getTracks().forEach(t=>t.stop()); cameraStream = null; }
    document.getElementById('cameraModal').classList.remove('active');
    document.getElementById('cameraError').classList.remove('active');
}
async function switchCamera(){
    currentFacingMode = currentFacingMode === 'environment' ? 'user' : 'environment';
    if (cameraStream) cameraStream.getTracks().forEach(t=>t.stop());
    try {
        cameraStream = await navigator.mediaDevices.getUserMedia({ video:{ facingMode: currentFacingMode }, audio:false });
        document.getElementById('cameraVideo').srcObject = cameraStream;
    } catch(err){ console.error(err); showToast('Impossibile cambiare fotocamera'); }
}
function capturePhoto(){
    const video = document.getElementById('cameraVideo');
    if (!video.videoWidth){ showToast('Fotocamera non ancora pronta, riprova'); return; }
    const canvas = document.getElementById('cameraCanvas');
    canvas.width = video.videoWidth; canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
    setUploadedImage(canvas.toDataURL('image/jpeg',0.9));
    closeCameraModal();
}

// ==================== SAVE CLOTHING ITEM ====================
async function saveClothingItem(){
    if (!state.currentImage || !state.selectedImportCategory){ showToast('Seleziona immagine e categoria'); return; }
    const saveBtn = document.getElementById('saveItemBtn');
    saveBtn.disabled = true;
    const category = CATEGORIES.find(c => c.id === state.selectedImportCategory);
    const color = COLOR_PALETTE.find(c => c.id === state.importColor);
    const customName = document.getElementById('importNameInput').value.trim();
    const item = applyItemDefaults({
        id: genId(),
        category: category.id,
        image: state.currentImage,
        segmentedImage: (state.importMode === 'studio' && state.studioImage) || state.currentImage,
        name: customName || [category.name, color && color.name].filter(Boolean).join(' · '),
        color: state.importColor,
        createdAt: new Date().toISOString()
    });
    try {
        await dbPut('wardrobe', item);
        state.wardrobe.push(item);
        closeImport();
        renderCategories();
        renderOutfitList();
        renderMe();
        showToast('Capo aggiunto all\'armadio');
    } catch(error){
        console.error('Errore salvataggio capo', error);
        saveBtn.disabled = false;
        showToast('Errore nel salvataggio del capo');
    }
}

// ==================== CONDIVISIONE (collage canvas + Web Share API) ====================
const SHARE_COLORS = { bg:'#FAF6F4', card:'#FFFFFF', ink:'#2A1C2B', textSoft:'#6E5B6D', border:'#EEE2E0' };
function loadImageAsync(src){
    return new Promise((resolve) => {
        if (!src){ resolve(null); return; }
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
    });
}
function roundRectPath(ctx, x, y, w, h, r){
    ctx.beginPath();
    ctx.moveTo(x+r,y);
    ctx.arcTo(x+w,y,x+w,y+h,r);
    ctx.arcTo(x+w,y+h,x,y+h,r);
    ctx.arcTo(x,y+h,x,y,r);
    ctx.arcTo(x,y,x+w,y,r);
    ctx.closePath();
}
// L'immagine condivisa riproduce la disposizione della tavola.
async function buildOutfitCanvas(){
    const pieces = boardPieces().sort((a,b) => a.z - b.z);
    if (!pieces.length) return null;
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const canvas = document.createElement('canvas');
    canvas.width = 1080; canvas.height = 1440;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = SHARE_COLORS.bg;
    ctx.fillRect(0, 0, 1080, 1440);
    ctx.fillStyle = SHARE_COLORS.ink;
    ctx.font = '72px "Instrument Serif", serif';
    ctx.fillText('My Daily Closet', 90, 120);
    ctx.fillStyle = SHARE_COLORS.textSoft;
    ctx.font = '600 28px Inter, sans-serif';
    ctx.fillText(`${state.selectedDate.getDate()} ${MONTHS_IT[state.selectedDate.getMonth()]} ${state.selectedDate.getFullYear()}`, 90, 168);

    const box = { x:90, y:220, w:900, h:1125 };
    ctx.fillStyle = SHARE_COLORS.card;
    roundRectPath(ctx, box.x, box.y, box.w, box.h, 48);
    ctx.fill();
    const images = await Promise.all(pieces.map(p => loadImageAsync(p.item.segmentedImage || p.item.image)));
    pieces.forEach((p, i) => {
        const img = images[i];
        if (!img || !img.width) return;
        const side = p.w/100 * box.w;
        const scale = Math.min(side/img.width, side/img.height);
        const w = img.width*scale, h = img.height*scale;
        ctx.save();
        ctx.shadowColor = 'rgba(40,20,35,.25)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 18;
        ctx.drawImage(img, box.x + p.x/100*box.w - w/2, box.y + p.y/100*box.h - h/2, w, h);
        ctx.restore();
    });
    return canvas;
}
function downloadCanvasAsPng(canvas, filename){
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
}
async function shareOutfitImage(){
    const canvas = await buildOutfitCanvas();
    if (!canvas){ showToast('Seleziona almeno un capo per condividere il look'); return; }
    const filename = `outfit-${formatDateKey(state.selectedDate)}.png`;
    canvas.toBlob(async (blob) => {
        if (!blob){ showToast('Errore nella generazione dell\'immagine'); return; }
        const file = new File([blob], filename, { type:'image/png' });
        const viaApp = await nativeShare(file, 'My Daily Closet', 'Il mio outfit di oggi');
        if (viaApp) return;
        if (navigator.canShare && navigator.canShare({ files:[file] })){
            try {
                await navigator.share({ files:[file], title:'My Daily Closet', text:'Il mio outfit di oggi' });
                return;
            } catch(err){
                if (err && err.name === 'AbortError') return;
                console.warn('Condivisione non riuscita, scarico il file', err);
            }
        }
        downloadCanvasAsPng(canvas, filename);
        showToast('Immagine del look scaricata');
    }, 'image/png');
}

// ==================== SETTINGS ====================
function openSettings(){ switchTab('me'); }

function backupPayload(){
    return {
        exportedAt: new Date().toISOString(),
        version: 3,
        wardrobe: state.wardrobe,
        outfits: state.outfits,
        layouts: state.layouts,
        trips: state.trips,
        wishlist: state.wishlist
    };
}
async function exportBackup(){
    if (await deliverBackup(JSON.stringify(backupPayload()), `my-daily-closet-backup-${formatDateKey(new Date())}.json`)){
        await markBackupDone();
        showToast('Backup esportato');
    }
}
function importBackup(event){
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async e => {
        try {
            let data = JSON.parse(e.target.result);
            if (data.mdcEnc){
                const pass = prompt('Password del backup:');
                if (pass === null) return;
                try { data = await decryptBackup(data, pass); }
                catch(_){ showToast('Password errata o file danneggiato'); return; }
            }
            if (!Array.isArray(data.wardrobe) || typeof data.outfits !== 'object') throw new Error('Formato non valido');
            await dbClear('wardrobe');
            await dbClear('outfits');
            await dbClear('trips');
            await dbClear('wishlist');
            for (const item of data.wardrobe) await dbPut('wardrobe', applyItemDefaults(item));
            const layouts = data.layouts || {};
            for (const [date, items] of Object.entries(data.outfits)){
                if (isDateKey(date)) await dbPut('outfits', { date, items: cleanOutfit(items), layout: layouts[date] });
            }
            for (const trip of (data.trips||[])) await dbPut('trips', applyTripDefaults(trip));
            for (const item of (data.wishlist||[])) await dbPut('wishlist', applyWishlistDefaults(item));
            await loadData();
            renderCategories();
            initCalendar();
            loadOutfitForDate(state.selectedDate);
            refreshDepartureBanner();
            renderMe();
            showToast('Backup importato con successo');
        } catch(err){
            console.error(err);
            showToast('File di backup non valido');
        }
    };
    reader.readAsText(file);
}
async function resetAllData(){
    if (!confirm('Cancellare definitivamente armadio, look, viaggi e wishlist? L\'operazione non è reversibile.')) return;
    try {
        for (const store of ['wardrobe','outfits','trips','wishlist']) await dbClear(store);
        state.wardrobe = []; state.outfits = {}; state.layouts = {}; state.trips = []; state.wishlist = [];
        state.selectedCategory = null;
        initCalendar();
        loadOutfitForDate(state.selectedDate);
        renderCategories();
        refreshDepartureBanner();
        renderMe();
        showToast('Tutti i dati sono stati cancellati');
    } catch(err){
        console.error('Errore durante la cancellazione dei dati', err);
        showToast('Non è stato possibile cancellare tutti i dati, riprova');
    }
}

// ==================== UTILS ====================
function showToast(message){
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.remove('show'), 3000);
}

// Service worker reale (non da Blob URL): cachea la shell per un vero avvio offline.
// Serve un file sw.js separato perché un service worker registrato da Blob URL
// non ha uno scope stabile sull'origine della pagina e viene rigenerato ad ogni
// caricamento, quindi non può garantire un precache persistente della shell.
// Chiede al sistema di non cancellare i dati dell'armadio quando manca spazio.
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(()=>{});
if ('serviceWorker' in navigator && (location.protocol === 'http:' || location.protocol === 'https:')){
    navigator.serviceWorker.register('sw.js').catch(()=>{});
}

// ==================== PWA INSTALL PROMPT ====================
let deferredInstallPrompt = null;
function setupInstallPrompt(){
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredInstallPrompt = e;
        document.getElementById('installRow').style.display = 'flex';
    });
    window.addEventListener('appinstalled', () => {
        deferredInstallPrompt = null;
        document.getElementById('installRow').style.display = 'none';
    });
}
async function promptInstallApp(){
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    document.getElementById('installRow').style.display = 'none';
}

window.addEventListener('load', init);
