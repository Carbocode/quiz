# Ripasso

Piattaforma di esercitazione per esami organizzata per materia. Usa TanStack Start, Router, Query, Form, Table e Charts, shadcn/ui con Base UI, Cloudflare Workers e D1 con Drizzle ORM.

## Avvio locale

```sh
npm ci
npm run db:local
npm run dev
```

Apri l’indirizzo stampato da Vite. L’app è aperta e usa uno spazio condiviso. Chi raggiunge lo stesso Worker può esercitarsi, vedere lo storico e modificare le configurazioni.

## Preparare un esame

Apri **Importa esame** e scarica il modello v1. Ogni configurazione contiene:

| Campo | Significato |
| --- | --- |
| `versione` | Valore fisso `1` |
| `id` e `materia` | ID stabile e titolo di visualizzazione |
| `durataMinuti` | Durata della simulazione |
| `soglia` | `punti`, percentuale del punteggio (`percentuale`), `percentuale-corrette` o regole per `sezioni` |
| `categorie` | ID, nome e quota di ciascuna categoria |
| `punteggi` | Punti per risposta `corretta`, `errata` e `omessa` per ciascuno dei quattro tipi |
| `domande` | ID stabile, categoria, testo, tipo, campi della risposta e spiegazione facoltativa |

Gli indici delle opzioni iniziano da zero. Per `singola` usa `opzioni` e `corretta`. Per `multipla` usa `opzioni` e `corrette`. Per `aperta` usa `accettate` come riferimento. Per `riempimento` inserisci un `{{}}` per spazio nel testo e le relative alternative in `spazi`.

La scelta singola e multipla vengono corrette automaticamente. Se la regola della scelta multipla imposta `parziale: true`, ciascuna opzione corretta vale una frazione del credito e ciascuna opzione errata selezionata sottrae una frazione equivalente. Per le risposte scritte compilate, chi svolge il test conferma l’esito dopo aver visto il riferimento. Le risposte vuote ricevono i punti previsti per le omissioni.

Per le regole per sezione, assegna il campo `sezione` alle categorie. Con `criterio: "maggioranza-corrette"` ogni sezione richiede almeno metà delle domande più una, arrotondando per difetto prima di aggiungere uno. In alternativa `minimi` può assegnare punti minimi a ogni sezione. D1 salva la regola e le sezioni usate in ciascun tentativo, indipendentemente da ulteriori modifiche della configurazione.

Importare lo stesso ID aggiorna la materia. Mantieni gli ID delle categorie e delle domande che restano equivalenti, così le statistiche per categoria e il ripasso continuano a riferirsi agli stessi contenuti. I tentativi conservano la versione di domande e punteggi utilizzata all’avvio.

## Verifiche

```sh
npm run build
npm run check
npm run lint
npm test
```

Vite usa Rolldown per la build. Il progetto usa Vitest, Oxfmt e Oxlint con tutte le regole disponibili di @shadcn/lint attive come errori.

## Cloudflare

Il dominio personalizzato è `quiz.prisco.me` e la configurazione D1 è in `wrangler.jsonc`. Dopo aver autenticato Wrangler nell’account che gestisce `prisco.me`, pubblica il Worker e applica le migrazioni D1.

```sh
npm run deploy
npm run db:remote
```
