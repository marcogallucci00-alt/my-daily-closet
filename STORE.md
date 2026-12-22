# XCloset: dal web agli store

L'app resta una sola base di codice (PWA su GitHub Pages) e viene impacchettata con **Capacitor** per iOS e Android.

## Come funziona
- `npm install` poi `npm run build:www` copia l'app in `www/` e aggiunge il runtime del ritaglio in locale (`www/ort/`): nell'app nativa nessun codice viene scaricato.
- `npm run sync` aggiorna i progetti nativi `ios/` e `android/`.
- Font incluse nell'app (`fonts/`), nessuna richiesta a Google. Resta in rete solo: meteo/città (Open-Meteo, facoltativi) e il modello del ritaglio (circa 40 MB, scaricato al primo uso, verificato con hash).

## Prima di pubblicare (decisioni e lavoro tuoi)
1. **Account sviluppatore**: Apple 99 $/anno; Google Play 25 $ una tantum. Per i conti personali Google nuovi serve un test chiuso con almeno 12 tester per 14 giorni.
2. **Mac con Xcode** per compilare e firmare iOS (`npm run ios`). In alternativa un servizio di build cloud (es. Codemagic, Xcode Cloud). Da Linux non si compila iOS.
3. **Android**: Android Studio (`npm run android`), firma e generazione del pacchetto `.aab`.
4. **Identificativo app**: ora `com.marcogallucci.xcloset` in `capacitor.config.json`. Va scelto prima del primo caricamento e non si cambia più.
5. **Icona 1024x1024** e schermata di avvio: oggi c'è solo l'icona 512 (le icone native sono quelle predefinite di Capacitor). Con un'icona 1024 si generano tutte le misure con `npx @capacitor/assets generate`.
6. **Privacy**: `privacy.html` è pronta; manca l'email di contatto. Va pubblicata su un URL (ora: https://marcogallucci00-alt.github.io/my-daily-closet/privacy.html) e inserita nelle schede store. Dichiarazioni: nessun dato raccolto, nessun tracciamento.
7. **Meteo**: Open-Meteo è gratuito solo per uso non commerciale. Se l'app è gratuita e senza pubblicità va bene, ma va verificata la licenza; per usi commerciali serve un piano a pagamento.
8. **Licenze modello**: SlimSAM e onnxruntime-web sono Apache 2.0 / MIT: citarle in una schermata «Crediti».
9. **Schede store**: screenshot (iPhone 6,9" e 6,5"; telefono Android), descrizione in italiano, categoria Stile di vita, età.

## Rischi tecnici noti
- **Dati**: nell'app nativa i dati stanno in IndexedDB del WebView. Sono più al sicuro che in Safari, ma se l'utente cancella l'app spariscono, e **non c'è sincronizzazione tra dispositivi**. Prima di un lancio pubblico conviene un backup guidato (promemoria) o un salvataggio cloud con account.
- **Memoria iPhone**: il ritaglio (SlimSAM) è pesante; va misurato sui telefoni meno recenti.
- **Revisione Apple (4.2)**: un'app che è solo un sito può essere respinta. Aiutano funzioni native: notifiche locali, condivisione nativa, haptics (plugin Capacitor da aggiungere).
- Il service worker non serve (e non funziona) nell'app nativa: è già escluso dalla build.

## Aggiornamento: ritaglio nativo e funzioni extra
- **Ritaglio gratuito sul dispositivo**: iPhone con Apple Vision (iOS 17+), Android con Google ML Kit. Se non disponibile (iOS vecchio, web) si usa SlimSAM, ora con la memoria rilasciata a ogni foto.
- **Da provare su dispositivo vero** (scritti ma non compilabili in Linux): `SubjectLiftPlugin` iOS (in `AppDelegate.swift`, registrato da `MainViewController`) e Android (`SubjectLiftPlugin.java`, dipendenza ML Kit in `build.gradle`).
- Promemoria giornaliero (notifiche locali), vibrazioni, backup cifrato, prezzi e costo per utilizzo, serie di giorni, crediti e licenze.
- Android 13+: il permesso notifiche è già nel manifest.

## Aggiornamento: Studio più affidabile
- I modelli del ritaglio (SlimSAM, Apache 2.0, 40 MB) sono nel repo in `models/` e serviti dal sito stesso; l'app nativa li include (`npm run build:www`), quindi funziona offline e senza scaricare nulla.
- Ritaglio **automatico** alla scelta della foto (punto al centro, con prove alternative); poi si può correggere toccando.
- Il service worker non copia più modelli e runtime nella cache (su iPhone esauriva memoria e spazio); l'errore reale è mostrato nella schermata dello Studio.

## Aggiornamento: ritaglio pensato per l'app (anti-crash)
- **Ordine dei metodi**: 1) nativo (Apple Vision / ML Kit); 2) modello leggero `silueta` (44 MB, U2-Net, circa 300 MB di RAM); 3) `tiny` (4,5 MB); 4) niente analisi automatica (si usa «Incolla ritaglio» o la foto originale). SlimSAM (pesante) resta solo per il web da computer.
- **Protezione dai crash**: se l'analisi non finisce perché il sistema chiude la pagina per memoria, al riavvio l'app scende da sola al livello successivo e lo ricorda.
- L'app nativa include solo i modelli leggeri (circa 49 MB) e il runtime senza GPU: `npm run sync`.
- Limite noto del modello leggero: può includere l'ombra sotto il capo; con il ritaglio nativo di solito no.
