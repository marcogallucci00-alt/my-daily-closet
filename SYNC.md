# Salvataggio online e sincronizzazione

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
