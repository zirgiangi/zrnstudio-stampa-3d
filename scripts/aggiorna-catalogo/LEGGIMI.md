# Aggiornamento automatico del catalogo

Ogni lunedì (e quando premi "Aggiorna catalogo ora" nell'app) la GitHub Action
`.github/workflows/aggiorna-catalogo.yml` esegue:

1. `node index.js fetch` → legge i cataloghi ufficiali, un adattatore per marca (`adapters/`)
2. `node index.js merge` → unisce i dati in `admin/catalogo.json` e scrive le "Novità" in `admin/catalogo-changelog.json`

## Regole dell'unione
- I colori nuovi vengono aggiunti; quelli spariti restano, segnati "Non più in catalogo".
- Le voci aggiunte o corrette a mano dall'app (`source: "manual"` o `userEdited: true`) non vengono mai toccate.
- Se una marca dà errore, non trova prodotti o perde più del 50% dei colori, i suoi dati restano quelli di prima
  e si apre (o si aggiorna) una issue con l'etichetta `catalogo`.
- Il commit avviene solo se qualcosa è cambiato.

## Se un adattatore smette di funzionare
1. Apri la issue: dice quale marca e quale errore.
2. Apri il file indicato in `adapters/` e leggi il commento in cima: spiega il metodo usato.
3. Errori tipici: `HTTP 403` (il sito blocca i robot: si può solo aspettare o spegnere la marca con `enabled: false`),
   `robots.txt non permette` (la marca ha chiuso l'accesso: spegnila), `nessun prodotto` (è cambiato il nome
   del tipo di prodotto: correggi `isFilament` o `lineFrom`).
4. Prova in locale (serve Node 20): `npm install` e poi `node index.js fetch esun && node index.js merge`.

## Prova senza rete
`node test/test.js` controlla l'unione con dati finti.
