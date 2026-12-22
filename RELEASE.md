# Pubblicazione: App Store (iPhone) e Google Play (Android)

L'app è una sola (Capacitor): stesso codice per le due piattaforme. Il browser serve solo come ponte finché le app non sono nei negozi.

## Cosa è già pronto
- **iPhone**: icona e schermata di avvio; ritaglio con Apple Vision (iOS 17+, ora è il minimo richiesto); solo verticale; dichiarazione crittografia (`ITSAppUsesNonExemptEncryption`); file `PrivacyInfo.xcprivacy` (nessun tracciamento, nessun dato raccolto).
- **Android**: icone adattive, schermata di avvio, ritaglio con Google ML Kit, solo verticale, permessi dichiarati (internet, notifiche, posizione approssimativa).
- **Server di sincronizzazione**: cifrato, senza account, con limiti per utente e per richiesta, date non falsificabili, pulizia settimanale degli utenti inattivi da oltre 400 giorni.
- **Privacy**: `privacy.html` pubblicata su https://marcogallucci00-alt.github.io/my-daily-closet/privacy.html

## 1. iPhone / App Store
1. Prova sul tuo iPhone come in `MAC.md`.
2. Iscriviti ad **Apple Developer Program** (99 €/anno). Servono documento e pagamento; l'approvazione richiede da poche ore a 2 giorni.
3. In Xcode: Signing & Capabilities → Team = quello a pagamento; **Bundle Identifier definitivo** (non si cambia più).
4. Aumenta **Version** (1.0) e **Build** (1, poi 2, 3… a ogni invio).
5. Menu **Product → Archive** → **Distribute App → App Store Connect → Upload**.
6. Su appstoreconnect.apple.com → «App» → «+» crea la scheda: nome, sottotitolo, descrizione, parole chiave, categoria **Stile di vita**, età, screenshot iPhone 6,9" (obbligatori), URL privacy.
7. **Privacy dell'app** (App Privacy): «Non raccogliamo dati» è corretto: la sincronizzazione invia solo dati cifrati sul telefono, illeggibili per noi. Se preferisci la massima prudenza dichiara «Contenuti dell'utente: non collegati all'identità, non usati per tracciamento».
8. Collega la build, **TestFlight** per provarla con altre persone (anche la tua ragazza), poi **Invia per la revisione**.
9. Nota per i revisori (utile): «Nessun account. Il ritaglio dei capi è sul dispositivo. La sincronizzazione è facoltativa (Tu → Sincronizzazione)».
**Rischio revisione (4.2 «app solo sito»)**: l'app ha funzioni native (ritaglio Vision, notifiche, vibrazioni, backup/sync, condivisione) e lavora offline: è un punto a favore.

## 2. Android / Google Play
1. Iscriviti a **Google Play Console** (25 € una tantum; verifica dell'identità).
2. Installa **Android Studio** sul Mac, apri la cartella `android/` (`npx cap open android`).
3. Crea la chiave di firma: **Build → Generate Signed App Bundle → Android App Bundle → Create new** (conserva il file e le password in un posto sicuro, **non si recuperano**; consigliato attivare «Play App Signing»).
4. Aumenta `versionCode` (intero crescente) e `versionName` in `android/app/build.gradle` a ogni invio.
5. In Play Console → **Crea app** → carica il file `.aab` in «Test interni» per provarla.
6. Per un account personale nuovo: **test chiuso con almeno 12 tester per 14 giorni** prima della produzione.
7. Scheda dello store: descrizione, icona 512 (`icon-512.png`), immagine in evidenza 1024×500, screenshot telefono.
8. **Sicurezza dei dati (Data safety)**: «Non raccoglie né condivide dati» (dati cifrati sul dispositivo; sincronizzazione facoltativa). Dichiara il permesso di posizione approssimativa «solo se attivi il meteo».
9. Controlla che `targetSdkVersion` (ora 35, minimo Android 7) sia quello richiesto da Google al momento dell'invio; se la console lo segnala, aggiorna Capacitor/SDK.

## 3. Prima di ogni nuova versione
```
git pull
npm install
npm run sync        # prepara l'app e aggiorna iOS e Android
```
poi aumenta Build / versionCode e ripeti Archive / Bundle.

## 4. Dopo la pubblicazione
- Le versioni web (link GitHub) possono restare come ponte; quando le app sono nei negozi si può mettere nel sito un invito a scaricarle.
- Per sincronizzare i dati dal vecchio link web alla nuova app: sul web Tu → Sincronizzazione → Attiva, poi nell'app «Ho già un codice».
