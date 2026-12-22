// Genera gli screenshot per gli store con dati di esempio (le foto dei capi sono disegnate al volo).
// Uso: avvia un server nella cartella del progetto (python3 -m http.server 8123) e lancia: node store/make-screens.js
const { chromium } = require('playwright');
const path = require('path');
const OUT = path.join(__dirname, 'screenshots');

async function seed(page){
  await page.evaluate(async () => {
    const draw = (kind, color) => {
      const c = document.createElement('canvas'); c.width = c.height = 600;
      const x = c.getContext('2d');
      const shade = (base) => { const g = x.createLinearGradient(0,0,0,600); g.addColorStop(0,'rgba(255,255,255,.22)'); g.addColorStop(1,'rgba(0,0,0,.16)'); return g; };
      const fill = (p) => { x.fillStyle = color; x.fill(p); x.fillStyle = shade(); x.fill(p); x.lineWidth = 3; x.strokeStyle = 'rgba(0,0,0,.18)'; x.stroke(p); };
      const P = (d) => new Path2D(d);
      if (kind === 'tee') fill(P('M205 70 Q300 125 395 70 L520 150 L470 235 L410 200 L410 520 L190 520 L190 200 L130 235 L80 150 Z'));
      if (kind === 'sweater') { fill(P('M200 75 Q300 120 400 75 L530 160 L500 440 L430 430 L420 190 L420 530 L180 530 L180 190 L170 430 L100 440 L70 160 Z')); x.fillStyle = 'rgba(0,0,0,.14)'; x.fillRect(180,505,240,25); }
      if (kind === 'jeans') { fill(P('M170 50 L430 50 L450 540 L335 540 L300 190 L265 540 L150 540 Z')); x.fillStyle='rgba(0,0,0,.2)'; x.fillRect(170,50,260,34); }
      if (kind === 'skirt') fill(P('M190 80 L410 80 L500 520 L100 520 Z'));
      if (kind === 'dress') fill(P('M240 50 L275 50 L300 110 L325 50 L360 50 L385 190 L470 540 L130 540 L215 190 Z'));
      if (kind === 'jacket') { fill(P('M190 70 L300 110 L410 70 L535 160 L505 470 L430 460 L430 540 L170 540 L170 460 L95 470 L65 160 Z')); x.strokeStyle='rgba(0,0,0,.3)'; x.lineWidth=4; x.beginPath(); x.moveTo(300,110); x.lineTo(300,540); x.stroke(); }
      if (kind === 'sneaker') { fill(P('M60 380 Q70 250 190 230 L330 330 Q460 340 530 410 L545 470 L60 470 Z')); x.fillStyle='rgba(255,255,255,.9)'; x.fillRect(60,455,485,40); }
      if (kind === 'bag') { fill(P('M130 220 L470 220 L500 520 L100 520 Z')); x.strokeStyle='rgba(0,0,0,.35)'; x.lineWidth=14; x.beginPath(); x.arc(300,200,100,Math.PI,0); x.stroke(); }
      return c.toDataURL('image/png');
    };
    const list = [
      ['tshirts','tee','#F4F1EC','T-shirt bianca','bianco',['estate'],39],
      ['tshirts','tee','#E8B4C4','T-shirt rosa','rosa',['estate'],29],
      ['sweaters','sweater','#C9A27C','Maglione cammello','beige',['inverno'],89],
      ['sweaters','sweater','#7C4B6B','Maglione prugna','viola',['inverno'],79],
      ['jeans','jeans','#5B7FA8','Jeans chiari','azzurro',[],69],
      ['jeans','jeans','#2F3F5C','Jeans scuri','blu',[],79],
      ['skirts','skirt','#2B2530','Gonna nera','nero',[],45],
      ['dresses','dress','#C94F6D','Vestito rosso','rosso',['estate'],95],
      ['jackets','jacket','#8A6A4F','Giacca marrone','marrone',['autunno'],149],
      ['jackets','jacket','#3E4B3A','Giacca verde','verde',['autunno'],129],
      ['sneakers','sneaker','#F4F1EC','Sneakers bianche','bianco',[],85],
      ['accessories','bag','#B5785B','Borsa cuoio','marrone',[],110]
    ];
    await dbClear('wardrobe'); await dbClear('outfits'); await dbClear('trips');
    const ids = {};
    for (const [cat, kind, color, name, col, seasons, price] of list){
      const img = draw(kind, color);
      const item = applyItemDefaults({ id: genId(), category: cat, image: img, segmentedImage: img, name, color: col, seasons, price, tags: [] });
      item.favorite = ['Maglione cammello','Jeans scuri','Sneakers bianche'].includes(name);
      await dbPut('wardrobe', item); ids[name] = item.id;
    }
    const day = (n) => { const d = new Date(); d.setDate(d.getDate()+n); return formatDateKey(d); };
    const look = (n, o) => dbPut('outfits', { date: day(n), items: o, layout: undefined });
    await look(0, { sweaters: ids['Maglione cammello'], jeans: ids['Jeans scuri'], sneakers: ids['Sneakers bianche'], accessories: ids['Borsa cuoio'] });
    await look(-1, { tshirts: ids['T-shirt bianca'], jeans: ids['Jeans chiari'], sneakers: ids['Sneakers bianche'] });
    await look(-2, { dresses: ids['Vestito rosso'], jackets: ids['Giacca marrone'] });
    await look(-3, { sweaters: ids['Maglione prugna'], skirts: ids['Gonna nera'] });
    await look(1, { tshirts: ids['T-shirt rosa'], jeans: ids['Jeans chiari'], sneakers: ids['Sneakers bianche'] });
    await dbPut('trips', applyTripDefaults({ id: genId(), name: 'Weekend a Parigi', destination: 'Parigi', startDate: day(6), endDate: day(9),
      packedItemIds: [ids['Maglione cammello'], ids['Jeans scuri'], ids['Giacca marrone'], ids['Sneakers bianche'], ids['Borsa cuoio']],
      checkedItemIds: [ids['Maglione cammello'], ids['Jeans scuri']], extraChecklist: [{ id: genId(), text: 'Caricabatterie', checked: true }, { id: genId(), text: 'Passaporto', checked: false }] }));
    await dbSetMeta('onboardingCompleted', true);
    await dbSetMeta('lastBackupAt', Date.now());
    await loadData();
  });
}

