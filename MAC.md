# Guida passo passo: provare l'app sul tuo iPhone dal Mac

Tempo: circa 1 ora la prima volta. Costo: 0 € per provarla sul tuo iPhone (l'abbonamento Apple da 99 €/anno serve solo per pubblicare).

## 1. Installa gli strumenti (una volta sola)
1. **Xcode**: dal Mac, App Store → cerca «Xcode» → Installa (pesa tanto, ~10 GB). Aprilo una volta e accetta la licenza.
2. **Terminale**: Cmd+Spazio → scrivi «Terminale».
3. **Homebrew** (installatore di programmi): incolla il comando che trovi su https://brew.sh e premi Invio.
4. Poi, nel Terminale:
   ```
   brew install node cocoapods git
   ```

## 2. Scarica il progetto
```
git clone https://github.com/marcogallucci00-alt/my-daily-closet.git
cd my-daily-closet
npm install
npm run sync
```
(`npm run sync` prepara l'app e aggiorna il progetto iPhone.)

## 3. Apri in Xcode
```
npx cap open ios
```
In Xcode:
1. A sinistra clicca **App** (icona blu in alto) → scheda **Signing & Capabilities**.
2. **Team**: scegli il tuo Apple ID (Add an Account… se non c'è).
3. **Bundle Identifier**: lascia `com.marcogallucci.xcloset` (se Xcode dice che è già usato, aggiungi un suffisso tuo, es. `com.marcogallucci.xcloset.marco`).

## 4. Prova sul tuo iPhone
1. Collega l'iPhone al Mac con il cavo e sbloccalo («Autorizza questo computer»).
2. iPhone: Impostazioni → Privacy e sicurezza → **Modalità sviluppatore** → attiva e riavvia.
3. In Xcode, in alto, scegli il tuo iPhone come destinazione e premi **▶ (Run)**.
4. La prima volta sull'iPhone: Impostazioni → Generali → VPN e gestione dispositivi → fidati del tuo profilo.

## 5. Cosa controllare (e dirmi)
- Il ritaglio foto: con iPhone iOS 17 o più recente deve essere quasi istantaneo (Apple Vision).
- Il promemoria: Tu → Promemoria giornaliero.
- Sincronizzazione: Tu → Sincronizzazione.
- Se Xcode mostra errori rossi, mandami uno screenshot o il testo.

## 6. Icona
Quando hai l'icona 1024×1024 (PNG quadrata, senza trasparenza): mettila in `assets/icon-only.png` e lancia
```
npx @capacitor/assets generate --iconBackgroundColor '#FAF6F4'
npm run sync
```
Oppure mandamela e lo faccio io.

## 7. Pubblicare sull'App Store (dopo i test)
1. Iscriviti all'**Apple Developer Program** (99 €/anno): https://developer.apple.com/programs
2. In Xcode: menu Product → **Archive** → Distribute App → App Store Connect.
3. Su https://appstoreconnect.apple.com crea la scheda dell'app: nome, descrizione, screenshot, categoria, URL privacy (`https://marcogallucci00-alt.github.io/my-daily-closet/privacy.html`), «Dati raccolti: nessuno» per l'app senza sincronizzazione; con la sincronizzazione indica «dati utente (contenuti), non collegati all'identità, non usati per il tracciamento».
4. Invia in revisione (di solito 1–2 giorni).
