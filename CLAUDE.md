# My Daily Closet: regole del progetto
- Rispondi all'utente in italiano, in modo breve e diretto.
- App vanilla JS senza build: `index.html`, `styles.css`, `app.js`, `studio.js` (ritaglio), `extras.js` (backup, promemoria, statistiche), `sw.js`. Dati in IndexedDB (`DB_VERSION` 3): non cambiare lo schema senza migrazione non distruttiva. Nuovi campi opzionali sugli oggetti vanno bene (es. `price`).
- A ogni modifica di css/js aumenta `?v=` in `index.html` e `sw.js` e `CACHE_NAME` in `sw.js`.
- Ogni push su `main` va online (GitHub Pages) ed è usato su iPhone con dati reali. L'utente ha autorizzato: pubblica sempre dopo una modifica verificata.
- App per gli store: Capacitor (`npm run sync`, vedi `STORE.md`); plugin nativi `SubjectLift` in `ios/App/App/AppDelegate.swift` e `android/.../SubjectLiftPlugin.java` (non compilati in Linux: vanno provati su Mac/Android Studio). `www/` è generata: non modificarla.
- Sincronizzazione senza login: `sync.js` (client) + `server/` (Cloudflare Worker+D1), descritta in `SYNC.md`. Cifrata end-to-end con un codice; non cambiare il formato dei record senza versionarlo.
