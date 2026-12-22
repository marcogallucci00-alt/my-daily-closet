# Sincronizzazione: FATTA (senza account né login)

**Come funziona per l'utente**: Tu → Sincronizzazione → «Attiva». L'app mostra un codice di 26 caratteri; sull'altro dispositivo basta «Ho già un codice». Nessuna email, nessuna password. Funziona tra web, iPhone e Android.

**Come è fatta**
- `sync.js` nell'app; `server/worker.js` + `server/schema.sql` sul server (Cloudflare Worker + D1, già pubblicato come `mydailycloset-sync` nell'account Cloudflare del proprietario; indirizzo in `sync.js`, costante `URL_BASE`).
- Dal codice (128 bit casuali) si ricavano sul dispositivo: identificativo anonimo, token di accesso e chiave AES-256-GCM. Il server vede solo blocchi cifrati.
- Ogni capo/look/viaggio/desiderio è un record; vince l'ultima modifica per record; le cancellazioni si propagano; le foto grandi si dividono in pezzi. Funziona offline e sincronizza quando torna la rete, all'apertura e dopo ogni modifica.
- Limiti del server: 150 MB per utente, 20.000 utenti, record fino a ~1 MB per pezzo. Piano gratuito Cloudflare: 5 GB di database totale e 100.000 scritture/giorno.
- Aggiornare il server: `cd server`, poi il comando di pubblicazione via API Cloudflare (stesso metodo usato la prima volta: PUT del Worker con il binding D1 `DB`).

**Protezioni del server (v2)**: limite di richieste per utente, date future riportate a oggi (non possono bloccare le modifiche vere), pulizia automatica ogni domenica degli utenti inattivi da 400 giorni, versione consultabile su `/v1/health`. Il limitatore di richieste di Cloudflare è configurato ma non ne ho verificato l'effetto in test: va considerato indicativo.

**Limiti noti**: chi perde il codice e tutti i dispositivi perde i dati online (è il prezzo di nessun login). Se due dispositivi modificano lo stesso record insieme, vince l'ultimo.

---
# Nota storica: altre opzioni valutate

## Già fatto (senza server, senza costi)
- **Backup cifrato** (AES-256, password scelta dall'utente) e **backup normale**: si salvano dal foglio di condivisione in *iCloud Drive / File / Google Drive*. Ripristino da «Importa».
- Promemoria quando l'ultimo backup ha più di 14 giorni.
Per un lancio pubblico è la rete di sicurezza minima, ma resta manuale.

## Sincronizzazione vera tra dispositivi: le opzioni
| Opzione | Pro | Contro |
|---|---|---|
| **Supabase** (consigliata) | piano gratuito (500 MB DB, 1 GB file), login con email/Apple, regole di sicurezza per utente, funziona su web, iOS e Android | serve un account; con tante foto si supera il piano gratuito (~25 $/mese) |
| **Cloudflare** (Workers + D1 + R2) | R2 per le foto costa pochissimo, nessun costo di uscita dati | più codice da scrivere (login incluso) |
| **iCloud (CloudKit)** | gratis, nessun account, nessuna gestione | solo iPhone/iPad/Mac: niente Android né web |

## Progetto consigliato (Supabase)
- **Login**: link via email (senza password) + «Accedi con Apple» (obbligatorio su iOS se si offre un altro accesso social).
- **Dati**: tabella `records(user_id, store, id, json, updated_at, deleted)`; ogni capo/look/viaggio/desiderio è una riga. Regola di sicurezza (RLS): ogni utente vede solo le proprie righe.
- **Foto**: bucket privato `photos/<user_id>/<id>.jpg`; nelle righe resta solo il riferimento. In locale restano come ora.
- **Conflitti**: vince l'ultima modifica per singolo record (`updated_at`); le cancellazioni sono segnate (`deleted`) per propagarsi.
- **Offline first**: l'app continua a lavorare su IndexedDB; un sincronizzatore invia/riceve in background. Gli utenti che non accedono non cambiano nulla.
- **Cifratura opzionale end-to-end**: la stessa cifratura del backup applicata alle righe prima dell'invio, così nemmeno il server vede i dati.
- **Privacy**: aggiornare `privacy.html` e le dichiarazioni degli store (con un account i dati lasciano il dispositivo); serve anche la cancellazione dell'account dall'app (richiesta da Apple).

## Cosa serve da te
1. Scegliere l'opzione (io consiglio Supabase).
2. Creare l'account (o dirmi di farlo su Cloudflare, dove ho già l'accesso in questa sessione) e darmi le chiavi pubbliche del progetto.
3. Decidere se l'accesso è obbligatorio o facoltativo (consigliato: facoltativo).
Stima del lavoro: login + sincronizzazione dei dati e foto, circa una sessione di sviluppo più i test su due dispositivi.