async function shoot(browser, name, vw, vh, dpr, shots){
  const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: dpr, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto('http://localhost:8123/index.html'); await page.waitForTimeout(900);
  await seed(page);
  await page.reload(); await page.waitForTimeout(900);
  const snap = async (file, action) => { await page.evaluate(action); await page.waitForTimeout(600); await page.screenshot({ path: path.join(OUT, `${name}-${file}.png`) }); };
  await snap('1-oggi', () => { switchTab('today'); window.scrollTo(0,0); });
  await snap('2-armadio', () => { switchTab('wardrobe'); selectCategory(null); window.scrollTo(0,0); });
  await snap('3-viaggi', () => { openTrips(); openTripDetail(state.trips[0].id); });
  await snap('4-statistiche', () => { switchTab('today'); switchTab('me'); openStats(); });
  await snap('5-tu', () => { closeStats(); switchTab('me'); window.scrollTo(0,0); });
  await ctx.close();
}

async function feature(browser, lang){
  const t = lang === 'en'
    ? { h: 'Your wardrobe,<br><i style="color:#CF4F77">in your pocket.</i>', p: 'Snap your clothes, build outfits and pack your suitcase.', f: 'play-feature-graphic-en-1024x500.png' }
    : { h: 'Il tuo armadio,<br><i style="color:#CF4F77">in tasca.</i>', p: 'Ritaglia i capi con una foto, componi i look e prepara la valigia.', f: 'play-feature-graphic-1024x500.png' };
  const page = await browser.newPage({ viewport: { width: 1024, height: 500 }, deviceScaleFactor: 1 });
  await page.goto('http://localhost:8123/index.html'); await page.waitForTimeout(600);
  await page.setContent(`<html><head><link rel="stylesheet" href="http://localhost:8123/styles.css"></head><body style="margin:0;width:1024px;height:500px;overflow:hidden;background:linear-gradient(120deg,#FDE8EF 0%,#F4E9FA 55%,#FAF6F4 100%);position:relative;font-family:Inter,sans-serif">
    <div style="position:absolute;left:70px;top:92px;width:540px">
      <div style="font-size:22px;font-weight:700;letter-spacing:.18em;color:#9C8A9A;margin-bottom:18px">XCLOSET</div>
      <div style="font-family:'Instrument Serif',serif;font-size:74px;line-height:.98;color:#2A1C2B">${t.h}</div>
      <div style="margin-top:22px;font-size:23px;line-height:1.4;color:#6E5B6D">${t.p}</div>
    </div>
    <img src="http://localhost:8123/icon-512.png" style="position:absolute;right:90px;top:90px;width:320px;height:320px;border-radius:72px;box-shadow:0 30px 60px rgba(120,60,90,.25)">
  </body></html>`);
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(OUT, t.f) });
  await page.close();
}

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  await shoot(browser, 'iphone-6.9', 440, 956, 3);     // 1320x2868 (App Store 6,9")
  await shoot(browser, 'android', 432, 864, 2.5);      // 1080x2160 (Google Play)
  await feature(browser, 'it');
  await feature(browser, 'en');
  await browser.close();
})();
