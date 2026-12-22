# Schede degli store: testi pronti da incollare

Le immagini sono in `store/screenshots/` (rigenerabili con `node store/make-screens.js`).
Prima di incollare: sostituisci `[EMAIL DI SUPPORTO]` con un indirizzo vero (anche uno dedicato, es. creato per l'app).

---
## GOOGLE PLAY

**Titolo (max 30)**: `My Daily Closet`

**Descrizione breve (max 80)**
`Il tuo armadio in tasca: ritaglia i capi con una foto, crea look e valigie.`

**Descrizione completa (max 4000)**
```
My Daily Closet è il tuo armadio virtuale: fotografa i tuoi vestiti, ritagliali con un tocco e componi ogni giorno il look giusto, anche in viaggio.

COSA PUOI FARE
• Aggiungi i capi con la fotocamera: il capo viene ritagliato in automatico e diventa un'icona pulita, pronta da usare.
• Crea e salva i tuoi look sul calendario. Con «Sorprendimi» l'app ti propone un outfit tenendo conto di stagione, colori e meteo.
• Prepara la valigia: crea un viaggio, scegli i capi, spunta la lista e condividila. Con «Riempi valigia smart» l'app ti suggerisce una capsule.
• Tieni d'occhio il tuo armadio: capi più indossati, quelli mai usati, costo per utilizzo e valore totale.
• Filtri e ricerca per categoria, colore, stagione e tag. Lavanderia e preferiti.
• Wishlist dei capi che vorresti comprare.
• Promemoria giornaliero (facoltativo): una notifica per creare il look di oggi.
• Tema chiaro e scuro, in italiano.

LA TUA PRIVACY
• Nessun account e nessuna pubblicità.
• Le foto e i dati restano sul tuo telefono. Il ritaglio dei capi avviene sul dispositivo.
• Sincronizzazione facoltativa tra più dispositivi con un codice personale: i dati sono cifrati prima di lasciare il telefono e non possono essere letti da nessuno, nemmeno da noi.
• Backup cifrato con password, da salvare dove vuoi.

IL METEO
Se lo attivi, l'app usa la tua posizione approssimativa (o la città del viaggio) per consigliarti cosa indossare. Dati meteo: Open-Meteo.com.

Domande o idee? Scrivici: [EMAIL DI SUPPORTO]
```

**Categoria**: Stile di vita · **Tag**: stile di vita, moda
**Email di contatto**: [EMAIL DI SUPPORTO] · **Sito**: https://marcogallucci00-alt.github.io/my-daily-closet/ · **Privacy**: https://marcogallucci00-alt.github.io/my-daily-closet/privacy.html

**Grafica**: icona = `icon-512.png`; immagine in evidenza = `store/screenshots/play-feature-graphic-1024x500.png`; screenshot telefono = `store/screenshots/android-1…5-*.png` (1080×2160).

**Novità della versione 1.0**: `Prima versione: armadio virtuale, look sul calendario, valigie, statistiche, backup e sincronizzazione facoltativa.`

**Sicurezza dei dati (Data safety)**
- L'app raccoglie o condivide dati? **No** (i dati restano sul dispositivo; la sincronizzazione facoltativa invia solo dati cifrati end-to-end che il fornitore non può leggere).
  - Se Google lo richiede comunque per la sincronizzazione, dichiara: *Foto e video / Altri contenuti dell'utente* → raccolti, **non condivisi**, **facoltativi**, usati solo per «funzionalità dell'app», cifrati in transito, l'utente può chiedere la cancellazione (Tu → Sincronizzazione → Elimina i dati online).
- Posizione approssimativa: usata solo se l'utente attiva il meteo; elaborata sul dispositivo e inviata solo a Open-Meteo per le previsioni, non memorizzata.
- Crittografia in transito: **sì**. Cancellazione dei dati: **sì** (dall'app).
**Classificazione dei contenuti**: nessuna violenza, nessun contenuto sensibile → «Per tutti». **Annunci**: no. **Acquisti in-app**: no. **Pubblico**: 13+ (non rivolta ai bambini).
**App news/finanza/salute**: no.

---
## APP STORE (iPhone)

**Nome (max 30)**: `My Daily Closet`
**Sottotitolo (max 30)**: `Armadio virtuale e outfit`
**Testo promozionale (max 170)**: `Fotografa i tuoi capi, ritagliali con un tocco, crea i look sul calendario e prepara la valigia. Tutto sul tuo iPhone, senza account.`
**Parole chiave (max 100)**: `armadio,outfit,look,vestiti,moda,valigia,viaggio,guardaroba,stile,abbigliamento,capsule,calendario`
**Descrizione**: usa lo stesso testo completo di Google Play (sezione sopra).
**Categoria primaria**: Stile di vita · **Secondaria**: Produttività (facoltativa)
**URL supporto**: https://marcogallucci00-alt.github.io/my-daily-closet/ · **Privacy**: https://marcogallucci00-alt.github.io/my-daily-closet/privacy.html
**Screenshot** iPhone 6,9": `store/screenshots/iphone-6.9-1…5-*.png` (1320×2868). Per l'iPhone 6,5" App Store accetta il ridimensionamento automatico del 6,9".
**Età**: 4+ · **Copyright**: © 2026 [TUO NOME]
**Privacy dell'app (App Privacy)**: «Dati non raccolti» (vedi `RELEASE.md`).
**Note per la revisione**: `Nessun account. Il ritaglio dei capi avviene sul dispositivo. La sincronizzazione è facoltativa (Tu → Sincronizzazione). Per provare: tocca «+», poi la fotocamera o la libreria e scegli la foto di un capo.`
**Crittografia (export compliance)**: già dichiarata nell'app (`ITSAppUsesNonExemptEncryption = NO`): rispondi «No» / usa solo crittografia standard di sistema.

---
## Controllo finale prima dell'invio
- [ ] Email di supporto inserita nelle schede e in `privacy.html` (sezione Contatti).
- [ ] Nome/copyright del titolare.
- [ ] Provata sul telefono: ritaglio, promemoria, sincronizzazione, backup, condivisione, tasto indietro (Android).
- [ ] Versione 1.0, build/versionCode 1.
