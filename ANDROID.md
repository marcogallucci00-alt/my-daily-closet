# Provare l'app su un telefono Android

## Il modo più veloce: installare il file APK
1. Sul telefono apri il file `MyDailyCloset-debug.apk` (te lo mando in chat, oppure lo ricompili con i passi sotto).
2. Android chiede di consentire l'installazione da quella app (Chrome/File/Drive): attiva «Consenti da questa fonte», poi **Installa**. Se compare «Play Protect», tocca «Installa comunque» (è normale per un'app non ancora pubblicata).
3. Apri **My Daily Closet**. Il ritaglio dei capi è quello di Google (ML Kit): la prima volta Google Play Services può scaricare il suo modello (serve internet).

## Ricompilare dal Mac
```
git pull && npm install && npm run sync
npx cap open android      # si apre Android Studio
```
In Android Studio: attendi la sincronizzazione di Gradle, collega il telefono (Opzioni sviluppatore → Debug USB) e premi ▶.
Da riga di comando (con Android Studio installato): `cd android && ./gradlew assembleDebug` → il file è in `android/app/build/outputs/apk/debug/`.

## Cosa provare
- Aggiungi un capo con la fotocamera: deve ritagliarsi da solo.
- Tu → Promemoria giornaliero (chiede il permesso notifiche).
- Tu → Sincronizzazione.
- Se qualcosa non va: screenshot e dimmi cosa vedi.

Requisiti: Android 7.0 o più recente (la libreria di ritaglio di Google lo richiede).
