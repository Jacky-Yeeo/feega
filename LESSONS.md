# LESSONS

Lezioni imparate lavorando a questo repo: problemi veri, il segnale che li fa riconoscere, e la mossa che li risolve. Una sezione per tema. Una lezione nova entra qui nel commit che l'ha pagata.

## Ambiente e worktree

### Un `node_modules` collegato a un altro worktree risolve `@feega/*` nel worktree sbagliato
Segnale: `Failed to load url @feega/site-text/kinds` in un worktree nuovo, con il pacchetto che nel
tuo albero esiste; `ls -la node_modules/@feega` mostra link relativi o assoluti verso un altro
worktree. Mossa: `node_modules` reale nel worktree, con un link per ogni voce del principale tranne
`@feega`, e `@feega/*` ricreato con link ai `packages/*` del worktree stesso.

### `vitest` risolve `svelte` per il server: i test dei componenti stanno in un progetto a parte
Segnale: `mount is not a function` o `lifecycle_outside_component` montando un componente in jsdom.
Mossa: i test `*.dom.test.ts` girano nel progetto `vitest.dom.config.ts` (condizione `browser`,
jsdom), registrato in `vitest.workspace.ts`; mettere la condizione `browser` nel progetto principale
rompe i test di rendering server.

### Un override d'ambiente per i timeout nasconde i timeout per tipo
Segnale: il relay legge i tempi dalla tabella `AGENT_RULES`, ma un test con `ASK_TIMEOUT_MS` fisso
passa lo stesso anche se tutti i tipi hanno lo stesso limite. Mossa: l'override è una scala
(`ASK_TIMEOUT_SCALE`) che moltiplica il tempo di ogni tipo, così il test distingue uno screenshot da
una selezione. E i test di `inspect/` si lanciano dalla radice del repo (`npx vitest run inspect/...`),
non da `inspect/`: lì manca `src/test/no-live-supabase.ts`.

### `context.route` di Playwright non intercetta i salti di un redirect
Segnale: una route che rimappa un'origine non scatta quando ci si arriva con un 302 (il ritorno da
un provider OAuth), e la pagina finisce sull'origine originale. Mossa: nel fixture far arrivare la
navigazione da un clic (pagina di consenso con link), non da un 302; il desktop usa
`webRequest.onBeforeRequest`, che i redirect li vede.

### Spostare nel DOM un nodo che contiene un iframe lo ricarica vuoto
Segnale: la preview motion montata altrove (dentro un nodo della tela) resta nera, la timeline
scorre, nessun errore in console. Mossa: non riparentare il player; ancorarlo sopra il bersaglio
con posizione calcolata a ogni frame (`anchoredTo` in `inline-stage.svelte.ts`). Un'asserzione
sui pixel accesi al centro del player (non sul riquadro intero: i bordi ingannano) lo prende.

### Un `vite dev` lasciato acceso serve moduli vecchi a Playwright
Segnale: un giro Playwright verde (o rosso) che non cambia dopo un edit; un `console.log` appena
aggiunto non compare; il CSS servito (`?svelte&type=style`) non contiene la regola nuova. Mossa:
riavviare il dev server della propria porta prima di ogni giro e2e che deve vedere un edit; un
verde ottenuto prima del riavvio non vale.

### Un test che confronta dati compressi con quelli ricostruiti è rosso su un'altra versione di Node
Segnale: `expected '7L3Jj…' to be '7L3Lj…'` solo in CI, sui dati dei plugin icone (`PACKED`). Lo
stesso input dà byte diversi con zlib o con l'ordine delle chiavi di un'altra versione. Mossa:
confrontare i dati decompressi (`unpack(PACKED)` contro la funzione che li produce), mai la
stringa compressa.

### Verde in locale, rosso in CI: una chiave del `.env` sceglie il ramo
Il `.env` copiato nel worktree porta chiavi (es. `EXA_API_KEY`) che la CI non ha: in locale il
codice prende un altro ramo e i mock del test non vengono mai toccati. Segnale: `No "X" export is
defined on the mock` solo in CI. Mossa: rilanciare il test con la variabile vuota
(`EXA_API_KEY= npx vitest run …`), e costruire i client dei provider al primo uso, non alla
creazione dei tool.

### I tempi di idratazione misurati in dev non dicono niente
In dev Vite serve centinaia di moduli non raggruppati e compila le pagine alla prima richiesta:
la tela «idrata» in secondi anche quando in produzione ci mette mezzo secondo, e un taglio di
100 KB non si vede. Segnale: numeri che cambiano del doppio fra due giri identici, e un `jsFiles`
nell'ordine delle centinaia. Mossa: `npx vite build` e `npx vite preview --port 4180` (mai sulla
5173 di chi lavora), poi Playwright con la cache disabilitata via CDP; per il dispositivo medio,
`Emulation.setCPUThrottlingRate` 4 e rete Fast 4G. L'idratazione si legge da un bottone che ha
i gestori di Svelte 5 (proprietà `Symbol` sull'elemento), non da `networkidle`. E una build in
background va interrogata a intervalli brevi: aspettarla ferma oltre dieci minuti fa uccidere la
sessione dal watchdog.

### Il worktree nuovo ha bisogno di `npm ci` — e ancora dopo ogni rebase su dev
Un worktree parte senza `node_modules`, e `vite.config.ts` muore subito (`Cannot find package '@sentry/sveltekit'`). Ma il caso insidioso è l'altro: dopo aver ribasato su dev che ha accolto PR nuove, il `node_modules` installato col vecchio lockfile produce guasti **deterministici e fuori posto** — v. `extractUserText is not a function` in un test di immagini: il codice era giusto, le dipendenze vecchie. Segnale: un errore `X is not a function` su codice mai toccato, in un worktree ribasato. Mossa: `npm ci` nel worktree, sempre, dopo il rebase.

**E il worktree nuovo non ha nemmeno `.env`: `hooks.server.test.ts` fallisce da solo.** Con
`node_modules` a posto resta un rosso che sembra tuo: `TypeError: Invalid URL` all'import, un file
solo, in un test che la tua modifica non sfiora. Non è una regressione — è una variabile
d'ambiente che manca, e il checkout principale ce l'ha. Segnale: quel test è l'UNICO rosso su
~7.300 passati, e passa nel checkout principale. Mossa: rilancialo nel checkout principale prima
di indagare; se lì è verde, è l'ambiente, non il tuo diff. Ha già fatto perdere tempo a due
agenti lo stesso giorno.

**E prima di credere a un rosso locale, guarda la CI.** Lo stesso `extractUserText`/
`extractUserImages` è tornato il 4/9 su `dev`: quei simboli non erano codice nostro ma una patch
`patch-package`, tolta perché non applicava più alla versione installata. In locale i test
falliscono davvero; **sulla CI passano** (verificato nel log della run, non dedotto). Segnale: un
rosso locale su file che nessuna PR ha toccato, mentre la CI è verde. Mossa: leggere il log della
CI PRIMA di cancellare il test — il soggetto è vivo, è l'installazione locale a essere fuori
posto, e cancellarlo butta via copertura che funziona.

### Il worktree nuovo ha bisogno anche del `.env`
Dopo il `npm ci` la suite parte ma cade su 40+ test con `SUPABASE_SERVICE_ROLE_KEY not configured`: Vitest carica l'env dal `.env` del worktree, che non c'è. Segnale: errori di env mancante in un worktree fresco, deterministici, su file che passano nel checkout principale. Mossa: `cp ../dazero/.env .` alla creazione del worktree, accanto al `npm ci`.

### **Una regola di `.gitignore` senza `/` iniziale mangia una cartella di codice, in silenzio**
Rotta nuova in `src/routes/api/v1/brands/[slug]/evidence/artifacts/`, 27 test verdi, `git add -A`,
commit — e nel commit la cartella non c'era. La riga era `artifacts/`: senza `/` iniziale git la
applica a **ogni** livello, non solo alla radice, e `git add -A` non protesta per un file ignorato.
In produzione sarebbe stato un 404 su un endpoint che in locale passava tutti i test. Segnale: il
conto in `git show --stat` non torna con i file che hai scritto, e `git status` non mostra niente.
Mossa: dopo il commit, `git show --stat HEAD` e conta; se manca qualcosa,
`git check-ignore -v <path>` dice quale riga l'ha presa. La riga si ancora (`/artifacts/`), non si
aggira con `git add -f`: il `-f` vale per te oggi, l'ancora vale per tutti domani.

### **Il `.env` copiato può puntare al progetto hosted: il 404 sembrerà un bug di permessi**
worktree con `.env` copiato ma `PUBLIC_SUPABASE_URL` sul progetto remoto: il login va, il brand locale esiste, ma `/app/<brand>` rende 404 "Brand not found" e la diagnosi scarta su RLS. In più una chiave segnaposto (`LLM_API_KEY` con dentro una frase italiana) passa i check di configurazione e muore 401 alla prima chiamata. Mossa: prima di sospettare RLS, `grep PUBLIC_SUPABASE_URL .env` (deve essere `http://localhost:8000`) e guarda gli `ai_calls`: le righe ok=false con 401 valgono più di ogni grep sul codice.

### Un test che sceglie un ramo in base all'env locale non è un test
`queue-dm.test` girava o no il ramo kit secondo `AGENT_KIT` del `.env` locale: sul laptop di chi lo ha spento passava, su chi lo ha acceso il turno andava nel kit e `harnessCalls` restava vuoto (`expected +0 to be 1`). Segnale: un test che fallisce solo su un'altra macchina, senza cambiamento di codice. Mossa: chi fissa `$env/dynamic/private` nel test (`vi.mock('$env/dynamic/private', () => ({ env: { AGENT_KIT: 'off' } }))`), come già fa `queue-kit-heartbeat.test` — la scelta del ramo è parte del test, non del computer che lo esegue.

### CI `Build` fails with `Invalid export 'X' in /api/...`, while vitest and svelte-check are green
Signal: a `+server.ts` exports a constant (shared with its test). SvelteKit only allows handlers, `config`, `prerender`… or `_`-prefixed names, and only `vite build` checks it. Move: put the constant in the `$lib` module the route already imports, and run `npx vite build` before pushing a new route.

### Un test di checkout rosso solo in locale: l'URL di ritorno è `https://www.dazero.co/...`
Signal: `successUrl`/`cancelUrl` attesi su `example.test` o `feega.test`, ricevuti sull'host di `PUBLIC_APP_URL` del `.env`; in CI verde. `appOrigin` legge `$env/dynamic/public`. Move: nel test `vi.mock('$env/dynamic/public', () => ({ env: {} }))`, come in `settings-actions-billing.test.ts`.

### `@dazero/*` si risolve dal `node_modules` del checkout principale
Un eval o un test lanciato da un worktree misura un ibrido: `$lib` punta alla copia del worktree, i pacchetti interni vengono dal checkout madre. Se hai toccato `packages/`, il worktree non lo vede. Per un confronto pulito: worktree di verifica con `node_modules` symlinkato a quello fresco.

### Il worktree DENTRO la repo dir: la pagina è viva ma non risponde (403 su `entry.js`)
Un worktree creato dentro la cartella della repo (`dazero/dazero-wt/<slug>`) risolve `@sveltejs/kit` dal `node_modules` del checkout padre: vite lo serve via `/@fs/...` **fuori dalla root del worktree** e risponde 403 — il bundle client non parte, la hydratazione non arriva, e ogni click "riuscito" dell'automazione browser non cambia nulla (SSR morto senza errori in console). Segnale: `performance.getEntriesByType('resource')` mostra `entry.js` con `responseStatus: 403`, i click vanno a un DOM senza handler. Mossa: il worktree sta **fuori** dalla repo (`../dazero-wt/<slug>`, come da docs/e2e-testing.md §1) con `npm ci` proprio.

### Verifica il `workdir` prima di ogni Edit
Con più worktree aperti (feature + verifica), un edit fatto nel checkout sbagliato tocca dev. È successo: `live.ts` modificato nel checkout principale per un secondo, poi `git checkout --` e riapplicato nel posto giusto. Il tool Edit non ti proteggere — proteggiti tu: guarda il percorso del file che stai per toccare, sempre.

### Il `git stash` è condiviso fra tutti i worktree — ora è BLOCCATO da un hook
`git stash` legge e scrive lo STESSO ref (`refs/stash`) per l'intero repository, non per worktree: stashare dentro un worktree e fare `git stash pop` in un altro applica lì le modifiche del primo. È successo: `git stash` nella feature ha creato uno stash (e spinto via i miei edit di `live.ts`), e il `pop` eseguito dopo un timeout del tool di shell ha riesumato le modifiche di un ALTRO worktree (`video.ts`, irrelate) dentro il mio — lasciando il mio `live.ts` senza i miei edit. Segnale: dopo un `git stash`/`pop` i file modificati non corrispondono a quelli che avevi in mano, o compaiono modifiche a file mai toccati nel branch corrente. Mossa: evita `git stash` in un worktree — per sospendere delle modifiche usa il checkout dedicato (o `git diff > patch && git checkout --` e poi `git apply`), e se devi proprio stashare verifica sempre `git stash list` + `git show stash@{0} --stat` PRIMA del `pop`; un `pop` che finisce in timeout non è affidabile, riapri il file a mano e ricontrolla che i tuoi edit ci siano ancora.
**Aggiornamento (30/8): non è più una raccomandazione.** Un agente ha stashato di nuovo dentro un worktree, e questa volta è andata bene solo per fortuna. Un hook `PreToolUse` su Bash (`~/.claude/settings.json`) ora rifiuta ogni comando che invochi `git stash`, in qualunque posizione della riga, e spiega le alternative nel messaggio di rifiuto. La regola sta anche in CLAUDE.md e AGENTS.md.

### Un test verde sul checkout principale può essere rosso nel worktree: il `.env` locale entra nei test
`$env/dynamic/private` in vitest porta dentro il `.env` DELLA MACCHINA. Il checkout principale può passare per cache Vite stantia (env congelata prima di una variabile), il worktree con cache fresca fallisce — v. `queue-dm.test`: con `AGENT_KIT=on` locale il turno scappava nel ramo kit e il mock di `./subagents` moriva su `createSubagentTools`. Segnale: stesso codice, esito opposto fra checkout e worktree, e nessuna differenza nel diff. Mossa: il test che prova un percorso specifico fissa le variabili che gli servono spente (`vi.mock('$env/dynamic/private')` con override), non conta sul `.env` di chi lo lancia.

### **Una patch cambiata in un PR non si propaga ai worktree impilati con `npx patch-package`**
patch-package non aggiorna uno stato già patchato: dopo un merge/rebase che tocca `patches/`, i worktree impilati falliscono sui test del parser (es. pi-stream) anche se su dev passano, e patch-package muore con "cannot apply". Mossa: dopo ogni merge che cambia `patches/`, `npm ci` + `npx patch-package` in OGNI worktree impilato — il reinstall del solo pacchetto basta se sei sicuro del lockfile.

### Una sessione precedente uccisa lascia una `vite build` orfana che scrive nella STESSA `build/`
Una sessione (agente o terminale) chiusa a metà `npm run build` non porta via il processo: il trap del genitore non lo tocca, e `vite build` resta parente di `init`, vivo per decine di minuti, a scrivere in `build/`. Rilanciare il build nello stesso worktree fa gareggiare due `vite build` sulla stessa cartella d'output — corruzione silenziosa, non un errore chiaro. Segnale: `ps -ef | grep "vite build"` mostra più di un processo con lo stesso `cwd`, uno con `PPID 1` e un'ora di avvio molto più vecchia. Mossa: prima di rilanciare un build lungo in un worktree, cerca ed elimina (`kill -9`) ogni `vite build`/`npm run build` orfano di QUEL worktree — non toccare processi di altri worktree che condividono la macchina.

### `gh pr merge --delete-branch` sulla base di una pila chiude la PR figlia
Mergiando #133 con `--delete-branch`, GitHub ha cancellato `feat/editor-layout` e ha CHIUSO #135
(base `feat/editor-layout`) invece di ri-puntarla su `main`: va riaperta come PR nuova. Segnale:
la PR figlia passa a `CLOSED` senza merge appena la base viene mergiata. Mossa: merge della base
SENZA `--delete-branch`, poi `gh pr edit <figlia> --base main`, e cancella il branch solo dopo.

### Una PR «Merged» su GitHub può non essere MAI arrivata su `dev`
La #52 («Run custom-agent turns on the Agent Kit») risulta `MERGED` su GitHub, con tanto di merge commit, e il task su Notion diceva «In production». In produzione non c'è mai stata: era aperta **contro `feat/kit-private-threads`**, non contro `dev`, e quel branch intermedio in `dev` non è mai entrato. Il merge commit è reale e irraggiungibile — un ramo staccato che nessuno ha più tirato. Il codice su `dev` continuava a portare il gate vecchio (`!personaId`) mentre tutti lo davano per migrato.
Segnale: una feature che «è stata mergiata» ma il cui codice sul branch vivo non c'è — e `gh pr view` che mostra `baseRefName` diverso da `dev`/`main`. Il sospetto va acceso da `gh pr list --state merged` con un base branch che non è quello di destinazione: una PR impilata è mergiata nella sua pila, non nel prodotto.
Mossa, due comandi, prima di credere a «merged»:
```bash
gh pr view <n> --json baseRefName,mergeCommit
git merge-base --is-ancestor <merge-commit> origin/dev && echo LANDED || echo NEVER LANDED
```
Se la pila si abbandona, le PR che ci stavano sopra non si chiudono da sole: vanno riportate a mano sul branch di destinazione (cherry-pick del merge commit, che essendo squash ha un solo genitore), e la risoluzione dei conflitti è il prezzo di averlo scoperto tardi.

### Un difetto e la sua correzione nello stesso ramo sono una trappola armata
La #372 aveva cinque commit, e il terzo annullava una regressione introdotta dal secondo: una
dichiarazione di contenuto AI spenta senza volerlo (`content_type` che perde il prefisso
`uploaded`, e `publish.ts` che da quel prefisso ricava se dichiarare). Il merge è stato fatto **al
secondo commit**. Risultato: su `dev` è finito il difetto senza la correzione, e chi lo aveva
scritto lo dava per consegnato perché sul SUO ramo era a posto.

Non è un errore di verifica del merge — quello è il sintomo, ed è coperto dalla lezione qui sopra.
La causa è la **forma della consegna**: una PR non è un'unità atomica, e chi la scrive non decide
dove viene tagliata. Cinque commit sono cinque stati possibili del ramo base, e se il commit N
introduce un difetto che il commit N+2 ripara, due di quei tagli lasciano il prodotto **peggio di
non aver mergiato niente**. La trappola resta armata finché qualcuno non preme merge nel punto
sbagliato, e nessuna review la vede: il diff completo della PR è corretto.

Segnale: nel ramo esiste un commit il cui messaggio dice «fix», «undo», «revert» o «restore» di
qualcosa che un commit precedente **dello stesso ramo** ha fatto.

Mossa: **nessun commit lascia il ramo in uno stato peggiore del precedente.** Se una tua correzione
annulla un tuo difetto introdotto prima nello stesso ramo, i due si fondono con `rebase -i` *prima*
della review, così non esiste taglio che possa separarli. È la regola di Kent Beck che questo repo
già ha — riordino separato dal cambio di comportamento — applicata al ramo invece che al singolo
commit. Il controllo, prima di chiedere la review:
```bash
git log --oneline <base>..HEAD                    # ogni prefisso è uno stato che può finire in produzione
git log --oneline <base>..HEAD -- <file-rischioso>   # quanti commit lo toccano: uno solo = sicuro per costruzione
```
**La domanda giusta è sulla STRUTTURA, non sul contenuto**: *quali commit toccano il file
rischioso*, non *quale stringa ci compare*. Il secondo comando risponde in una riga, senza loop e
senza pipe da cui possa uscire qualcosa di diverso a ogni giro. Se quel file è toccato da un commit solo, la trappola è
impossibile per costruzione — ogni prefisso lo contiene — e non serve leggere una riga. Se è
toccato da due e il secondo ripara il primo, è armata comunque, qualunque cosa dica il grep.

**E la stessa cura vale per come si SCRIVE il risultato.** «Solo il primo di quattro commit tocca
quel file» invecchia al quinto commit e obbliga a riverificare; «un solo commit tocca quel file»
resta vero finché nessuno lo tocca una seconda volta — che è esattamente la condizione di pericolo.
Un'affermazione che nomina un conteggio va rifatta a ogni push, una che nomina la proprietà si
difende da sola.

**E il controllo si sceglie perché non oscilla, non perché è breve.** Verificando proprio questa
cosa, `grep` su un `git cat-file` in un `for` ha dato a due persone tre risposte diverse alla stessa
domanda (`5, 2, 0, 0`, poi zero ovunque, poi righe di diff al posto del contenuto). `--name-only`
non oscilla: risponde con l'elenco dei file, che è un fatto del commit e non del modo in cui lo
interroghi. Un controllo che devi rifare per credergli non è un controllo — e qui la lezione sul
non fidarsi del proprio ramo stava per essere depositata sulla base di un loop mai testato.

Questa lezione è più forte delle altre due che l'hanno accompagnata, perché quelle dipendono da
qualcuno che si ricordi di controllare; questa toglie la possibilità che il taglio sia dannoso.

### Il dev server serve il branch di prima dopo un checkout nello stesso worktree
Segnale: una spec e2e fallisce come se la modifica non ci fosse (voce di menu assente, gesto che
non fa niente) e `curl http://localhost:<porta>/src/<file>` non contiene il codice appena scritto.
Vite non sempre vede i file cambiati in blocco da un cambio di branch. Mossa: dopo ogni cambio di
branch riavvia il dev server e controlla col `curl` del modulo prima di credere a un rosso e2e.

Anche senza checkout il watcher a volte smette di vedere i file salvati: il `curl` del modulo
mostra il codice vecchio. Stessa mossa, riavvio prima di ogni giro e2e.

### Un `ondblclick` di Svelte che non scatta mai
Segnale: il listener in cattura su `document` vede il dblclick sul tuo elemento, il gestore Svelte
no. Svelte 5 delega `dblclick`/`click` alla radice; un antenato (la tela, un nodo) ferma la
propagazione prima. Mossa: `addEventListener('dblclick', …)` diretto sull'elemento in un
`$effect`, e un test e2e che fa il gesto vero.

### Con un `.env` copiato nel worktree la suite unitaria diventa rossa
Segnale: dopo aver copiato `.env` per un e2e `@real`, `ai-models-sync`, `canvas-catalogue`,
`generate.test`, `settings-actions-upgrade` e altri falliscono con `.eq(...).eq is not a function`
o liste con un modello in più, e in CI sono verdi. Causa: i test leggono la configurazione vera
(chiavi Kie, Stripe) invece dei default vuoti. Mossa: sposta `.env` fuori dal worktree prima di
`vitest`, rimettilo solo per l'e2e.

## Test: distinguere il tuo difetto dal rumore

### Un test "lento a intermittenza" può non essere lento affatto
Segnale: un test con budget di tempo fallisce in CI in 70–90 ms. Leggi l'errore, non il nome:
`cursor-smoothness` falliva per `Page.captureScreenshot: Unable to capture screenshot` (nessun
frame ancora nel compositor), non per jolt. Mossa: `gh run view <id> --log-failed` sulle run
rosse prima di toccare soglie. E un budget in ms assoluti su un runner GitHub oscilla 2× (shader
1080p: 27–62 ms, stesso codice): si misura in rapporto a un riferimento nella stessa pagina,
interlacciato, mediana.

### CI rossa con zero test falliti è una promessa non attesa, non un test tuo
`Test Files 649 passed | Tests 7259 passed | Errors 1 error`, e il job esce comunque 1. Non
cercare il test rosso: non esiste. Vitest conta come fallimento anche una `Unhandled Rejection`
sollevata FUORI da un test — qui `supabase.rpc is not a function` da `credits.ts`, arrivata da un
`loadDeferred` di `+layout.server.ts` che risolve dopo la fine del file che l'aveva avviata
(`home-redirect.test.ts`), su uno stub senza `.rpc`. Il file, eseguito da solo, passa: la promessa
fa in tempo a essere raccolta. Segnale: la riga `This error originated in "<file>"` seguita da
`It doesn't mean the error was thrown inside the file itself`.

**La mossa: cerca lo stesso messaggio su una run che NON contiene il tuo diff.** E qui sta la
trappola, pagata per intero: `gh run list --branch dev` restituisce anche la run del merge del tuo
stesso PR, che il tuo diff ce l'ha dentro. Preso quello per prova d'innocenza, hai scritto
«riprodotto senza le mie modifiche» avendo misurato esattamente le tue. La prova buona si prende
da un PR altrui e si verifica, non si assume:

```
gh run list --commit "$(gh pr view <altro-pr> --json headRefOid -q .headRefOid)" \
  --workflow ci.yml --limit 1 --json databaseId -q '.[0].databaseId'
gh run view <id> --log-failed | grep -c '<messaggio>'
git merge-base --is-ancestor <tuo-primo-commit> <quella-sha>   # deve dire NO
```

L'ultima riga è quella che chiude la questione: se il tuo commit non è antenato di quella sha, il
difetto è latente e non è tuo. E non fidarti del solo «dev è verde»: la run di dev può essere
caduta prima, sugli e2e, senza mai arrivare alla suite unitaria.

### La suite completa fallisce da sola: confronta run-per-run con dev puro
Sotto carico (worker paralleli) i test di timing e race cadono da soli: `redact` ≤ 200ms che ne impiega 404, JPEG ≤ 2MB, drain "executes exactly once". Lo stesso sottoinsieme, rilanciato isolato, passa. Prima di imputarsi un fallimento della suite completa: (1) rilancia il sottoinsieme isolato, (2) lancia la suite completa su **dev puro** nello stesso setup. Se dev fallisce uguale, il rumore non è tuo. Vero anche il rovescio: "tutta verde" sul tuo branch non dice niente se dev non lo è.

### Il numero di file rossi che cambia tra run è un timeout, non una race
"9 file rossi, poi 11, sullo stesso albero": quando l'insieme dei falliti varia tra run e la stragrande maggioranza dei test dice `Test timed out in 5000ms`, non cercare una race — è il timeout per-test al default di Vitest (5s) che i test I/O-bound attraversano in modo non deterministico secondo il carico della macchina (misurato: 38 timeout su 43 test falliti in una run, con picchi fino a 15 file su 509). Mossa: `testTimeout` esplicito in `vite.config.ts` (120s: i turni kit completi toccano i 40s da soli e oltre il minuto con la macchina satura da altre sessioni, e un hang vero brucia in minuti, non in secondi) e soglie perf ben sopra il rumore (`redact` da 200ms a 1s: il regex catastrofico che il guardrail caccia brucia in secondi, i 342ms di rumore no).

### Il sonno fisso prima dell'asserzione è la race in nuce
`await new Promise(r => setTimeout(r, 250))` e poi asserire su righe salvate in background: sotto il carico della suite intera i 250ms non bastano e l'asserzione vede lo stato a metà (`expected false to be true` su un `every(done)`). Segnale: test che passa da solo e cade solo nella suite completa, su un'asserzione che riguarda lavoro asincrono post-fine-turno. Mossa: `vi.waitFor(() => expect(statoFinale)...)` — aspettare la CONDIZIONE, non un numero di millisecondi sperato; già usato in `tool-job-drain.test`.

### Il `git rebase` scarta da solo il commit già squashato in dev
PR squash-mergiata + branch di lavoro con più commit: `git rebase origin/dev` riconosce il contenuto identico, salta il commit e resta solo quello nuovo. Zero conflitti. Poi `push --force-with-lease` e PR nuova con un commit solo.

### Guarda lo stato della PR prima di diagnosticare lag
`gh pr view` che mostra il vecchio head per minuti sembra cache di GitHub. Può essere che la PR sia **chiusa** e il branch cancellato — e che il tuo push l'abbia ricreato come orfano. `gh api repos/:org/:repo/pulls/N --jq '.state'` prima di ipotesi sulla freschezza dell'API.

### Il test che va in TIMEOUT (non che fallisce) è un modulo nuovo non mockato
Dopo un merge da dev, un test della PR entra in timeout di 30s invece di fallire: dev ha aggiunto un ramo (`AGENT_KIT=on` → `runKitTurn` dal drain) che il vecchio test non mocka, e la suite resta appesa a una sessione viva. Segnale: timeout senza AssertionError, e `.env` locale che accende la feature. Mossa: spegni il ramo non mockato nel `beforeEach` del suite (`env.AGENT_KIT = 'off'`) — il test copre il motore classico, non il bridge.

### Le factory `vi.mock` invecchiano col merge, non col typecheck
Il mock scritto nell'era della PR non dichiara gli export nuovi di dev (`createSubagentTools`, `MAX_CRITERION_CHARS`, `loadMemoryEntries`): l'errore `No "X" export is defined on the "Y" mock` esplode a runtime a metà test, mai in compilazione. Stesso segno per il fake supabase che manca di un metodo nuovo (`query.or is not a function`). Mossa: a ogni errore di quel tipo aggiungi l'export — o meglio `...actual` via `importOriginal` e override selettivi.

### Lo script fuori dalla suite marcisce in silenzio, e il `null as never` è la data di scadenza
`scripts/eval/creative.ts` moriva al primo passo con `TypeError: Cannot read properties of undefined`: `proposeRubrics`, `planStrategy` ed `executePlan` avevano perso il parametro `ai` in `80666f7e` («Drop the dead ai parameter from every signature»), e la sonda passava ancora `(null as never, BRAND, …)`. Nessun test la copre — è uno script, non un test — e nessuno la lanciava perché costa soldi veri, quindi il difetto è rimasto lì per settimane senza che niente diventasse rosso. Segnale: un `null as never` (o un `as any`) in testa a una chiamata, che è esattamente il cast che impedisce al compilatore di dire «quella firma è cambiata». Mossa: quando togli un parametro da una firma, cerca i chiamanti **fuori** da `src/` (`scripts/`, `cli/`) — e togli il cast, perché un argomento che ha bisogno di `as never` per passare il typecheck è un argomento che non dovrebbe essere lì.

### Su un'API che ignora i campi sconosciuti, una prova che «passa» non prova niente
Mandato a OpenRouter un `reference_images` con un URL invalido: accettato, quindi sembrava supportato-ma-rotto. Poi mandato un campo chiamato `pippo_inesistente`: accettato uguale. L'API **scarta in silenzio ciò che non conosce**, quindi il primo test misurava solo il mio errore di nome. Mossa: prima di concludere qualcosa da una richiesta accettata, manda un campo inventato di sana pianta — se passa anche quello, l'accettazione non dice nulla sul campo che ti interessa.

### 402 dalla sonda di drift e «Unauthorized» da `db:types`: è la quota di egress, non il codice
Con il progetto Supabase oltre la quota di egress, PostgREST risponde 402 a tutto (lo
schema-drift-check fallisce il proprio autotest) e la generazione dei tipi via MCP dice
`exceed_egress_quota`; `apply_migration` ed `execute_sql` via MCP invece funzionano. Segnale: 402
ovunque, anche su tabelle esistenti. Mossa: applica la migration via MCP, scrivi a mano le voci in
`database.types.ts` nel formato generato, dillo nel changelog e rigenera appena la quota torna.

### Egress alto con un database minuscolo: guarda gli URL firmati, non le query
Quota di egress superata con 5 utenti e un database da 100 KB. Gli edge logs per conteggio
mettono in cima `node_runs` e `assets` (migliaia di GET), ma sommando
`response.headers.content_length` per path il REST pesa < 1 MB: i byte stanno in
`/storage/v1/object/sign/...` e `render/image/sign`, con `cf_cache_status` HIT ≈ 0 e lo stesso
file scaricato decine di volte al giorno. Segnale: stesso path, token diverso a ogni richiesta.
Mossa: ordina per byte, non per richieste; un file privato deve avere UN URL finché la firma è
fresca (`signThumbnailUrls` lo ricorda), e un redirect a una firma non è `no-store`.

### Il test della PR può aspettare il vecchio contratto
`toHaveBeenCalledWith` con 6 argomenti contro un executor passato a 7 (dev ha aggiunto la riga `job`): fallisce nel merge senza che nessuno abbia toccato il file. Mossa: nel riesame di un merge, fai girare PRIMA i test dei file in conflitto — sono gli unici che fanno da spec su entrambi i lati.

## Una funzione che pretende un ordine va chiamata col nome dell'ordine che pretende

**Segnale.** La conversazione intera capovolta — la risposta sopra la domanda — e i messaggi più
vecchi al posto dei più recenti quando il thread supera il limite. Non «ogni tanto disordinata»:
sempre, e solo sulla lettura che passa dal log degli eventi.

**Causa.** `chronologicalTail(newestFirst, limit)` fa `slice(0, limit).reverse()`: è corretta solo
se l'input arriva `order('created_at', desc)`. Un secondo chiamante le ha passato la proiezione del
log, che esce in ordine di `seq` — cioè al contrario. Il tipo era `T[]` in entrambi i casi, quindi
il compilatore non aveva niente da dire, e il ramo di fallback restava giusto: la suite verde per
tutti e due.

**Mossa.** Il presupposto sta nel NOME, non in un commento: `chronologicalTail` per una lista
`desc`, `newestTail` per una già cronologica. E un ramo di lettura aggiunto senza test è il posto
dove questo ricapita: il test che ordina quattro messaggi costa tre righe.

## Un test che mocka il cancello di cui parla non dimostra niente

**Segnale.** Un test di route asserisce un comportamento di autorizzazione — «una chiave di sola
lettura passa», «un utente scaduto viene fermato» — e passa al primo colpo, senza essere mai stato
rosso per la ragione giusta. In cima al file c'è `vi.mock('$lib/server/cli-auth', …)`.

**Cosa succede.** Il verdetto che il test crede di misurare lo produce il mock, non il sistema.
È capitato con `check_content`: la route non chiama `checkApiKeyWriteAccess` perché sarebbe
ridondante, e il test concludeva che quindi una chiave di sola lettura arriva a calcolare. Falso:
`resolveCaller` nega **ogni** non-GET a una chiave `read` prima che la route parta. Il test
asseriva uno stato che la produzione non può produrre, quindi non poteva fallire mai — e intanto
diceva al prossimo lettore l'opposto della verità, che è peggio di non dire niente.

**La mossa.** Prima di asserire su un permesso, leggi dove il permesso viene deciso davvero, e
chiediti se il mock lo sta scavalcando. Se lo scavalca, resta una sola asserzione onesta: dato il
verdetto che l'upstream produce sul serio, la route lo rispetta e non lavora. Il resto — che
l'upstream produca quel verdetto — è un test dell'upstream, e va scritto lì o non va scritto.

## Un valore che il CHECK rifiuta è invisibile a una suite che mocka il database

**Segnale.** Una funzione che deposita qualcosa in una tabella «riesce» in ogni test e in
produzione la riga non c'è. Il codice scrive una stringa in una colonna con un `CHECK ... in (…)`,
e quella stringa non è nella lista. Nei log non c'è niente, perché il fallimento è gestito
best-effort: `{ error }` restituito al chiamante e mai stampato.

**Cosa succede.** Il vincolo vive nel database, il valore vive nel codice, e la suite mocka
Supabase: un insert finto accetta qualunque stringa, quindi il test è verde per costruzione. È
capitato a `brand_media.source`: `saveRenderedVideoToLibrary` scriveva `'ai'` e il `save_to_library`
della sandbox scriveva `'sandbox'`, nessuno dei due nel vincolo. Ogni video renderizzato veniva
pagato, caricato su storage e poi rifiutato dalla libreria con 23514 — l'esatto vicolo cieco che
quella funzione era stata scritta per chiudere. Il best-effort è la scelta giusta (non si fa fallire
un render pagato per un INSERT) ma trasforma il difetto in lavoro pagato e buttato in silenzio.

**La mossa.** L'insieme ammesso diventa **una costante esportata accanto al modello che governa la
colonna**, il campo è tipato su quella costante, e tre asserzioni la tengono onesta: la costante
confrontata con l'array dell'ultima migration che definisce il vincolo; una scansione del sorgente
che pretende ogni literal scritto in quella colonna dentro la costante; un `@ts-expect-error` sul
valore vecchio, che fa fallire `npm run check` il giorno in cui il tipo smette di mordere. Il test
che vale non è «il mock ha accettato l'insert» — quello non può fallire — ma «il valore è
nell'insieme che il database ammette», e va munito di un guardiano contro il passaggio a vuoto
(`written.length > N`): una scansione che non trova più niente deve fallire, non passare. E il
fallimento best-effort si fa sentire — `swallow()` dove `$lib` è già in casa, `console.error('[X] …')`
dove non lo è: resta non fatale, smette di essere muto.

**Il corollario che è costato due minuti in più.** `supabase-js` **risolve** con `{ error }` su un
23514, non rigetta. Un `.then(() => {}, () => {})` o un `.catch(() => {})` su una insert non vede il
vincolo nemmeno volendo: è gestione d'errore che non può funzionare. L'errore va letto dal valore
risolto.

## Un presidio creato a mano in produzione costa due volte, e la seconda non fa rumore

**Segnale.** Una migrazione che gira da settimane in produzione uccide `db:migrate` su un database
pulito, con un errore che nomina un oggetto che nessuno ha mai scritto in un file: qui
`42883 — function public.rls_auto_enable() does not exist`, da una `revoke` su una funzione che
esisteva solo in produzione perché era stata creata dalla dashboard.

**Cosa succede.** Il primo costo si vede: la catena si ferma, e siccome ogni file gira nella sua
transazione non si perde una riga, si perde tutto quello che viene dopo. Il secondo costo non si
vede ed è più caro: **un ambiente nuovo nasce senza il presidio**. `ensure_rls` accende la row level
security su ogni tabella nuova di `public`; senza, ogni tabella creata da lì in poi resta scoperta
finché qualcuno non legge `pg_class`. Un controllo di sicurezza che esiste in un ambiente solo non
è un controllo: è una coincidenza che regge finché non si ricrea il database.

**Perché la suite non lo vede.** Gira su Supabase mockato, dove nessuna migrazione viene applicata
davvero. A trovarlo è stato un agente che ricostruiva un database da zero per un altro lavoro — cioè
l'unica cosa che esercita l'ordine reale di applicazione. Vale la regola generale già pagata qui: chi
scrive la modifica la rilegge da autore, e la riga accanto la vede solo chi non ha una posta in gioco
su quella modifica.

**La mossa.** Quando `psql` o la dashboard creano qualcosa che deve esistere sempre — una funzione, un
event trigger, una policy, un bucket — quella cosa entra in una migrazione **nello stesso giorno**, in
forma idempotente: `create or replace` per una funzione, e per ciò che non ha un `if not exists`
(gli event trigger non ce l'hanno) una guardia sul catalogo. E la prova che serve non è che il file
gira in produzione, dove l'oggetto c'è già: è che gira su un database **vuoto**. Un database usa e
getta e due `psql` sono dieci minuti, e sono l'unico posto dove il difetto è visibile.

## Il vocabolario di una colonna si deriva dal CODICE, non dalle righe che ci sono

**Segnale.** Una correzione ovvia: un valore fuori dall'enum, sostituito con quello «giusto»
guardando la costante. Nessun test rosso, il vincolo passa, la PR sembra più pulita di prima.

**Cosa succede.** `posts.content_type` sembrava nomenclatura, e `post-from-asset.ts` ci scriveva
`image` e `carousel` — che sono FORMATI, non tipi. Sostituirli con `uploaded_image` era corretto
guardando `POST_CONTENT_TYPES` e sbagliato guardando `publish.ts:380`, che fa
`aiGeneratedMedia: !content_type.startsWith('uploaded')`: quel prefisso **è** la dichiarazione di
contenuto AI al momento della pubblicazione. Prima di quella modifica tutte e tre le forme
dichiaravano; dopo, immagini e caroselli presi dalla libreria smettevano di dichiarare. Un enum
allineato e una conformità spenta, nello stesso commit, senza un solo test rosso — perché nessun
test lega il prefisso di una stringa a ciò che viene dichiarato a un social.

**La mossa.** Prima di cambiare un valore in una colonna, `grep` di chi la **legge**, non solo di
chi la scrive — e in particolare di chi ne legge un *pezzo* (`startsWith`, `includes`, uno `split`),
perché quello non compare cercando il valore intero. Se un lettore ne ricava una decisione di
conformità, di pagamento o di pubblicazione, il valore non è nomenclatura: è un contratto, e la
riga accanto va letta prima di toccarlo. Il default in caso di dubbio lo dice già il commento
accanto a quella riga: sovra-dichiarare non è un rischio, sotto-dichiarare sì.

**E l'altra metà della stessa regola: nemmeno chi la SCRIVE.** Lo stesso giorno, nella stessa PR,
il vincolo `posts.source in ('plan','manual','radar','guest_preview')` è stato costruito contando
le righe di produzione — zero violazioni, elenco confermato. Ma due percorsi vivi scrivono
`cross_post` (il clone cross-post) e `founder` (la consegna video dall'admin): sono rari e non
avevano ancora prodotto righe. Il vincolo sarebbe morto con un 23514 alla prima esecuzione di uno
dei due, cioè avrebbe rotto quello che il codice scrive oggi.

**Un vocabolario convalidato contro i dati esistenti non è convalidato contro il codice.** Le righe
dicono soltanto se la migration passa adesso; non dicono se il vincolo è giusto. L'elenco si deriva
dai punti di SCRITTURA — e qui lo strumento c'è già: la sezione C di `scripts/schema-drift-check.mjs`
confronta ogni literal del codice con le liste `CHECK` dei file di migration e stampa file e riga.

**E conta QUANDO la lanci: prima di decidere, non prima di aprire la PR.** Non è una sfumatura.
Lanciata prima di scegliere il vocabolario, ti dice qual è la lista ammessa: è un input. Lanciata
quando la lista l'hai già scelta, ti dice solo se per caso avevi ragione — e a quel punto la leggi
da autore, cioè cercando conferma. Qui è stata lanciata dopo il merge, ed è esattamente per questo
che il difetto è passato: lo strumento aveva la risposta dal primo minuto, io sono arrivato con una
tesi da difendere. Il momento in cui guardi decide se stai leggendo o se ti stai dando ragione.

**Il corollario sul metodo.** A trovarlo non è stato un vincolo né la suite: è stato un altro
agente che leggeva la riga accanto per un lavoro diverso. E non e' «due persone attente»: ognuno
ha preso il difetto dell'ALTRO, mai il proprio. Chi scrive la modifica la rilegge da autore, e la
riga accanto la vede solo chi non ha una posta in gioco su quella modifica.

## Un `onConflict` sbagliato ha due facce: una non scrive, l'altra cancella

**Segnale.** Due segnali opposti, stessa causa. O una funzione riporta di aver salvato N righe e la
tabella non le ha — nessun log, nessuna eccezione, risultato positivo al chiamante. Oppure la
scrittura riesce e una riga che c'era prima non c'è più.

**Cosa succede.** `onConflict: 'brand_id,name'` esige un indice UNIQUE su quella coppia. Se non
c'è, Postgres risponde **42P10** (*no unique or exclusion constraint matching the ON CONFLICT
specification*) e `supabase-js` **risolve** con `{ error }` — non rigetta. Una chiamata che non
destruttura `error` non se ne accorge: su `competitors` esisteva solo `competitors_brand_idx`, che
è un indice normale, e il job «ri-cerca i concorrenti» riportava i concorrenti trovati scrivendo
zero righe. Non è un caso raro: `create index` e `create unique index` si leggono uguali di
sfuggita, e l'`onConflict` viene scritto guardando le colonne, non gli indici.

**L'altra faccia, che è la peggiore.** Se l'indice unico c'è ma è su una coppia DIVERSA da quella
che hai in testa, non c'è nessun errore: l'upsert riesce e **sovrascrive**. `brand_social_handles`
è unica su `(brand_id, platform)` — un handle per rete, non uno per nome — quindi scrivere un
secondo handle Instagram per lo stesso brand non ne aggiunge uno: cancella quello che c'era. È
stata una quasi-vittima in questa stessa PR, in due punti: la migration che spostava gli handle dal
campo sito (guardia scritta su `username`, cioè sulla colonna sbagliata: sarebbe morta con un 23505
abortendo TUTTA la migration) e il codice che li raccoglie in onboarding, che avrebbe silenziosamente
rimpiazzato un handle dichiarato dall'utente con uno dedotto da un campo compilato male. Il primo
caso fa rumore, il secondo no.

**La mossa per questa faccia.** Prima di un `onConflict`, leggi la coppia unica REALE e chiediti
cosa significa come regola di prodotto: `(brand_id, platform)` non è un dettaglio di indice, dice
«un brand ha un solo account per rete». Se la tua scrittura può produrre due righe che collidono su
quella coppia, stai scegliendo quale delle due sopravvive — quindi scegli esplicitamente
(`do nothing` per tenere l'esistente, `do update` per sostituirlo) invece di scoprirlo dopo.

**La mossa, per entrambe.** Ogni `onConflict` va verificato contro `pg_indexes` della tabella, non
contro l'intenzione: `select indexdef from pg_indexes where tablename = '<t>'` e cercare `UNIQUE`. È una
riga di SQL contro un difetto che non lascia tracce. E l'errore va **letto**: `const { error } =
await supabase.from(...).upsert(...)`, sempre — vale per il 42P10 come per il 23514.

## Un `catch` muto su un percorso di ricavi nasconde il difetto finché non lo cerchi a mano

**Segnale.** Nessun errore, nessun allarme, tutto verde — e un limite che non limita niente. Qui:
il gating crediti è stato spento in produzione per circa una settimana, l'AI girava senza quota
per chiunque, e non esisteva **una sola riga di log** che lo dicesse. È emerso solo perché
qualcuno è andato a leggere `billingProvider()` per un altro motivo.

**Cosa succede.** Un fallback permissivo scritto per un caso legittimo (il fork self-hosted senza
billing) copre anche il caso illegittimo (il provider a pagamento che non si carica in
produzione), e i due sono indistinguibili da fuori: entrambi restituiscono lo stesso provider che
concede tutto. Il `catch` senza log li appiattisce.

**La mossa.** Su un percorso che decide se si può spendere o incassare, il fallback si riporta —
`swallow()` (console + Sentry), una volta per processo se il chiamante è un hot path. E si
distingue sempre **la scelta** dall'**incidente**: `BILLING_PROVIDER=open` impostato di proposito
resta silenzioso, il fallback non voluto no. Un allarme che suona anche quando va tutto bene viene
ignorato, e allora tanto valeva il silenzio.

**Il test che lo tiene.** `src/lib/server/billing/fallback-report.test.ts`: il fallback riporta,
la scelta esplicita no, e riporta una volta sola.

## Una guardia che legge il nome dell'host, e segue i redirect, non è una guardia

**Segnale.** Una funzione scarica un URL e la difesa è una lista di pattern di hostname
(`isUrlSafe`, `!u.includes('localhost')`, una regex su `.local`), oppure il tetto di byte sta
DOPO un `await res.arrayBuffer()`, oppure `fetch` è chiamata senza `redirect: 'manual'`. Tre
sintomi diversi dello stesso difetto: ciò che viene controllato non è ciò che viene raggiunto.

**Perché non regge.** Il nome è scelto da chi attacca e il DNS pure: `cdn-innocuo.example` può
risolvere su `127.0.0.1` o su `169.254.169.254` e la stringa resta impeccabile. Il redirect è
peggio, perché la destinazione non l'hai nemmeno vista: un URL pubblico risponde `302 Location:`
e la guardia aveva già approvato l'unico URL che ha guardato. E un tetto applicato dopo aver
bufferizzato è un tetto che si applica a memoria già consumata — 100MB entrati per rifiutarne 5.

**Mossa.** Tre proprietà, e servono tutte e tre insieme:

- **risolvi, poi controlla** l'indirizzo che torna dal resolver, non l'hostname;
- **ricontrolla ogni hop** (`redirect: 'manual'` + ciclo tuo), schema compreso: un `302` da https
  a http consegna il file a chiunque stia sul percorso;
- **applica il tetto mentre il corpo arriva**, e per un file **rifiuta** invece di troncare — un
  JPEG tagliato è un asset corrotto salvato come se fosse intero.

In questo repo tutto ciò esiste già in `safeFetchBytes` (`tool-guard.ts`): **riusala, non
riscriverla.** Due copie di una guardia SSRF sono due guardie che divergono, e la seconda diverge
in silenzio. Se un chiamante ha bisogno di regole diverse (solo https, un tetto più alto, un altro
User-Agent) quelle sono *parametri* della guardia — mai un `if` prima della chiamata, che il ciclo
dei redirect non vedrebbe.

**Dove guardare per prima.** Le funzioni il cui URL lo sceglie un MODELLO: lì l'input è già
collegato a contenuto ostile, e il difetto smette di essere teorico.

**E il test che lo prova non è quello dell'esito.** Bufferizzare-e-poi-misurare restituisce lo
stesso rifiuto di fermarsi a metà: il test passa e non prova niente. Conta i pezzi che il lettore
TIRA — prima ne chiedeva 400 su un tetto di venti.

## Un fake che risponde alla domanda sbagliata nasconde il difetto che cercavi

**Segnale.** Uno stub di `fetch` fatto a mano: `headers: { get: () => 'image/png' }`, più un
`arrayBuffer()` e nessun corpo. Risponde `'image/png'` a `location` e a `content-length`, cioè
racconta una risposta che nessun server manderebbe mai — e il giorno che il codice sotto comincia
a leggere quegli header, o a leggere il corpo a stream, il test si rompe per il motivo sbagliato.

**Mossa.** Negli stub di rete usa una `Response` vera: `new Response(bytes, { status, headers })`.
Costa una riga in meno e non può mentire su un header che non hai previsto.

**Corollario sulle fixture.** Un URL di prova come `https://cdn.example` smette di funzionare nel
momento in cui la guardia RISOLVE l'host invece di leggerlo: il rifiuto arriva da `ENOTFOUND` e
non dalla proprietà sotto esame. Usa un indirizzo scritto per esteso (`https://93.184.216.34`):
`dns.lookup` lo restituisce senza interrogare nessuno, e resta pubblico.

## Un timeout nella suite completa non è un difetto finché non lo riproduci da solo

**Segnale.** `npm run test:unit` riporta `Hook timed out in 60000ms` o `Test timed out in
30000ms` su file che non hai toccato, e la stessa suite era verde un'ora prima.

**Cosa succede.** Il costo è il *transform* di Vite, non il test: con la cache fredda — o con
altri lavori pesanti sulla stessa macchina — il grafo di `$lib/agent/tools/index` supera da solo
il budget del `beforeAll`. Nella stessa sessione lo stesso file è passato in 53s e fallito a 60s
solo perché in parallelo girava un'altra suite.

**La mossa.** Prima di diagnosticare, isola: esegui il file DA SOLO, a macchina scarica. Se serve
la prova che il difetto non è tuo, salva le modifiche in una patch
(`git diff > /tmp/x.patch`, mai `git stash`), ripristina i sorgenti, riesegui: se fallisce anche
senza le tue modifiche, è ambiente. Il timeout del `beforeAll` scritto nel file vince sul flag
`--hookTimeout` della CLI, quindi per una diagnosi va alzato nel file e rimesso subito dopo.

## Un IPv6 può portarsi dentro un IPv4, e il divieto va all'indirizzo dentro

**Segnale.** Un classificatore di indirizzi privati che tratta l'IPv6 per come *comincia* —
`::1`, `^f[cd]`, `^fe[89ab]` — e l'IPv4 con le sue regole, senza che i due si parlino. Provalo
con `::ffff:127.0.0.1`: se risponde "pubblico", il buco c'è.

**Cosa succede.** `::ffff:127.0.0.1` (mapped), `2002:7f00:1::` (6to4) e `64:ff9b::7f00:1` (NAT64)
sono tutti modi di scrivere `127.0.0.1` dentro un IPv6, e l'indirizzo che viene chiamato davvero è
quello dentro. `dns.lookup(host, { all: true })` restituisce i record **AAAA verbatim**, quindi la
forma arriva alla guardia esattamente così: basta un AAAA su un nome pubblico. La forma con le
parentesi è rifiutata solo perché `URL.hostname` le tiene e la risoluzione fallisce — un rifiuto
per **effetto collaterale**, che sparisce il giorno che qualcuno normalizza l'hostname.

**Mossa.** Estrai l'IPv4 incapsulato e rimandalo alle regole IPv4, invece di allungare la lista
dei prefissi vietati: una lista si allunga a ogni forma nuova, e la forma nuova la scopri dopo che
ti è passata davanti. Espandi il `::` e leggi gli hextet per posizione — `::ffff:7f00:1` e
`0:0:0:0:0:ffff:7f00:1` sono lo stesso indirizzo e una regex sul prefisso ne vede uno solo.
Un IPv4 pubblico incapsulato deve restare pubblico: la regola è quella dell'IPv4, non un divieto
sul prefisso.

**E il test giusto non è quello del classificatore.** Quello prova la funzione; la proprietà che
conta è che `assertPublicUrl` rifiuti un host il cui **AAAA** è una di quelle forme — con
`lookup` sostituito perché restituisca `family: 6`. È il test che resta vero anche se domani il
rifiuto smettesse di arrivare dal ramo che lo produce oggi.

**Corollario generale.** Quando un rifiuto arriva "per fortuna" da un ramo diverso da quello che
dovrebbe produrlo (qui: «could not resolve» invece di «non è pubblico»), non è protezione: è una
coincidenza con la data di scadenza. Fissala in un test che nomina la proprietà, non il
meccanismo.
## Il file che leggi non è sempre il file che è in produzione

`https://mcp.dazero.co/.well-known/oauth-protected-resource` annunciava
`authorization_servers: ["https://dazero.co"]` mentre `authServerUrl()` in `cli/lib/config.ts`
— letto in questo repo, su `dev` e su `main` — restituisce `https://www.dazero.co`. Nessuna
delle due letture era sbagliata: il progetto Vercel che serve quel dominio (`dazero-cli`) è
agganciato al repo **pre-monorepo** `andreabuttarelli/dazero-cli`, il cui `authServerUrl()`
ritorna ancora l'apex, e la cui ultima deploy di produzione è di tre settimane prima
dell'import nel monorepo. Il codice giusto non è mai arrivato in produzione perché nessuno
deploya quel dominio da qui.

Segnale: la produzione contraddice il codice che hai appena letto, e il `git log` del file
mostra un solo commit — quello di import — senza traccia della modifica che stai cercando.
Mossa: prima di diagnosticare, chiedi a Vercel **da quale repo e da quale commit** è servito
quel dominio (`list_projects` → `link.repo`, `list_deployments` → `meta.githubCommitRepo`).
Una funzione letta in locale non è una prova su cosa gira: il repo di origine è parte della
domanda.

**La regola dietro**: quando un dominio del prodotto non è servito dal repo in cui stai
lavorando, il repo non può ripararlo — può solo smettere di regredire. Il test di contratto
serve comunque, perché il giorno in cui il dominio torna a essere servito da qui il difetto
non rientra; ma la riparazione è ripuntare il progetto, e va detta come tale invece di essere
spacciata per un fix di codice.
## Una colonna che la migration non ha mai creato si traveste da «brand non trovato»

**Segnale.** Una lettura che «non può fallire» torna `null` per tutti — non per un tenant, non a
intermittenza: per tutti — e la superficie sopra risponde con un errore di chi chiama (404, «Brand
not found»). La suite è verde, perché il client Supabase è mockato e un mock non ha uno schema.

**Cosa succede.** `orgBillingForBrand` seleziona `plan, stripe_customer_id, stripe_subscription_id`
da `organizations`. In produzione quelle colonne non ci sono: la migration `20260903190000_org_billing_schema.sql`
non è mai stata applicata, perché i deploy di questo repo non applicano migration. PostgREST
risponde 400, `supabase-js` **risolve** con `{ data: null, error }`, la funzione ignora `error` e
restituisce `null`, e il chiamante legge quel `null` come «questo brand non ha un'org». Il bottone
del portale su `/app/billing` risponde 404 a chiunque, e sembra un problema di permessi.

**La mossa.** Prima di diagnosticare il codice, `node scripts/schema-drift-check.mjs`: è in sola
lettura, punta alla produzione senza paura, ed esce 1 con l'elenco delle colonne che il codice
nomina e il database non ha. Va eseguito **dopo ogni migration scritta e prima di ogni PR che
tocca il database** — non solo quando qualcosa è già rotto. Un `select` di colonne che potrebbero
non esistere non è mai «non può fallire»: o si legge `error`, o il difetto arriva travestito da
colpa di chi chiama.

## Una patch «scaduta» può esserlo solo sulla tua macchina

**Segnale.** `patch-package` dice `Patch was made for version: X / Installed version: Y`, con Y più
nuova. Sembra ovvio: la dipendenza è andata avanti, la patch è da buttare.

**Cosa succede.** In questo repo ci sono due lockfile: `package-lock.json`, tracciato, che la CI usa
con `npm ci`, e `bun.lock`, non tracciato, che vive sulla macchina di chi ha lanciato `bun install`.
Divergono. Il primo pinnava `@ai-sdk/harness@1.0.87` — esattamente la versione della patch — mentre
bun aveva risolto la 1.0.101. La patch era **viva per tutti tranne che lì**, e cancellarla ha fatto
diventare rossa la CI e ha tolto due comportamenti veri: le scritture in blocco di `writeSkills`
(6,9 secondi di attesa) e la conservazione delle parti immagine nell'adattatore pi, che senza patch
**degrada in silenzio** invece di fallire.

**Mossa.** Prima di dichiarare scaduta una patch, leggi la versione nel lockfile **tracciato**, non
quella in `node_modules`. Se coincide con quella della patch, la patch è viva e il problema è
l'install che hai davanti.

**Corollario, e qui è il punto.** Tre errori nello stesso blocco sembravano tre conferme
indipendenti: due dicevano «la patch non applica», il terzo «il pacchetto non c'è». Erano tre
sintomi di **una causa sola** — l'albero di `node_modules` rotto — e nessuno dei tre parlava delle
patch. Dopo un `npm install` pulito applicano tutte e tre. Più errori insieme invitano a
concludere; guarda invece se hanno un antenato comune.

## Un ciclo di import tenuto in piedi dall'ordine cade quando togli un import morto

Cancellato `genWithRetry` — zero chiamanti — e con lui l'`import` che stava alla **riga 2** di
`content-preview/images.ts`. Il server ha smesso di partire: `500` su ogni rotta, e nei log
`[vite] The dependency module is not yet fully initialized due to circular dependency`.

Il ciclo non l'avevo creato io. Era già lì, e si chiudeva così:

```
referrals → credits → scheduler → director → content-preview → caption-quality
    ↑                                                                │
    └───────────────── blog-site ◄─── images ◄───────────────────────┘
```

`images.ts` importava `blog-site.ts` per **una funzione pura di cinque righe** (`firstLogoUrl`,
che legge il primo logo da un array), e `blog-site.ts` è il blog pubblico intero: Marked, client
admin, referral. Finché la riga 2 tirava dentro `plan-pipeline` per primo, i moduli si
inizializzavano in un ordine in cui il cerchio si chiudeva dopo che i pezzi che servivano erano
già pronti. Togliere quell'import ha cambiato l'ordine, e basta.

**Segnale**: una cancellazione di codice morto — un import inutilizzato, una funzione senza
chiamanti — fa comparire `circular dependency` su moduli che non hai toccato. Il file nell'errore
(qui `referrals.ts`) non è il colpevole: è solo dove il cerchio si è chiuso per primo.

**Mossa**: non rimettere l'import morto, e non spostare la cancellazione. Trova il ciclo leggendo
in ordine i `Error when evaluating SSR module` nel log — sono la catena, dall'ultimo al primo — e
**taglialo dove il pezzo condiviso non ha dipendenze**: `firstLogoUrl` è finita in
`$lib/brand-fields.ts`, che è un foglio (zero import) fatto apposta per le funzioni pure sui campi
del brand. Un modulo pesante importato per un helper puro è sempre l'anello da tagliare.

**E la lezione più larga**: un ciclo che regge solo grazie all'ordine di inizializzazione è già
rotto, semplicemente non te l'ha ancora detto. Vale la pena scoprirlo togliendo un import morto in
un pomeriggio, invece che aggiungendo una riga a un file qualunque un venerdì.

**Il controllo che l'ha preso, e quello che non l'avrebbe preso**: `npm run dev` sulla rotta vera.
I 7.289 test unitari erano verdi, `svelte-check` non aveva niente da dire, e il build non era
ancora stato provato. Un ciclo di inizializzazione si vede solo eseguendo — è precisamente il
motivo per cui il cancello del browser non è sostituibile con una suite verde.

## Un mock incompleto non fa fallire un test: fa cadere la suite, e a intermittenza

CI rossa con **7.309 test verdi su 7.309**. Il job falliva su un `Unhandled Rejection`:
`TypeError: supabase.rpc is not a function`, con dentro `home-redirect.test.ts` un file che il
commit non aveva toccato. In locale non si riproduceva.

La catena: `+layout.server.ts` lancia `loadDeferred`, una promessa che **nessuno attende** (SvelteKit
la trasmette in streaming). Il mock supabase del test rispondeva a `from()` con un Proxy che
accetta qualunque metodo — l'autore il rischio l'aveva previsto, e l'aveva scritto nel commento
sopra — ma non rispondeva a `rpc()`. Dentro il differito ci si arriva:
`remaining()` → `getCreditsUsage()` → `fetchStripePeriodStart()` → `supabase.rpc(...)`.

Quindi il rifiuto c'era sempre. Quello che cambiava era **se atterrava prima che il run finisse**,
e quello dipende da quanti file di test esistono e in che ordine vitest li distribuisce. Il commit
ne aveva rimosso uno e aggiunto un altro: abbastanza per spostare la schedulazione e far uscire
allo scoperto un guasto che era lì da prima.

**Segnale**: `Test Files N passed`, `Tests M passed`, e il job rosso lo stesso, con `Errors 1` e un
`Unhandled Rejection` che nomina un file che non hai toccato. Un `grep` su `FAIL|Tests ` nell'output
locale **non lo vede**: la riga da cercare è `Errors` / `Unhandled`.

**Mossa**: completare il mock alla fonte (`rpc: () => chain`, come `from`), non inseguire l'ordine
dei test e non ritentare il job sperando che vada. Un mock che copre solo i metodi che il percorso
felice usa è una bomba a orologeria: il primo cambiamento di schedulazione la innesca, e il file
che esplode non è quello che l'ha piazzata.

**La regola dietro**: dove il codice lancia una promessa che nessuno attende, un mock parziale non
degrada — abbatte tutto il processo. O il mock risponde a qualunque cosa (Proxy), o quel percorso
va atteso e asserito.

## `set role` non è `auth.role()`: una security-definer interrogata da psql risponde zero

Verificando che `sum_org_ai_cost_usd` contasse finalmente una riga senza brand, la funzione ha
risposto **0** mentre la stessa somma scritta a mano sulla tabella rispondeva `0.033646`. Sembrava
esattamente il difetto che stavo chiudendo — la migration non applicata, o il `left join` che non
teneva.

Non era né l'una né l'altro. La funzione porta una guardia:

```sql
and ( auth.role() = 'service_role' or p_org_id in (select public.auth_org_ids()) )
```

`auth.role()` legge il **claim del JWT** (`request.jwt.claims`), non il ruolo Postgres. Da psql
quel claim non c'è, quindi la guardia è falsa per ogni riga, il `where` non ne seleziona nessuna e
`coalesce(sum(...), 0)` restituisce uno zero perfettamente legittimo. `set role service_role` non
cambia niente: è l'altro concetto di ruolo.

**Segnale**: una funzione `security definer` sotto RLS risponde `0` o zero righe da psql, mentre la
query equivalente scritta a mano risponde. Nessun errore, nessun permesso negato — solo un vuoto
che si legge come un difetto della funzione.

**Mossa**: mettere il claim prima di chiamarla, nella stessa sessione.

```sql
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select public.sum_org_ai_cost_usd(...);
```

**La regola dietro**: una funzione che decide chi può vedere cosa va interrogata con l'identità che
avrà in produzione. Interrogarla senza è come chiamarla da un utente anonimo e concludere che la
tabella è vuota — e la conclusione sbagliata qui è la peggiore possibile, perché «somma zero» è
proprio la forma del difetto che si sta cercando.

## Un test rosso può importare `bun`, non `bun:test` — e vitest non ha un alias per quello

In un worktree pulito la suite chiude con `Test Files 2 failed | 664 passed` e **`Tests 7387
passed`, zero test falliti**: i due file non falliscono, non si caricano proprio. Uno è
`hooks.server.test.ts` (manca `.env`, già qui sopra). L'altro è `cli/mcp/vercel-config.test.ts`:

```
Failed to load url bun (resolved id: bun) in cli/mcp/vercel-config.test.ts
```

`vite.config.ts` aliasa `bun:test` → `vitest`, che è ciò che fa girare i test della CLI sotto
vitest. Ma quel file importa anche `import { $ } from 'bun'` — il **runtime**, non il framework di
test — e per quello non c'è alias possibile: è l'eseguibile bun.

**Segnale**: `Test Files N failed` con `Tests M passed` e **zero** `×`. I file non hanno test
rossi, hanno un import che non risolve. Cerca `Failed to load url`, non `FAIL`.

**Mossa**: prima di attribuirsi il rosso, `git log -1 <file>` — se non l'hai toccato tu,
riproducilo sul checkout principale. E poi **aggiustalo**, perché blocca la CI di tutti: in questo
caso `$` serviva a una riga sola (`git ls-files`), e `execFileSync` da `node:child_process` la fa
girare sotto entrambi i runner.

**La regola dietro**: un file di test che vive sotto due runner può usare solo ciò che entrambi
hanno. `bun:test` ha un alias; il **runtime** `bun` no, e non può averlo — è un eseguibile.
## Un client service role più un identificatore che arriva da fuori

**Segnale.** Da qualche parte c'è `createAdminClient()` — o, sul percorso a chiave API, il
`supabase` che `authenticate()` restituisce, che è la stessa cosa con un altro nome — e nella
stessa funzione c'è un id preso da `params`, dal corpo della richiesta, o da un `formData`. Il
codice attorno ha l'aria protetta: un `.eq('brand_id', …)` da qualche parte, un `canEnter`, un
404 sul brand. Sembra a posto, e in quattro casi su quattro non lo era.

**Cosa succede.** `service_role` ha `bypassrls=true`: le policy non vengono nemmeno valutate.
Quindi la protezione è solo quella scritta a mano, e si rompe in tre modi che sembrano diversi e
sono lo stesso:

1. **Il `WHERE` è scopato, il bersaglio no.** L'update sull'articolo porta `brand_id`, la delete
   sui tag che segue no. La riga vicina protetta fa sembrare protetta anche quella dopo.
2. **Il `WHERE` è scopato, il `SET` no.** Il corpo grezzo finisce nell'update: la riga si trova
   nel tuo brand e si riscrive col `brand_id` di un altro.
3. **Non c'è nessun `WHERE` da scopare: il tenant È il valore che arriva da fuori.**
   `insert({ brand_id: body.brandId })`. Qui non attraversa il dato, attraversa il **conto** —
   `credits.ts` somma quelle righe di `ai_calls`, quindi il consumo di uno lo paga un altro.

E il fallimento è muto in tutti e tre: **zero righe toccate non è un errore per PostgREST**,
quindi un update scopato che non trova niente lascia `error` nullo e il codice prosegue fino alla
scrittura non scopata che gli sta dietro. Un endpoint che risponde `200 {"ok":true}` su una riga
che non ha toccato è la stessa disonestà, un gradino più in basso.

Perché nessuno se n'era accorto: il cancello che sembrava un confine non lo era. `canEnter` si
descrive da sé come *«una porta commerciale, non un confine di sicurezza»* — chi leggeva la route
vedeva un `403` in cima e smetteva di cercare.

**La mossa.** `src/no-cross-tenant-writes.test.ts`, tre regole sul sorgente, una per forma. Non
sono state scritte per essere verdi: ognuna è stata provata sul sorgente **prima** della
correzione e ha trovato il proprio difetto lì — 1, 1 e 6 occorrenze. Una guardia che non è mai
stata rossa non dimostra niente, e ne abbiamo trovate cinque così in una sola giornata.

Niente allowlist: la prima regola incontra sette scritture di quella forma e sei sono sane, ma
un'allowlist da sei voci diventa un timbro alla settima. Le sei si sdoganano sul merito — una
lettura scopata che torna indietro, o `updateBrandRow`/`deleteBrandRow`, che contano le righe che
hanno toccato. Un update scopato che nessuno conta **non** vale come prova: quella riga sola è la
differenza fra la regola e un placebo.

Per il caso 3 la verifica sta in `ownsBrand` (`access.ts`): gira la domanda al database col client
dell'utente, dove le policy di `brands` rispondono con la stessa regola che `loadBrandForUser`
riapplica a mano. Un client non marchiato `markRlsScoped` riceve `false` — il default è il
rifiuto, così un percorso nuovo che si dimentica di marchiarsi resta chiuso invece di aprirsi.

Quattro occorrenze trovate solo perché qualcuno è andato a cercarle: la quinta arriverà, e allora
il costo di questa lezione è già stato pagato.
## Una policy permissiva può solo aggiungere accesso, e quella nata dalla dashboard non è in nessun file

Un red team ha scritto un file nella cartella di un altro utente sul bucket `media`, con un account
autoregistrato. In `supabase/migrations` non c'era niente di sbagliato: `media insert own folder`
(0004) chiedeva `(storage.foldername(name))[1] = auth.uid()::text` dal primo giorno. Accanto, creata
a mano dalla dashboard e in nessun file del repo, c'era `Allow authenticated uploads to media
bucket` — `with check (bucket_id = 'media')`, nessuna condizione sulla cartella.

**Segnale**: la policy stretta esiste, la leggi, sembra giusta, e l'attacco passa lo stesso. Oppure:
`npm run db:migrate` su un database pulito produce uno schema che si comporta **diversamente** dalla
produzione, e nessuno dei due è rotto.

**Mossa**: quando una policy «non difende», non rileggerla — **elencale tutte**, sullo stesso
oggetto:

```sql
select policyname, roles::text, cmd, qual, with_check
from pg_policies where schemaname = 'storage' and tablename = 'objects';
```

e confronta l'elenco con quello che le migration creano. Vale anche per i bucket
(`storage.buckets`): `email-assets` esiste in produzione e in nessuna migration.
`scripts/schema-drift-check.mjs` guarda tabelle e colonne, **non** policy e bucket.

**La regola dietro**: le policy permissive si sommano in **OR**. Una policy permissiva non può
restringere niente — la più larga vince sempre, e ogni policy stretta che le sta accanto è
decorativa. Quindi «aggiungo una policy più stretta» non è mai una fix: la fix è togliere la larga.
E un test che verifica una policy deve prima **ricreare la deriva** che la produzione ha davvero,
altrimenti misura un database che non è mai esistito e passa mentre il buco resta aperto.

## Una policy RLS vincola la riga, non la colonna

`profiles` aveva due policy e basta, e la seconda diceva `for update using (id = auth.uid()) with
check (id = auth.uid())`. Letta di corsa sembra completa: «puoi scrivere solo la tua riga». È vera,
ed è insufficiente — perché la riga contiene `approved_at`, che è il cancello della beta chiusa, e
`with check` non ha niente da dire su QUALE colonna stai scrivendo. `PATCH
/rest/v1/profiles?id=eq.<sé> {"approved_at":"..."}` risponde 200. La stessa forma su
`organizations` (`org owner all`, `ALL`, `owner_id = auth.uid()`) vale soldi: `plan = 'pro'` porta
la quota da 400 a 11.250 crediti senza passare da Stripe, perché `resolveOrgBilling` legge
`organizations.plan` per primo e non lo confronta con niente.

**Segnale**: una tabella con una policy `ALL` o `UPDATE` senza restrizione di colonna, e fra le
colonne almeno una che **decide un diritto** invece di descrivere un dato — `approved_at`, `plan`,
`status`, `activated_at`, `stripe_subscription_id`. Il confine che manca non è fra tenant: quello
regge. È fra ciò che un utente **possiede** e ciò che un utente **può decidere di sé**, e non
somiglia a un'intrusione perché è il proprietario che modifica il proprio oggetto — motivo per cui
un red team che attacca il confine fra clienti non lo trova.

**Mossa**: il livello che sa distinguere le colonne è il GRANT, non la policy. `revoke update on
<t> from authenticated` e poi `grant update (<colonne>) on <t> to authenticated`, con lo stesso
gesto su `insert` — una policy `ALL` lascia anche NASCERE una riga già `pro`. E l'elenco sta in UN
posto per tutte le tabelle, non uno per tabella: tre registri in tre file divergono al primo
cambiamento, e divergono in silenzio.

**La regola dietro**: quando si aggiunge una colonna, la domanda «chi la decide?» va posta prima,
non dopo. Il grant per colonna la pone da solo — una colonna nuova nasce non scrivibile, e il
percorso che ne ha bisogno si rompe subito e a voce alta. Il contrario (nasce scrivibile, e si
scopre quando qualcuno la usa) è il difetto che si è pagato qui due volte.

## Un `revoke` in una migration non è uno stato: è un evento

Le quattro `SECURITY DEFINER` senza controllo nel corpo — `brand_provider_spend_usd`, le tre
`agent_kit_*` — hanno tutte la loro `revoke ... from public, anon, authenticated` scritta nella
migration che le ha create. In produzione ha attecchito: otto combinazioni su otto false, verificate
con `has_function_privilege`. Sullo stack self-hosted locale, stesse migration, **otto su otto
vere**: `proacl` mostra `=X/...`, cioè PUBLIC con `execute`, su tutte e quattro.

**Segnale**: due database che dicono di avere le stesse migration applicate e rispondono in modo
diverso a `has_function_privilege('anon', '<fn>(...)', 'execute')`. Il record in
`app_schema_migrations` dice che il file è passato, non che il suo effetto è ancora lì: un
ripristino, una dashboard, uno strumento che ricrea la funzione e le rimette i grant di default
lasciano il record intatto e l'ACL no — e `db:migrate` non ripasserà mai su quel file.

**Mossa**: il grant si rimette, ma non è la difesa. La difesa è il filtro DENTRO il corpo, che
regge anche se il grant torna — la forma è in `20260905120000_secdef_least_privilege.sql`. E lo
stato vero si guarda in `pg_proc.proacl`, non nell'elenco delle migration applicate;
`npm run test:privileges` fa esattamente quella domanda contro un Postgres vero.

## `Test Files 1 failed` con `Tests 0 failed` è un worktree senza `.env`

Un worktree nuovo si porta dietro il codice, non l'ambiente. Senza `.env`, `hooks.server.ts`
esplode a tempo di import — `new URL(publicEnv.PUBLIC_SUPABASE_URL)` su una stringa vuota è
`TypeError: Invalid URL` — e `src/hooks.server.test.ts` non arriva a collezionare un solo test.

**Segnale**: il riepilogo si contraddice — `Test Files 1 failed | 681 passed` accanto a
`Tests 7516 passed`, zero test rossi. Un file che fallisce senza test falliti non è
un'asserzione: è un modulo che non si è caricato. Cercare l'asserzione rotta è tempo buttato.

**Mossa**: `cp <checkout-principale>/.env .env` nel worktree, come già si fa con `node_modules`
(stessa famiglia di trappola, poco sopra in questo file). E prima di dare la colpa al proprio
diff: `git diff --name-only origin/dev...HEAD` sul file incriminato — se non lo tocchi, non è tuo.
## Chiudere una tabella alla sessione non la chiude a una chiave API

`20261114_*` toglie ad `authenticated` ogni scrittura su `orgs_members`, `api_keys`, `node_runs`…
e il percorso più largo restava aperto: `/api/v1/org/rows` con una chiave `feega_…` gira con la
service role (`org-data/auth.ts`), impone solo `org_id`, e un member con una chiave in scrittura
si metteva owner con un `update_row`. Nessuna policy lo vede, perché la service role non le legge.

**Segnale**: un tool generico che scrive «qualunque tabella dell'org» e un `authority.kind ===
'service'` nello stesso percorso. **Mossa**: dopo ogni grant/policy, cerca chi scrive la stessa
tabella con la service role (`grep -rn "createServiceRoleDb\|createAdminClient"` e i tool
generici) e chiudi anche lì — qui `SERVER_WRITTEN_TABLES` in `org-data/tables.ts`. E per provare
la policy vera, `npm run test:billing-rls` carica in pglite l'intera `supabase/baseline` più le
migration successive: bastano gli stub di `auth`, `storage`, `realtime`, `stripe`, un
`jsonb_matches_schema` finto e `vector(1536)` letto come `text`.

## Un errore di scrittura non ha lo stesso codice del suo gemello in lettura

**Segnale.** Un ripiego copiato dal codice di lettura non scatta mai: il caso che doveva coprire
arriva, e il tool risponde con l'errore grezzo invece che col rimedio. Qui: `insert_row` doveva
riprovare senza `brand_id` sulle tabelle che non ce l'hanno, la condizione era `code === '42703'`
copiata da `query`, e ogni insert su `profiles` moriva dicendo «la colonna brand_id non esiste».

**Cosa succede.** PostgREST risolve i nomi di colonna in due posti diversi. In un **filtro** li
manda a Postgres, che risponde **42703**. Nel **corpo di una scrittura** li cerca nella propria
schema cache, e risponde **PGRST204** (`Could not find the 'x' column of 'y' in the schema cache`)
senza aver mai interrogato il database. Sono lo stesso fatto per chi scrive il codice e due codici
diversi sul filo, e il secondo non esiste affatto nel percorso di lettura da cui si copia.

**La mossa.** La domanda «questa tabella ha quella colonna?» si scrive **una volta sola**, in una
funzione che accetta entrambi i codici. Scritta due volte diverge alla prima, e diverge in silenzio:
il ramo mai preso non fallisce, semplicemente non c'è. E il caso si prova col codice VERO — un client
finto risponde quello che gli si dice, quindi un test scritto sul codice sbagliato è verde per
costruzione.

## `head: true` su una richiesta PostgREST si porta via anche il corpo dell'errore

**Segnale.** Un rifiuto che non si riconosce: `{"error":"db_error","message":""}`, senza codice e
senza testo, su una chiamata che poco prima funzionava.

**Cosa succede.** `select('*', { count: 'exact', head: true })` è la forma ovvia per contare senza
trasferire righe — PostgREST manda un `HEAD` e il conteggio sta in `Content-Range`. Ma un `HEAD`
**non ha corpo**, e il corpo è dove PostgREST mette `{code, message, details, hint}` quando la
richiesta fallisce: `supabase-js` consegna un errore con tutti i campi vuoti. Il conteggio riesce
benissimo; è il fallimento a diventare muto, quindi la sonda sembra corretta finché tutto va bene.

**La mossa.** Contare con `count: 'exact'` e `.limit(1)`. Una riga di traffico è il prezzo di un
messaggio d'errore leggibile, e un rifiuto anonimo costa molto di più: non si riconosce, quindi non
si spiega, quindi il giro dopo è identico al primo.

## Un vincolo nuovo rende raggiungibile ogni `catch` muto sulla stessa tabella

**Segnale.** Una funzione che ha sempre funzionato comincia a perdere dati, e nel diff del giorno
in cui è cambiata non c'è. Il commit che l'ha rotta è quello che ha aggiunto un `CHECK` a una
tabella che quella funzione scrive — e quel commit, da solo, era corretto.

**Cosa succede.** `sync_products` cancellava il catalogo del brand e poi inseriva quello nuovo,
senza leggere l'`error` di nessuna delle due scritture:

```ts
await supabase.from('products').delete().eq('brand_id', brand.id);
await supabase.from('products').insert(products.map(...));
return json({ ok: true, platform, synced: products.length });
```

Per mesi è stato un difetto **latente**: l'insert passava quasi sempre, quindi il `delete` senza
rete non si vedeva. Poi sono arrivati i `CHECK` su `products` — `products_title_check`,
`products_url_check`, `products_images_shape`, `products_text_len` — e i titoli e gli URL li
prende uno scraper da un sito che non controlliamo. Un prodotto senza titolo, o con `example.com`
invece di `https://example.com`, adesso fa fallire l'insert; ed è un INSERT solo con tutte le
righe, che in Postgres è atomico: **una riga malformata su quaranta e non ne entra nessuna**. Il
catalogo è già cancellato, e la risposta dice `synced: 47`.

Nessuna delle due PR poteva vederlo. Quella dei vincoli guardava se i valori erano validi, non chi
leggeva l'errore quando non lo erano. Quella della sincronizzazione è di mesi prima, quando quel
fallimento non esisteva. **Le due cose si scrivono in PR diverse, da persone diverse, e la
combinazione non è il diff di nessuna delle due.**

**La mossa, in tre parti.**

1. **Quando aggiungi un vincolo a una tabella, cerca chi ci scrive senza leggere l'`error`.** È
   un `grep` sulla tabella, non una revisione: `from('<tabella>')` seguito da `insert`, `update`,
   `upsert` o `delete` di cui nessuno guarda l'esito. Quella lista è l'elenco dei difetti che il
   tuo vincolo ha appena reso raggiungibili, e va nella stessa PR o in quella subito dopo.
2. **Cancellare e riscrivere non si fa in quest'ordine.** PostgREST non ha transazioni, quindi
   `delete` + `insert` sono due viaggi e il fallimento del secondo lascia fatto il primo. Si
   inserisce prima e si cancella il vecchio dopo: un insert che fallisce lascia il catalogo di
   prima esattamente dov'era. Per un istante esistono entrambi gli insiemi — va verificato che
   nessun vincolo unico lo vieti e che i lettori siano `select`, ma un conteggio doppio per una
   frazione di secondo non si paragona a un catalogo perso.
3. **La riga malformata non deve far cadere le altre, e non si scarta in silenzio.** Il lotto che
   fallisce si ritenta riga per riga: chi passa entra, chi no torna al chiamante **col motivo che
   ha dato il database**. I vincoli non si riscrivono in TypeScript per filtrare prima — una
   regola scritta in due posti diverge al primo cambiamento della migration, e qui il posto giusto
   è uno solo: la migration li dichiara, Postgres giudica.

**Perché il test non è in vitest.** La suite mocka Supabase e un insert finto accetta qualunque
cosa, quindi il vincolo lì è verde per costruzione. Che i `CHECK` mordano davvero lo prova
`scripts/constraint-harness.mjs` contro un Postgres vero. Quello che invece vitest **può** provare,
ed è il difetto vero, è l'**ordine**: con la scrittura che fallisce, il catalogo di prima deve
essere ancora in tabella e la risposta non deve dire `synced`. Un test del solo percorso felice non
vede niente di tutto questo — è per quello che il difetto è arrivato fin qui con la suite verde.

---

## Un mock che finge il trasporto sbagliato è una suite verde su codice mai eseguito

**Il segnale.** Un test che mocka un fornitore e passa, ma impiega **secondi** invece di
millisecondi. Il tempo è la spia: se il mock intercettasse davvero, non ci sarebbe niente da
aspettare. Quei secondi sono la rete vera, chiamata da un ramo che nessuno stava guardando.

Successo due volte nella stessa sessione, sullo stesso file. Prima il commento in cima a
`craft-floor.test.ts` lo raccontava già: *«prima si fingeva `{ endpoint: 'google' }` — un endpoint
che il registro non sa produrre — e si leggevano i prompt dal ramo Google, che nessuna richiesta
poteva raggiungere»*. Poi di nuovo, spostando gli stessi test da kie a OpenRouter: la rotta finta
diceva `openrouter`, ma il bivio vero si sceglie **sul modello**, e nano-banana passa dall'API
immagini, cioè da un secondo trasporto che il mock non copriva.

**Cosa ha nascosto.** Il ramo non misurato tornava il render **senza passare da `review()`**,
mentre gli altri due lo chiamavano. Il cancello che blocca il logo del brand stampato su un capo
d'abbigliamento era scavalcato su ogni modello servito da quell'API. Il test che lo prende era
già scritto e già rosso — asseriva contro un mock che il codice non raggiungeva più, e nessuno
poteva vederlo finché il mock non è stato rimesso sul percorso giusto.

**La mossa.**

1. **Quando un bivio si sceglie su un dato e non sulla rotta, il test finge TUTTI i rami.** Un
   `route: () => 'openrouter'` non basta se poi è `imageModelSpec(model)?.openrouterImages` a
   decidere la porta. Fingerne uno solo misura il prompt del ramo che non è stato preso.
2. **Il tempo del test è un'asserzione implicita: leggilo.** Millisecondi = intercettato. Secondi
   = stai pagando una chiamata vera, e quello che credi di misurare non è quello che misuri.
3. **Quando due rami fanno la stessa cosa e uno ha un passaggio in più, è il ramo corto il
   difetto** — non la simmetria da ripristinare per eleganza. Qui `review()` mancava, e mancava
   sul ramo che stava prendendo tutto il traffico.

---

## `res.ok` non dice che una action ha salvato

**Il segnale.** Il client dichiara successo a ogni operazione, e la tabella resta vuota. Nessun
errore da nessuna parte: né in console, né nei log del server, né in Postgres. Scoperto solo
guardando il conteggio delle righe — 1 tela, 0 tile, dopo giorni di trascinamenti.

**La causa, in due strati che si coprono a vicenda.**

1. `fetch('?/move', { method: 'POST', body: fd })` **non è una chiamata a una action.** Senza
   l'intestazione `x-sveltekit-action`, SvelteKit lo tratta come l'invio di un form non
   potenziato e risponde **303 verso la pagina**. `fetch` segue i redirect da solo, quindi torna
   l'HTML della pagina con `res.ok === true`. La action non è mai stata invocata.
2. Anche invocandola, **una action risponde 200 anche quando rifiuta.** L'esito sta nel corpo
   (`type: 'success' | 'failure' | 'error'`), da leggere con `deserialize` di `$app/forms`. E
   rifiutare con `json({...}, { status: 400 })` non basta: è una `Response`, non un esito di
   action, e `deserialize` la legge come successo. Il rifiuto si dichiara con `fail()`.

**La mossa.**

- Una action chiamata a mano vuole **l'intestazione** e la **lettura del corpo**. Due cose, non
  una: con la sola intestazione si leggono i fallimenti come successi, con la sola
  deserializzazione si legge l'HTML di una pagina.
- **`res.ok` su una action non è un'asserzione.** Vale 200 quando salva, 200 quando rifiuta e 200
  quando non è stata nemmeno chiamata: i tre casi che serve distinguere sono esattamente quelli
  che confonde.
- **Il test che lo prende non è sul server.** `saveCanvasPositions` aveva dieci test verdi e
  funzionava: il difetto stava nel fatto che nessuno la chiamava. Quando una scrittura "non
  arriva", **conta le righe** prima di leggere il codice che le scrive — è la misura che dice se
  stai cercando nel posto giusto.

## Una rinomina globale spegne i valori che i clienti hanno già in mano

`anomalia.so` è diventato `dazero.co` con una sostituzione a testo su 562 file. Due punti non
erano prosa, e la sostituzione cieca li ha rotti senza che niente diventasse rosso.

**Il segnale.** Un `grep` del nome vecchio torna 0 e la suite non peggiora, ma un valore che
vive FUORI dal repo — una chiave emessa, un file in `~/.config`, un cookie, una riga già
scritta a database — continua a portare il nome vecchio. Nessun test lo vede, perché nessun
test possiede quel valore.

**La mossa.**

- **Un prefisso già emesso si aggiunge, non si sposta.** `cli-auth.ts` riconosceva `anomalia_`
  e, di fianco, `021_live_`: il prefisso di una rinomina precedente, tenuto apposta. La
  sostituzione ha riscritto il primo e lasciato il secondo, e ogni chiave in mano ai clienti
  sarebbe caduta in 401 — un guasto muto, perché un 401 sembra una chiave sbagliata, non una
  rinomina. La presenza di un prefisso legacy accanto a quello nuovo **è la prova che il
  problema si era già presentato**: leggila come tale invece di sostituirla.
- **Prima di sostituire, cerca i confronti su letterali**, non solo le occorrenze:
  `grep -nE "(startsWith|includes|===)\s*\(?\s*['\"][^'\"]*<nome>"`. Un letterale dentro un
  confronto è un valore che qualcuno possiede altrove; una stringa in prosa no.
- **Il minuscolo del marchio vale in prosa, non dove decide la lingua.**
  `class Anomalia < Formula` è diventato `class dazero < Formula`: Ruby vuole la costante
  maiuscola, e la formula Homebrew non è coperta da test perché non è codice che gira qui — si
  sarebbe rotta al primo `brew install`. Dopo una rinomina case-preserving, ricontrolla le
  posizioni dove la maiuscola è sintassi: dichiarazioni di classe, componenti, costanti.

### Un bucket Storage creato a mano nel dashboard non esiste sul prossimo progetto
Ogni run immagine del canvas falliva `store_failed`, sempre — il modello rispondeva (40-70s
reali), il deposito no. `select id from storage.buckets` sul progetto nuovo
(`klnswzhhgrqvbfjzioul`) tornava **zero righe**: né `brand-knowledge` (la cui migration,
`0021_brand_documents.sql`, è scritta per il database vecchio e non è mai stata riapplicata al
nuovo) né `canvas-assets` (mai avuta una migration — creato a mano nel dashboard secondo
MIGRATION_PLAN.md fase 2, lo stesso difetto che `20260905140000_storage_tenant_isolation.sql`
documenta già per `media` ed `email-assets`). Un `create bucket` dal dashboard vive SOLO su quel
progetto: la prossima volta che qualcuno punta il codice a un progetto Supabase pulito — un nuovo
ambiente, un branch di sviluppo, un progetto ricreato dopo un incidente — ogni scrittura che
presume quel bucket fallisce dal primo secondo, silenziosamente se l'errore non è propagato (v.
sotto). Segnale: OGNI operazione su un percorso torna lo stesso errore generico, e
`select * from storage.buckets` (letto in sola lettura, zero rischio) torna una riga in meno di
quante ce ne aspetti. Mossa: `insert into storage.buckets (...) on conflict do nothing` +
le sue policy vanno SEMPRE in una migration versionata, mai solo nel dashboard — è la stessa
regola di ogni altro oggetto dello schema, e qui costa un prodotto che sembra funzionare
(il turno termina, nessuna eccezione) e non produce mai niente.

**E l'errore di storage va propagato, non schiacciato su un token generico.** La catena
`storeBrandMediaBytes → storeDrawing → handOverImage/depositImage → runImageJob` restituiva
`{ error: message }` al primo livello e un `null` nudo a ogni livello sopra: un bucket assente,
una scrittura respinta dalla RLS e un campo del provider mancante finivano tutti sullo stesso
`store_failed`, e da UI erano indistinguibili. Mossa: ogni funzione che può fallire per più di un
motivo torna QUALE motivo, fino al punto che lo scrive per chi guarda — un token enum senza un
messaggio accanto è debuggabile solo da chi ha il database aperto.

### Un `select`/`insert` su una colonna non ancora migrata risponde 42809, non 42703
Il loop mode aggiungeva `nodes_connections.mode` — pensata, testata, scritta in una migration
(`20260923_loop_nodes.sql`) — e il codice la leggeva/scriveva già, prima che qualcuno applicasse
quella migration. Ogni apertura della tela finiva 500: non il 42703 ("colonna inesistente") che
ci si aspetterebbe, ma **42809**, perché Postgres ha una funzione aggregata ordinata che si
chiama anche lei `mode` — `select ... mode` senza la colonna risolve sul nome della funzione, non
su un errore di colonna mancante. Lo stesso identico guasto sarebbe stato invisibile a un
`grep` per "colonna non esiste": il messaggio non lo dice.

Segnale: un `SELECT`/`INSERT` che nomina esplicitamente una colonna appena aggiunta a una
migration rompe OGNI riga letta da quella tabella, non solo quelle che userebbero il campo nuovo
— e se il nome scelto coincide con una funzione SQL, l'errore mente sulla causa.

Mossa, diventata regola per il resto del task: **il codice vivo non dipende MAI da una
migrazione non ancora applicata.** Si scrive la migration, si scrive il repo/adapter che la
userà, ma la SELECT/INSERT reale resta com'era (default sicuro, es. `mode: 'fixed'` sempre)
finché la migration non è confermata applicata — con i test che coprono il comportamento nuovo
marcati `it.skip('... [in attesa di <nome_migration>.sql]')`, non cancellati: il nome della
migration nel titolo del test è quello che dice a chi la riattiva cosa sbloccare. `node scripts/
schema-drift-check.mjs` confronta col database VERO prima di ogni commit che tocca lo schema —
va eseguito prima di fidarsi che una colonna nuova sia già leggibile, non dopo che va in
produzione.

### Una guardia `auth_org_ids()` in una funzione SECURITY DEFINER azzera le chiamate del server
Segnale: una RPC restituisce 0 o vuoto con la chiave di servizio, e il dato vero nella tabella c'è
(il saldo crediti era 0 con 1.000.000 di crediti a ledger, e ogni generazione veniva rifiutata per
"crediti esauriti"). `auth_org_ids()` legge l'utente dal JWT: con la service-role non c'è utente,
l'insieme è vuoto, la condizione è sempre falsa. Mossa: la guardia diventa
`(auth.role() = 'service_role' or _org_id in (select auth_org_ids()))`, e si verifica nei due
sensi: il server vede il dato, un utente estraneo (`set local role authenticated` + claims) no.
Leggere sempre la definizione IN PRODUZIONE (`pg_get_functiondef`), non il file: questa guardia
era stata aggiunta al database e mai scritta in una migration del repo.

### `Cannot find module '@dazero/…'` o di un pacchetto transitivo dopo un `bun install`
Segnale: il dev server e metà della suite muoiono su `@dazero/api-contracts`, `intl-messageformat`
o simili, e `node_modules/.bun/` esiste. Bun 1.3 in un repo con `workspaces` installa con il
linker "isolated": collega solo le dipendenze dichiarate, quindi spariscono i workspace (la root
non li dichiara) e ogni transitivo importato direttamente. Mossa: `bunfig.toml` fissa
`linker = "hoisted"`, poi `bun install`. Non aggiungere dipendenze una per una: è il layout, non
il codice.

### Edit non committati nel working tree condiviso finiscono nel commit di un altro agente
Segnale: più agenti lavorano nello stesso checkout (non un worktree a testa), e `git status`
mostra file di un altro agente accanto ai propri — nessuno stash coinvolto, basta che i tuoi
edit restino non committati mentre lui fa `git add`/`commit` prima di te. Mossa: committare il
proprio lavoro presto e per file espliciti (`git add <path...>`, mai `-A`/`.`), e prima di ogni
commit lanciare `git diff --cached --name-only` come comando SEPARATO e leggerlo — se compare un
file che non hai toccato, esce dallo staging prima del commit, non dopo.

### Un pathspec con `[` o `]` (le rotte dinamiche di SvelteKit) puo' non far match, in silenzio
Segnale: `git add src/routes/p/[projectId]/c/[canvasId]/+page.svelte` non da' errore ma il file
resta fuori dallo staging — git tratta `[...]` come una character class glob, e `projectId` non
la soddisfa mai. Mossa: `git add ':(literal)src/routes/p/[projectId]/c/[canvasId]/+page.svelte'`
— il prefisso `:(literal)` disattiva il glob e fa matchare il percorso byte per byte.

### Un modulo client-safe dentro `$lib/server/` rompe la build, non un test
`import { billedCreditsFor } from '$lib/server/credit-ladder'` in `ads-fee.ts` (universale,
importato da un `+page.svelte`) — nessun test lo copre perché ogni test lo importa lato server,
dove la guardia di SvelteKit non gira. In produzione la build fallisce ("Cannot import
$lib/server/credit-ladder.ts into code that runs in the browser") e il deployment non nasce mai:
il 500 `FUNCTION_INVOCATION_FAILED` che l'utente vede è l'alias che punta a un deployment
inesistente, non una funzione che crasha a runtime. Segnale: `vercel inspect <url> --logs` mostra
l'errore `vite-plugin-sveltekit-guard` durante `npm run build`, non uno stack a runtime; l'unico
deployment "Production" è in stato Error. Mossa: `credit-ladder.ts` non ha segreti — è prezzo
puro (costanti + funzioni) — quindi va spostato fuori da `$lib/server/` (`$lib/credit-ladder.ts`)
invece di duplicare la logica lato client. Prima di mettere qualcosa sotto `$lib/server/`,
chiedersi se un componente lo importerà mai: se sì e il contenuto è client-safe, non ci va sotto.

### Una pagina dà 500 su Vercel e in locale no: `ReferenceError: DOMMatrix is not defined`
Segnale: nei log di produzione (`vercel logs <deployment> --json`, in streaming: vanno aperti PRIMA
di ricaricare la pagina) un `ReferenceError` di un'API del browser dentro `node_modules/pdfjs-dist`
(o simili), mentre si carica il modulo della rotta. Una libreria per PDF importata in cima a un
modulo server la carica all'avvio della funzione, e in Node `DOMMatrix` non esiste. Mossa:
`await import('libreria')` dentro la funzione che la usa, e un test che importa il modulo e
verifica che la libreria non si carichi.

### Un indice unico PARZIALE non può mai essere il bersaglio di un upsert PostgREST — `42P10` anche quando l'indice esiste
`upsertNodeProducts`/`insertBrandProducts` chiamavano `.upsert(rows, { onConflict:
'node_id,platform,external_id' })`, e ogni sync di un nodo `products` tornava 500 con `42P10:
there is no unique or exclusion constraint matching the ON CONFLICT specification`. L'indice
ESISTEVA — verificato via SQL diretto (`pg_indexes`), e un `INSERT ... ON CONFLICT (node_id,
platform, external_id) WHERE node_id IS NOT NULL` via connessione Postgres diretta risolveva
senza errore. La stessa identica lista di colonne via `supabase-js` (cioè via PostgREST)
falliva comunque. La causa: PostgREST genera SEMPRE `ON CONFLICT (colonne) DO UPDATE` senza
`WHERE`, e Postgres fa combaciare un `ON CONFLICT` solo con un indice la cui definizione è
IDENTICA — un indice parziale non matcha mai quella forma, qualunque sia il nome o le colonne.
Segnale: `42P10` da `supabase-js`/PostgREST anche dopo aver confermato che l'indice esiste ed è
scritto giusto via SQL diretto — la discrepanza tra "SQL diretto passa" e "REST fallisce" è la
prova che il problema è la clausola `WHERE`, non l'indice in sé. Mossa: un indice unico dietro
un `onConflict` chiamato da `supabase-js`/PostgREST non può MAI essere parziale — se la
protezione serve solo quando una colonna non è nulla, un indice pieno basta comunque, perché
Postgres non considera mai due NULL uguali in un indice unico normale: la partialità qui non
aggiungeva niente che l'indice pieno non desse già.

## Un `upload` con `upsert: true` chiede SELECT e UPDATE, non solo INSERT
Segnale: `new row violates row-level security policy` su un upload a un percorso per cui la
policy INSERT c'è ed è giusta. Lo Storage fa `insert ... on conflict do update`, e Postgres
valuta anche le policy SELECT e UPDATE — anche al primo caricamento, senza conflitto. Mossa: per
ogni cartella scritta con `upsert: true`, una policy SELECT e una UPDATE (using + with check)
accanto alla INSERT. La suite non lo vede: il fake dello storage risponde sempre ok.

## Green locally, red in CI: the test was reading `.env`

**Signal:** a test passes on your machine and fails in CI with "not configured", or a spy "called 0 times" where the code quietly took a fallback. SvelteKit loads `.env` into `$env/*` for Vitest too, so local runs see real keys that CI never has.
**Move:** reproduce with `.env` set aside (`mv .env .env.x`, run, move it back), then mock the boundary that reads env (`craft-model`, `createAdminClient`) or move the env read inside the fail-open `try`.

## Production logs show fixture ids (`org-1`) failing a uuid cast

**Signal:** Postgres logs `invalid input syntax for type uuid: "org-1"` in bursts that match
someone's test run, not user traffic. Vitest loads `.env`, and a fail-open path (credit gate,
brand lookup) sent the fixture to the live project without failing the test.
**Move:** `src/test/no-live-supabase.ts` fails any test that reaches `*.supabase.co`; mock the
boundary it names (`gateOrgAiActionForForm`, `createAdminClient`, `orgCreditBalance`).

## Supabase Storage `createSignedUrls` (batch) silently ignores `transform`

**Signal:** a thumbnail request via the batch signer returns full-size bytes, no error, no type
error either (the installed `storage-js` types don't even declare `transform` on the batch
overload — only on `createSignedUrl` singular). Only a real curl of the returned URL, comparing
byte sizes, catches it; a green test against a mock never would.
**Move:** sign per-path in parallel with `createSignedUrl` when a thumbnail transform is needed;
reserve the batch call for full-size, no-transform signing. `signThumbnailUrls`
(`src/lib/server/media-thumbnails.ts`) is the one place that decides which.

## `npm run db:types` truncates `database.types.ts` on auth failure

**Signal:** the file is 0 lines after a failed `db:types` run in a sandbox with no Supabase
access token. `> file` opens and truncates the file before the command runs, and
`supabase gen types` fails after that — the shell redirect wins the race, not the command.
**Move:** `git checkout -- src/lib/database.types.ts` before editing by hand when `db:types`
fails; never trust the file's presence after a failed run without checking `git status` first.

## A partial save still reverts someone else's field

**Signal:** after a burst of edits a key another writer changed (`refId`, `runId`) is back to
an older value, while other keys from the same writer survived. The client diffed the
optimistic `next` against the last server-confirmed data: a caller that passes the whole gen
state carries a stale `refId`, and that diff sees it as a change.
**Move:** diff `next` against what the tile showed when the user acted (the user's intent);
use the server-confirmed data only as `base` for the same-key conflict check.

## A "no paths, nothing to do" check moved past the eager call it was guarding

**Signal:** a real signup path that never needed storage (no reference images this turn) throws
inside a helper that touches `db.storage`, caught by an outer try/catch far away — a `done`
outcome quietly becomes `refused`, and the failing assertion is nowhere near the actual cause.
Only a test whose fake db has no `.storage` at all catches it; one with an empty-but-present
`.storage` stub would pass and hide the bug.
**Move:** when refactoring `if (!input.length) return empty` out of several call sites into one
shared function, check whether any call site still builds the expensive/unavailable-in-tests
argument (a bucket, a client) BEFORE calling the shared function — pass a factory (`() => X`)
instead of `X`, so the empty check can run before that argument is ever constructed.

## A real check against `vite dev` shows no change after an edit

Signal: a server-side edit (a tool, a port) has no effect in agent turns, and nothing new lands in
storage, while unit tests pass. The dev server kept the old module for turns running in the
background. Move: restart `vite dev` after server edits before trusting a real-check run.
In a worktree under `.claude/worktrees/` the watcher sees no edit at all, client files included
(the path has a dot folder): `curl` the module from the dev server and grep the change before
blaming the code. Also check who owns port 4173: `reuseExistingServer` runs your specs against
another worktree's server (`lsof -a -d cwd -p <pid>`). Move: own port (`E2E_BASE_URL`), restart
after every edit.

## `/login` answers 500 on a worktree dev server with a symlinked `node_modules`

Signal: `Cannot find module '.../intl-messageformat/lib/src/core'` in the vite log; every
real-stack e2e times out on the login placeholder. Cause: through the symlink vite SSR loads the
package's ESM `module` entry. Move: `npm ci` in the worktree before a real-stack run.

## A worktree dev server keeps serving the old module

**Signal:** edits to a `.svelte` or `.ts` file change nothing in a Playwright run against `vite dev` started in a worktree; `curl localhost:PORT/src/...` shows the old source; before/after A/B runs agree because both ran the same stale code. **Move:** restart the dev server for every variant (`scripts/bench/editor-scrub.ts` runs against a fresh one) and grep the served module for a marker before trusting a comparison.

## A worktree dev server ignores your edits

**Signal:** a `console.log` you just added never shows; `curl` of the module from vite lacks it. **Move:** vite does not watch files under `.claude/worktrees/`; restart the dev server after every edit.

## `npx prettier --write` rewrites whole files

**Signal:** a small diff becomes thousands of lines, single quotes turn double. **Move:** the repo has no prettier config; never run prettier. Lost edits staged once survive as unreachable blobs: `git fsck --unreachable --no-reflogs`, match by identifier set.

## An agent worktree's dev server serves old code for files it already loaded

**Signal:** a new file shows up in the browser but your edit to an existing module (a `.svelte` the page already imported) does nothing, no error. **Cause:** `server.watch.ignored` skips `**/.claude/worktrees/**`, so Vite never invalidates anything inside a worktree. **Move:** restart the dev server after editing an existing module; new files are fine.

## A migration-only PR leaves derived files stale and `dev` red

Signal: CI `test` fails on `query-tool.test.ts` (query-tables.ts), `write-tool.test.ts` (write-rules.ts) and `cli/lib/contracts.test.ts` right after a PR that only adds a migration. Cause: those files are generated from the migrations and the PR never regenerated them. Move: `node scripts/query-tables-from-migrations.mjs --write && bash cli/scripts/sync-contracts.sh`, commit the four files with the migration.

## Unit tests fail in a worktree only after a demo or e2e run copied `.env` into it

**Signal:** `robots.txt`, `sitemap.xml`, `credits` and `/api/v1/motion/[nodeId]/embed` server tests go red in a worktree that was green, with no code change near them. **Move:** a worktree has no `.env`; copying the main one in to run a demo or the dev server makes `$env` values real and those tests read them. Move `.env` aside (`mv .env .env.bak`) for the unit run, put it back for the demo, and delete it with the worktree.

## Worktree tests resolve @feega/* from the main checkout

Signal: a test of code under `packages/` hangs or ignores your edit in a worktree whose `node_modules` is a symlink; `svelte-check` says the new module does not exist. Cause: `node_modules/@feega/*` are relative symlinks, resolved from the real path, so they point at the main checkout. Move: a scratch vitest config that merges `vite.config.ts` and aliases `@feega/motion-core/(.*)` to `packages/motion-core/src/$1` (and a scratch tsconfig with the same `paths` plus `$lib`); do not commit them.

## A new column written before its migration breaks every write, silently in Vercel

**Signal:** every save shows "The server failed to save this change", Vercel logs are empty, `schema-drift-check` lists an unapplied migration. **Move:** new optional columns/RPC args are written with a fallback (retry without on PGRST202/PGRST204/42703), and `handleError` must `console.error` — Sentry's wrapper alone shows nothing in Vercel. Migrations merged to `dev` are applied to production (which `dev` uses) before the user tests `dev`.

## A probe script outside the worktree runs old package code

**Signal:** a fix to `packages/motion-core` passes its unit test, but a `vite-node` script you keep in the scratchpad still prints the old numbers, and a debug log you add never shows. **Move:** imports such as `@feega/motion-core/...` resolve from the nearest `node_modules` up the script's path, which may be a stray install, not your worktree. Keep probe scripts inside the worktree (an ignored folder) so they resolve the code you are editing.

## A dev server started inside an agent worktree never reloads

**Signal:** `vite dev` runs from `.claude/worktrees/<agent>`, a source edit is on disk, yet the served module (`curl` its URL) still lacks it and debug logs never print. **Move:** `vite.config.ts` ignores `**/.claude/worktrees/**` in the watcher, which matches every file of that checkout. Restart the server after each edit, or start it with a scratch config that spreads the repo config and replaces `server.watch.ignored`.

## A dialog that closes itself before reading its props throws in silence

**Signal:** clicking the action in a dialog closes it and nothing happens; `pageerror` says `Cannot read properties of null (reading 'history')`, no network request, no notice. **Move:** the handler called `onclose()` and then read props derived from the dialog's own state (`session`, `doc`); closing unmounts the component and the props turn null. Read and compute everything first, close last (`insertThenClose`); capture what a later `await` needs before closing.

## A derived reruns on every tick although none of its inputs changed

**Signal:** a `$derived` (or a template expression with a call) runs about once per camera tick while an `$effect` watching each of its inputs sees them change a handful of times. **Cause:** Svelte 5 (5.56 and 5.57) keeps a derived's write version when it recomputes to an equal value; once one input changed while its value did not, `is_dirty` finds that input newer on every later `MAYBE_DIRTY` mark and reruns it. Marks travel through deriveds: any derived that reads `view` (`tier`, `labelZoom`, `liveCode`) marked the whole card and frame graph on each tick. **Move:** a camera-driven value that feeds other state is plain `$state` written by `$effect` (it bumps only when the value changes), never a `$derived` of `view`. Not `$effect.pre`: it runs at its declaration, so a `const` declared further down the script is still in its TDZ and the component throws on mount. To find the source, hook `internal_set` in the prebundled Svelte chunk (`.vite-deps/deps/chunk-*.js`, restart the server) to record written sources, then walk `.reactions` from each to the rerunning derived. Guard: `a pan after a change that left the waiting count alone walks none of them` in `core-frames-camera.svelte.test.ts`.

### `svelte-check` dies in a worktree with an esbuild goroutine dump

**Signal:** `npx svelte-check` in a `feega-wt/` worktree prints `Error while loading config at …/packages/feega-motion-react/example/vite.config.ts` and a Go stack, exit 0, no diagnostics. **Move:** it is the example's config failing to load, not your code; type-check the TypeScript with `npx tsc --noEmit -p tsconfig.json | grep <your paths>` and let a dev server compile the `.svelte` files you touched (open the page), then trust CI's check.

## A dev server spawned by feega outlives it

**Signal:** `ps` shows `npm exec vite dev --port <n>` with parent pid 1 after the feega server stopped; the desktop app needs its SIGKILL fallback to close the local server. **Move:** a non-detached child keeps the parent's event loop alive and does not die with it, and `child.kill()` reaches only the npm wrapper. Spawn through `spawnGroup` (`code-import/dev-children.ts`): own process group, `kill(-pid)` on release, exit and signals, pid file for the next start. Test with a fake `npm run dev` that spawns a grandchild, and assert the grandchild's pid is gone.

## A browser run on a worktree dev server goes strange the moment a file is saved

**Signal:** mid-run the page loses state (a pending import shows nothing, a panel vanishes, a map entry is missing), and the dev server log shows `page reload .svelte-kit/generated/client/...` at the same second as an edit to any file in the worktree, docs and changelogs included. **Move:** never edit the worktree while a Playwright run drives its dev server; write notes and PR text in the scratchpad, edit after the run, and redo the run from a fresh canvas file.

## A CI audit matrix holds runners for hours when one row wedges the page

**Signal:** `ci.yml` `test` sits queued while `audit (…)` jobs run past an hour; the audit log shows the same `locator.click: Timeout 3000ms exceeded ... waiting for element to be visible, enabled and stable` on every row, about 2 minutes apart. **Move:** a run that is not required must still be bounded: `timeout-minutes` from a measured run, `max-parallel` on the matrix, and a circuit breaker in the spec (`unreachedRows` in `inspector-audit.spec.ts`) so one wedged page fails the rest at once instead of timing out row by row.

## A service-role credential carries no role unless the request re-derives it
**Signal:** a token row (`api_keys`) is checked for hash, revocation and expiry, then the request runs on the service-role client. RLS role rules (viewers read-only) do not apply, and a demotion or removal changes nothing for the token. **Move:** derive the effective scopes from the holder's current membership on every request (`scopesOfHolder`); never trust what was stored at mint time.

## A worktree sees the main checkout's workspace packages, and `vite dev` misses in-place edits

**Signal:** a test for an edited `packages/*` file keeps seeing the old schema (zod `.strict()` rejects a new field) although the worktree file is right; or a dev server keeps serving a styled component as it was before a `perl -pi` edit. **Move:** make `node_modules` a real directory of symlinks and point `@feega/*` at the worktree's own `packages/` (a plain symlink to the main `node_modules` resolves them in the main checkout); restart `vite dev` after a scripted edit, it does not always notice a replaced file.

## `wrangler dev` answers 404 on every `<sid>.localhost` request

**Signal:** the relay returns its own `not found` for `http://<sid>.localhost:8799/` while `env.VISITOR_BASE` is set. With `routes` in `wrangler.toml`, local mode rewrites `request.url` and `Host` to the first route's host, so the sid never reaches the Worker. **Move:** `wrangler dev --local --infer-origin-from-routes false`.

## A Workers test WebSocket delivers binary frames as Blob

**Signal:** a test peer gets `event.data` as an object with no `byteLength` and every decoded frame is `null`. **Move:** set `socket.binaryType = 'arraybuffer'` before `accept()` in the test harness.

## Feega Inspect

### Every file read in `fileEdits` answers null though the file exists

**Signal:** an edit or a project-wide rewrite says "not named in any source file" / "not a file inside the workspace" in the panel harness, while the same code passes in unit tests. **Move:** `inside(root, path)` compares against `normalize(root) + sep`, so a root with a trailing slash never matches. Pass the app root without the trailing slash (`fileURLToPath(new URL('../fixtures/vite-react', import.meta.url))`).

## The preview opens a stranger's server: a planned port is not a served port

**Signal:** the preview or the status-dot menu shows a port that is not the one the dev server prints. A free port is probed, released, then the framework starts (Astro and Nuxt step to the next port when it is taken); a readiness check that accepts "something listens on the planned port" accepts the stranger. **Move:** readiness takes the port from the server's own printed URL; the planned port counts only when the listener's cwd is the app. The menu derives from the one URL the preview loads, never from the plan.

## A fixture package.json changes by itself after the first run

**Signal:** a framework e2e fails with `package.json` in the changed files. React Router adds `isbot` to the app when it is missing, and the test cleanup then reverts your uncommitted fixture edit. **Move:** declare the dependency the framework wants in the committed fixture, and commit fixture edits before running the e2e.

## Astro compiler offsets are UTF-8 bytes

**Signal:** raw `data-feega-src="..."` shows as visible text in the middle of words on an Astro page, only after the first non-ASCII character (`·`, `€`, accents) in the file. **Move:** convert `position.start.offset` from bytes to string indices before inserting, and keep a non-ASCII case in the Astro stamping test and fixture.

## A reversible toggle that writes into the shared rule is not reversible

**Signal:** Hide then Show leaves a diff (`- display: flex;`): the toggle overwrote a declaration the user authored, and the inverse can only delete it. **Move:** a toggle writes its own override (inline style for Hide) that the inverse removes, never the property of the rule; test it as hide then show leaving the file byte-identical.

## The selection box floats after a Library insert

**Signal:** after inserting a section, the old selection outline stays fixed on screen while the preview scrolls. The insert adds an import above the markup, the selected element's `data-feega-src` line shifts, the tracker finds nothing and sends a null rect, and the page bridge dropped null rects. **Move:** a null rect is a message, not noise: forward it and hide the outline (`page-bridge.test.ts`).

### Un bundle ESM con dentro Babel muore al primo `require` dinamico
Segnale: `Dynamic require of "x" is not supported` quando il launcher carica `vite.js` appena
`react-docgen` entra nel bundle. Mossa: banner esbuild con `createRequire(import.meta.url)` e i
`@babel/preset-*` esterni (non servono a runtime). Provare il bundle con un `import()` vero,
non solo con la build.

## Astro dev keeps the old CSS after an edit that adds a class and its rule

**Signal:** on an `.astro` component the rule is in the file, the served HTML has it, yet the browser shows the old value even after reload. The `?astro&type=style` module Vite serves to the browser lacks the rule and overwrites the server-rendered `<style>`. **Move:** Astro refreshes that module only when the change is style-only against the last compiled copy; a markup change plus a style change in one write is not. Write the markup first, let the page compile, then write the style (`markupFirst`, `settle` in `fileEdits`).

## The focus tab is blank on Next.js and React Router

**Signal:** the focus tab opens empty and Layers lists nothing. Next has no `/__feega/mount` route (404 page loads, no status ever arrives); React Router's Vite plugin throws "can't detect preamble" before the mount runtime starts. **Move:** a mount that never reports must still fall back: the mount page posts `failed` from a capturing `error` listener installed before the module, and the tab falls back when the loaded page lacks the `feega.nested-host` marker. Check each framework in `inspect/test/focus-shots.mts`.

## Nuxt focus tab always falls back to the snapshot

**Signal:** `/__feega/mount` answers 404 on Nuxt while Vue and Svelte on plain Vite mount fine. **Move:** Nuxt's own server answers before the Vite middlewares that `feegaSource` registers, so the mount routes are unreachable; the tab falls back by design. Serving them there needs a Nitro dev handler in the Nuxt layer.

## Screenshot of one element comes out without its own background

**Signal:** the selection crop shows the page colour where the element has its own background, while the whole-tab shot is right. **Move:** `backgroundColor` in `modern-screenshot` is painted on the cloned root, so on an element it overwrites the element's own background. Pass it only for the whole tab (`captureTab` in `packages/source-map/src/capture.js`). Check capture changes in a real browser, not jsdom.

## An ACP `mcpServers` entry with a bare `node` is refused

**Signal:** the agent answers `-32602` to `session/new`. **Move:** `command` must be an absolute path: use `process.execPath` with `ELECTRON_RUN_AS_NODE=1` (`editorMcp` in `inspect/src/host/ai/editor-mcp.ts`), which also runs inside the VS Code extension host.

## Worktree tests cannot find `@feega/*` or the ACP sdk

**Signal:** `Failed to load url @feega/live-edit/...` in a new worktree whose `node_modules` is a symlink to the main checkout. The symlinks under `@feega` resolve to the main checkout's `packages/`, which may be another branch and lacks the new modules. **Move:** make `node_modules` a real folder of per-entry symlinks and link each `@feega/<name>` to this worktree's `packages/<name>`; install missing dependencies such as `@agentclientprotocol/sdk` outside the repo and link them.

## `npx feega` attaches to itself

**Signal:** the log says "attaching to the dev server already running on http://localhost:N/" with no dev server running, and the editor shows "The page has no Feega source map". **Move:** the editor's own listener runs in the CLI process, in the app folder; `portsServing` excludes only spawned child pids, so it must also exclude `process.pid` (`inspect/src/host/listener.ts`).

## Design mode follows links after a text edit that never ended

**Signal:** in Design mode a click navigates the preview instead of selecting, and reload does not help. **Move:** the click overlay is hidden while `editing` is true; every way a text edit can end without a change (Escape, a double click on an element with no source) must reply `TEXT_CANCEL`, or the overlay stays gone and clicks reach the page (`editText` in `packages/source-map/src/bridge.js`).

## Components variants do nothing in the open component

**Signal:** clicking Long text or Empty in the Components list leaves the preview on the seeded `title` and `Text`. **Move:** with the canvas unreleased, the open component is the only preview and it renders `mount.values`, not `ExampleProps.propsOf`; every choice or edit must flow through `focusValues` into `mount` (`showChosenProps` in `inspect/src/webview/App.svelte`).

## Inspect e2e shows old bridge code

**Signal:** a fix in `packages/source-map/src` has no effect in an e2e run; the app's `node_modules/.feega-inspect/*.js` lacks it. **Move:** that folder is rewritten on every `startDev`, so a copy of the app shared by name with another agent gets clobbered by the other worktree's launcher; use a uniquely named copy and kill the dev servers a failed run left behind.

## Two processes, one temp file

- **Signal:** `ENOENT ... rename 'x.json.tmp' -> 'x.json'` in e2e, only sometimes.
- **Move:** a write-then-rename shared by several processes needs a temp name unique per write (pid + random), not `${path}.tmp`; an in-process queue does not serialize other processes.

## Two Layers rows with the same source

- **Signal:** a Layers subtree renders empty (chevron open, no children) once a parent holds two rows with the same source that are not folded into a count.
- **Move:** the `#each` in `LayersTree.svelte` keys by source and instance; a key by source alone throws `each_key_duplicate` and Svelte drops the block.

## `code` missing from PATH on a Mac with VS Code

- **Signal:** an editor action does nothing outside the extension; the host printed the path to a stdout nobody reads.
- **Move:** the `code` shell command is opt-in; launch steps fall through to the CLI inside `Visual Studio Code.app`, then the `vscode://file` URL, then the OS opener.

## A webview import that reaches `node:path`

- **Signal:** the e2e matrix fails at `inspect/build.mjs` with `"normalize" is not exported by "__vite-browser-external"`, while unit tests are green.
- **Move:** the webview bundle may import only modules free of Node built-ins. A value (an enum) imported from a `live-edit` module that itself imports `css-tokens` drags `node:path` in. Keep the enum in its own file (`design-kind.ts`) and `node inspect/build.mjs` before pushing a webview change.

## "Dev server stopped" with a server that printed its Local URL

- **Signal:** the editor shows `Dev server stopped` and the log tail holds a warning with `Cannot find module` (paraglide `PluginImportError`), yet the dev server printed `Local:` and kept running.
- **Move:** the start loop in `inspect/src/host/ready.ts` gives up on a failure line only when the process has exited or never listens: a matching warning on a live server is not a crash. In Cloud the VM cannot `import()` a data URL, so `after-install.ts` makes `@inlang/sdk` load plugins from a file; otherwise no messages compile and every page is a 500.

## A new docs page needs its cover

- **Signal:** the `web-docs` job fails with `missing .../covers/<page>.png`.
- **Move:** run `node --experimental-transform-types landing/scripts/docs-covers.ts`, then `git checkout -- web-docs/public/covers` for every cover that is not the new page: the generator rewrites all of them.

## An editor bundle with an unresolved import builds green and renders blank

- **Signal:** Cloud opens, the log reaches `ready`, the editor frame stays empty (no bottom bar on a phone), and the page console says `Can't find variable: badgeOf`. `inspect/build.mjs` only warns `"x" is not exported by "y"`, and unit tests never load the `.svelte` files.
- **Move:** `inspect/src/webview/svelte-imports.test.ts` checks every named import a component takes from a sibling `.ts`. When a rename "fixes the build", re-read the import line: the rename of a helper had also rewritten the import of an unrelated one.

## Tailwind 4 in Cloud renders unstyled: the VM's WASI readdir loses entries

- **Signal:** a Tailwind 4 project in Cloud shows plain HTML. The dev server is fine and `app.css` is injected, but it ends in an empty `@layer utilities;`. In the VM, `new Scanner({ sources: [{ base: '/app', pattern: '**/*' }] }).scan()` from `@tailwindcss/oxide` lists 3 files instead of hundreds.
- **Move:** fixed in our Vivari fork (`andreabuttarelli/web-runtime`, `fd_readdir` fills the buffer), consumed as the tarball in `vendor/`. A new Vivari bump means rebuilding the fork and replacing the tarball; keep the fix in it, the hot-patch is gone.

## `node npx/build.mjs` fails with a wall of `Cannot find base config file`

- **Signal:** `inspect/build.mjs` dies in a Svelte step in a fresh worktree.
- **Move:** `npx svelte-kit sync` first, as `prebuild` does; then `node npx/build.mjs && node scripts/cloud-vm-assets.mjs`.

## A share loads forever and the host has no dev server child

- **Signal:** the visitor's editor says "Loading the page…" over a blank page. The host has no dev server child; `feega: attaching to the dev server already running on …` is in its log, and that port answers 401 with no `x-feega-server` header (a preview proxy of an older Feega still running).
- **Move:** `verdictOf` refuses any candidate answering 401 (`Verdict.Refusing`), and `shareSession` refuses to share while the app does not answer. Kill the old `npx feega` that owns the stale port.

## A Svelte class named like a Tailwind utility moves the element out of the layout

- **Signal:** a table cell sits on top of its neighbour, `getComputedStyle` says `position: fixed`, and the markup has `class="role fixed"`.
- **Move:** Tailwind utilities (`fixed`, `static`, `hidden`, `block`) apply to any element that carries the class. Name component classes after what they are (`label`), never after a CSS value.

## A Playwright "warm reopen failed" in Cloud: the service worker bypasses `context.route`

- **Signal:** the second open in one browser context fails right after "fetching the repository" (`/api/cloud/repo` answers 500 or 401), while the first open passes. The page of the second open is controlled by the Vivari service worker, and Playwright routes do not apply to requests it handles.
- **Move:** do not fake the API with `context.route`. `scripts/cloud-matrix.mjs` fronts the app with a local proxy that answers the private tarball and the dashboard bootstrap, so cold and warm opens see the same server. A warm failure that survives the proxy is real.

## The Cloud build id was `0.3.0+dev` in production, so persisted VM data never expired

- **Signal:** `curl https://oh.feega.app/_app/version.json` returns the same version after every deploy (`vercel build` in GitHub Actions has no `VERCEL_GIT_COMMIT_SHA`). `clearedForBuild` compared that string, so the OPFS and IndexedDB data of an older Vivari build stayed for returning users.
- **Move:** the id is a hash of `node_modules/@vivari/core/dist/assets` (`scripts/cloud-asset-version.ts`, `VITE_CLOUD_ASSET_VERSION`), and a change also unregisters the service worker and drops the `vv-` caches. Never key persisted data on the SvelteKit `version`.

## Safari's `error.stack` has no message: an error screen with only frames

- **Signal:** the Cloud error screen of an iPhone shows `fetched@...` lines and no sentence. `log(error.stack)` printed the message on Chrome only.
- **Move:** `causeOf` (`boot-error.ts`) keeps the message apart from the frames; the screen shows `causeLine` first. A boot failure is also POSTed to `/api/cloud/boot-failure` and logged as `cloud boot failure` in the Vercel runtime logs.

## `docs-covers.ts` rewrites every cover, so one new docs page shows 100 changed PNGs

- **Signal:** after adding a docs page and running `node --experimental-transform-types landing/scripts/docs-covers.ts`, `git status` lists every `web-docs/public/covers/**` file as modified.
- **Move:** keep only the new page's `.png` and `.webp`; `git checkout -- web-docs/public/covers` restores the rest, and untracked files survive it.

## A spec named a table and a column the old product already owned

- **Signal:** a spec says "new `projects` table" and "`share_sessions.project_id` nullable"; `src/lib/database.types.ts` already has `projects` (slug, mode, brand_id, used by the dashboard shell) and `share_sessions.project_id` is `not null` pointing at `cloud_projects`.
- **Move:** grep `database.types.ts` and `supabase/migrations` for every name a spec introduces before writing the migration. The team projects live in `team_projects` and `project_presence`; share sessions link through `share_sessions.team_project_id`.

## Search Console says "indexing falls" and the sitemap is clean

- **Signal:** every URL of the landing sitemap is 200, self-canonical and indexable, yet pages go "Discovered, currently not indexed" and "Page with redirect". The cause was elsewhere: the docs sidebar linked three pages that a stale `vercel.json` redirect rule sent to another page, `feega.app` (no www) answered 200 with the same pages, and IndexNow was submitting under a host no sitemap URL carries.
- **Move:** audit the live site per host (sitemap, robots, status without following redirects, canonical, robots meta, internal links), not only the sitemap. A redirect rule must never match a page that exists (`web-docs/test/redirects.test.mjs`), and every link of the built site must resolve (`landing/src/lib/site/built-links.test.ts`, `web-docs/test/links.test.mjs`).

## Un testo che descrive il codice senza un test che lo legga invecchia in silenzio

### Le pagine framework della landing dicevano "quattro item con comportamento" e il codice ne aveva sette
Segnale: la copy di `/templates/react` nomina `useState` e `useId`, che nessun item usa, e conta
quattro item con script quando sono sette. Nessun test la leggeva, quindi ha retto mesi. Mossa:
una tabella accanto alla copy (`BEHAVIOUR_IDS`) e un test che la confronta con i sorgenti di ogni
framework (`framework-hubs.test.ts`); la copy cita il numero e un test vieta i falsi noti.

## A phone tab dies without a log: the page that crashed cannot report itself

- **Signal:** a heavy repo (`traidue.com`, 87 MB of files, 70 MB of them images) opens on an iPhone, the editor shows, then Safari reloads the tab. No `cloud boot failure` line, and emulated iPhone in Playwright passes because it has no memory cap.
- **Move:** a boot leaves a trail in `sessionStorage` at every stage (`crash-trail.ts`); the next load that finds it stale reports `outcome: crashed` with the last stage and shows the memory screen instead of retrying the same path. Measure with `MEMORY=1 node scripts/cloud-matrix.mjs <repo> chromium` (process RSS, page heap, IndexedDB puts); `textByPath` over binaries and `vm.snapshot` of `node_modules` right after `ready` were the two page-side costs.

## A Platform field the session reads is silently dropped when `nodePlatform` does not list it

- **Signal:** a new `Platform` port works in the VS Code host and in unit tests, but the `npx feega` editor shows nothing (no team section): `nodePlatform` builds the object field by field, so a port passed by `cli.ts` and not named in `NodeHost` never arrives.
- **Move:** add the port to `NodeHost` and to the returned object, with a `node-platform.test.ts` case that reads it back, and look at the real `npx feega` editor signed in before calling it wired.

## A worktree that symlinks the main repo's `node_modules` tests the main repo's packages

- **Signal:** a new export of `packages/live-edit` is `undefined` in a webview test of the worktree, though the file is there: `node_modules/@feega/*` are relative symlinks, so a symlinked `node_modules` resolves them to the main checkout.
- **Move:** make `node_modules` a real directory in the worktree, symlink each entry of the main one except `@feega`, and recreate `@feega/*` with the same relative links so they point inside the worktree.

## A new `/app/...` page redirects to `/app` until it is in `REACHABLE_PATHS`

- **Signal:** a new settings section has its route, API and tests green, but opening the URL signed in lands on the projects dashboard.
- **Move:** add the path to `src/lib/app-routes.ts` and its test; open the page signed in before calling it wired.

## A remote image in the editor webview is blocked by its `img-src` until the host is listed

- **Signal:** a picture URL arrives in the right data (relay presence, tests green) but the editor draws initials: `panel-html.ts` allows only `cspSource data:` for images, and the browser drops the request without an error in the UI.
- **Move:** list the host in `AVATAR_HOSTS` in `inspect/src/host/panel-html.ts` with its policy test, and open the editor with a real remote picture before calling it wired.

## `schema-drift-check` blames `orgs_members.first_name` when a profiles column is not applied yet

- **Signal:** "columns the code names that no migration adds" for a table that only appears as an embed, e.g. `orgs_members.first_name` from `profiles!inner(first_name)`, next to the real "migration not applied" for `profiles`.
- **Move:** apply the migration and rerun: the embed probe passes once the column exists. Do not rename the embed.

### Una tab Cloud non entra nella stanza senza GitHub collegato
Segnale: in locale `/api/cloud/room` risponde 401 `connect GitHub to join this session` anche su un repo pubblico, e `feegaCloud.room` resta vuoto, mentre `/app/p/...` si apre. L'account di test non ha una riga in `github_connections`. Mossa: per provare ciò che passa dalla stanza serve un account con GitHub collegato dall'utente; non si forgia un codice di stanza. Il lato server (entra, invia) e il lato pagina (iframe che risponde a `agent-ask`) si provano separatamente.

## Cloud tab says "kernel worker failed to load" on a hand-started dev server

**Signal:** `/cloud-vm/feega.json` and `/assets/kernel-worker-*.js` answer 404 in the vite log; the boot fails at "booting the VM". Cause: `vite dev` started directly skips `predev`. **Move:** `node npx/build.mjs && node scripts/cloud-vm-assets.mjs`, then restart the server.

## Two browsers on a local relay: the Chrome extension cannot reach localhost and the host needs a signed-in account

- **Signal:** the Chrome tool shows an error page for `localhost:<port>` while `curl` answers 200; the Share popover says "Sign in to Feega" under `npx feega` with `FEEGA_API_KEY` set.
- **Move:** drive Playwright (`@playwright/test`) with one context per person. Run the host with `HOME` pointing at a temp dir holding `.config/feega/session.json` (`refresh_token` and `user.email`), `FEEGA_WEB_URL` at a stub answering `POST /api/v1/sessions`, `FEEGA_RELAY_URL` at your own `wrangler dev` relay. Visitors enter at `http://<sid>.localhost:<relay>/__feega/auth?token=<signed>&next=/`, one cookie per context.

## Local two-browser run of comments: sign in with a magic link, no password

- **Signal:** a second browser must sign in as the test account without a password.
- **Move:** `admin.auth.admin.generateLink` for the test account, then `/auth/confirm?token_hash=...&type=magiclink&next=/s/<sid>` in a fresh Playwright context.

## A client preview's module scripts answer 403: the sandboxed page sends no cookie

- **Signal:** the link opens a blank page, CSS loads, every `type="module"` script and chunk of the built app is a 403 from `/p/<id>/`.
- **Move:** the preview is served with `sandbox` and no `allow-same-origin`, so its origin is opaque and module fetches carry no credentials. The signed token therefore lives in the path, `/p/<id>/<token>/...`, and every document and asset is checked against it. Test the preview in a real browser, not only through `servePreview`.

## `npm install` in the VM removes packages the VM added

- **Signal:** a build after `npm install --no-save <pkg>` dies with `Cannot find module 'napi-wasm' from lightningcss`; the install log says `removed 1 package`.
- **Move:** install build-only tools with `npm install --prefix /tmp/<dir>` and import them by file URL; never touch `/app/node_modules` after the first install.

### Un plugin dell'editor che riscrive il suo stato a ogni evento sporca la cronologia
Segnale: nel test e2e il bottone Undo «non fa niente», il file resta uguale e `canRedo` è falso. Causa: un campo
(es. l'hex di un colore) emette `change` al blur quando si clicca Undo, il plugin riscrive lo stesso valore, e
l'undo annulla quella scrittura vuota. Mossa: il plugin confronta con l'ultimo stato scritto e non propone
niente se non cambia (test: `scrive niente se il controllo riceve il valore che ha già`). E ricostruire
`inspect/dist` (`node inspect/build.mjs`) prima di ogni giro e2e: un dist vecchio fa sembrare vivo un bug già corretto.

## Cloud: `vendor/pnpm-pack.bin` 404 e `svelte-kit sync exited with 1`

Segnale: log con `[rolldown] Downloading @rolldown/binding-wasm32-wasi ... on WebContainer`, poi
`pnpm: not available: vendor/pnpm-pack.bin is not served here`. Non è pnpm del repo: è rolldown (Vite 8)
che, senza il binding wasm, lancia `pnpm i` da sé, e il deploy non serve i vendor di Vivari. Mossa:
prima del sync mettere il binding in `/tmp/rolldown-<versione>` con npm (`seedRolldown`). Un sync
che fallisce mostra le ultime righe di output e non ferma l'apertura se `prepare` lo tollera (`||`).

## A phone tab that dies after `ready` loops with no report: the trail was settled too early

- **Signal:** `traidue.com` on a phone: the editor opens, the app never shows, the page reloads again and again, and no `crashed` report arrives. The trail of `crash-trail.ts` had been wiped 60 s after `ready`, but the dev server and the first load of the app (Vite dependency scan, `three`, `firebase`) run after that.
- **Move:** the trail lives until the dev server answered plus a quiet window (`settleOnceAppRuns`), the stage after `ready` is `running the app`, and a hidden tab clears it (`clearWhenHidden`), because the OS killing a background tab is not a crash of ours. Memory on a real phone is not modelled by Playwright: confirm with Safari Web Inspector.

## Admin stats slow on 15k rows: the cost is the round trips, not the data
Signal: `/app/admin/stats/*` takes 2 to 3 s per load and per range change, while `usage_events` is 4 MB.
Cause: three adapters paged 1000 rows at a time (about 15 requests per section, up to 29 on the overview) and
aggregated in JS, and every range change reran everything, including the blocks that ignore the range.
Move: count requests per load with a `fetch` wrapper before touching anything; aggregate in SQL functions
behind a port with the paged path as fallback; cache per (page, range) and memoize the range-free sources
(tests: `ttl-cache.test.ts`, `page-cache.test.ts`, `fallback.test.ts`, `stats-sql.test.ts`).

## Cloud: un repo che non si apre è quasi sempre una classe, non un caso

Segnale: un repo nuovo muore con una riga che non hai mai visto (`vendor/X is not served here`, `Downloading ...-wasm32-wasi`, `EUNSUPPORTEDPROTOCOL`). Mossa: prima cerca la riga in `FAILURES` (`src/lib/cloud/client/failure-class.ts`) e in `docs/cloud-robustness.md`; se la classe c'è, la difesa è una riga di tabella (`WASM_BINDINGS`, `UNUSABLE_DEPENDENCIES`, `OTHER_LOCKFILES` in `preflight.ts`), non una patch per repo. Il runtime Vivari chiede a runtime solo i path `vendor/` elencati in `vendor-assets.ts`: un tarball nuovo con un path non classificato fa fallire `vendor-assets.test.ts`.

## Il cancello per il testo non protegge il canale binario

Segnale: un visitatore viewer o ospite esegue azioni da host (installa un plugin, lancia l'AI, fa push) pur con
`gate.ts` verde, oppure un frame spazzatura chiude `npx feega` con `SyntaxError`. Causa: `fromVisitor` in
`share/client.ts` passava i frame `WsBinary` all'editor senza `guarded()`, e `editor-server.ts` faceva
`JSON.parse(String(data))` su testo e binario insieme. Il test del cancello provava solo frame di testo. Mossa:
il canale dell'editor parla solo testo, il binario si scarta alla fonte, il parse non lancia mai. Ogni
nuovo ingresso verso un handler d'host si prova con testo, binario e spazzatura (test: `drops every editor
message that a viewer sends as a binary frame`, `survives garbage frames and ignores binary ones`).

## A new `ToView` kind merged onto a branch with a visitor allowlist is visible to nobody's tests until `view-filter.test.ts` runs
Signal: after merging `dev`, `view-filter.test.ts` says the table does not list `agent-file`, and a visitor would have received a host-only reply. Move: every new `ToView` kind gets a row in `VIEW_RULES` (`Show.Nobody` for host-only replies) and a line in the test's `PRIVATE_TO_HOST` or `EDITORS_ONLY`, in the commit that adds the kind.

## One path rule table, read by the server and by the host
Signal: the GitHub path refused `package.json` and the live-session path did not, because each side kept its own table. Move: `packages/share-protocol/src/file-path.ts` holds the table and `guardedPath(value, Access)`; the server, `questionOf` (so the relay and the host) and `contained()` (on the realpath) all call it. A new protected path is one row there.

## Sandbox

### Il ponte Feega non trova `vite` sotto pnpm: un import runtime dentro `node_modules/.feega-inspect`
Segnale: `Cannot find package 'vite' imported from …/node_modules/.feega-inspect/vite.js` su un progetto Astro con pnpm (astro-paper); il messaggio mostrato era «Dependencies aren't installed». Il launcher sta in una cartella che risolve solo i pacchetti di primo livello, e pnpm non rende `vite` di primo livello se non è una dipendenza diretta. Mossa: il bundle del plugin non importa `vite` a runtime (`workspaceRootOf` sostituisce `searchForWorkspaceRoot`), e un test fa il build e cerca `from "vite"`.

### «ready» non diceva se l'app girava, e la sonda della porta non scattava mai
Segnale: 18 repo su 33 «ready» con anteprima vuota. `share live` esce anche senza dev server, e `appProbe` leggeva la porta con `[0-9]*$` mentre l'URL del log finisce con `/`: la porta restava vuota e l'app risultava sempre su. Mossa: lo stage finale è `ready-no-app` se la sonda non dice `up`, e il test apre una porta vera per il caso su e una chiusa per il caso giù.

### Il bootstrap in `sh -c` muore in silenzio sull'immagine Vercel Sandbox
Segnale: la sandbox resta `installing`, `/vercel/app` non esiste, nessun errore. `/bin/sh` è dash e rifiuta `trap … ERR`; con `set -e` lo script esce alla prima riga e il comando detached non lascia traccia. Mossa: lanciare ogni script con `bash -c`, e provarlo in una sandbox vera prima di fidarsi dei test con il provider finto.

### Un repo di prova il cui dev server risponde 500 non avvia la condivisione
Segnale: l'editor risponde in sandbox ma il relay dà 503 "host offline". `share-session` rifiuta di partire se l'app non risponde. Mossa: per l'e2e scegliere un repo che si avvia senza segreti (non uno che richiede un `projectId` Sanity).

## The web app and the relay deploy on their own, so a token change that one side needs breaks visitors after a minute
Signal: after the web app started putting a 60 second ticket in the sign in link, a relay that had not been deployed yet stored that ticket as the cookie and every visitor was cut off a minute later. Move: ship the relay first (it accepts both forms until `LEGACY_CUTOFF_S` in `packages/share-protocol/src/transition.ts`), then set `RELAY_TICKETS=1` on the web app; the host client sends its token in a header and falls back to the URL on a 401, so an extension can be released before or after the relay.

## A policy subquery that says `s.org_id = org_id` compares the session with itself
Signal: an RLS `with check (exists (select 1 from share_sessions s where s.id = session_id and s.org_id = org_id))` lets a member of org A insert a row for org B's session. Inside the subquery a bare `org_id` and `session_id` resolve to `s`, so both conditions are always true. Move: qualify the outer row (`share_comments.org_id`) in every subquery of a policy; `src/lib/server/cloud/share-rls.test.ts` reads the last definition of each share policy and refuses the bare form.

## Dopo un riposo di cinque minuti la condivisione al risveglio a volte fallisce
Segnale: la sandbox si risveglia con lo stesso sid ma il log dell host finisce con `share failed` e lo stato resta `starting`; con uno stop esplicito subito prima il risveglio riesce. Mossa: l host riprova la condivisione (4 tentativi, 5 s) e stampa il motivo; leggere `/vercel/feega.log`.

## A second Playwright context signed in with the same magic link is signed out
Signal: the dialog says "You are signed out" in the second viewport of a screenshot script, with no request sent. Move: `generateLink` once per browser context, the `token_hash` is single use. Also keep scripts and logs in your own subfolder of the scratchpad, other agents overwrite shared names like `shoot.mjs` and `dev.log`.

## `npx feega@0.5.9` is invisible to the process it starts

Signal: a launcher that wants to skip its self-update when the user pinned a version finds nothing
in the environment: npx sets `npm_command=exec` and `npm_lifecycle_script="feega"` whether or not
a version was given, and `npm_config_package` only exists with `-p`. Move: the opt-out is
`FEEGA_NO_UPDATE=1`, documented next to the pin; the table in `npx/src/relaunch.ts` only detects
`-p feega@<version>`.

## Element selection does nothing on a new Astro starter

Signal: `npm create astro@latest` (Astro 7), click selects nothing, Layers shows `html > body`, the served HTML has `data-astro-source-file` but no `data-feega-src`. Astro's own `data-astro-source-file` is stripped by its dev toolbar on every Astro version: it is not the cause and cannot be used. Cause: Astro 7 has no `@astrojs/compiler`, only `@astrojs/compiler-rs`, and the tagger found no compiler and tagged nothing. Move: `ASTRO_PARSERS` in `packages/source-map/src/inject.ts` lists one row per compiler. `hasSourceInfo` also ignored the synthetic `(html)` and `(page)` layers, so the "no source info" notice never showed.

## The editor ready line is a contract

**Signal:** every `npx/test/*.e2e.mjs` fails with `the editor did not start`, and the desktop app or the MCP server never finds the editor. **Move:** the CLI must print `editor ready on <url>`. The desktop app (`cli-process.ts`), the MCP server (`mcp/editors.ts`) and the e2e tests parse it. It is built by `readyLine` in `npx/src/ready-line.ts`, pinned by `ready-line.test.ts`; change the friendly lines around it, never that one.

## A launcher outlives a feega that got SIGKILL

**Signal:** `ps` shows `node .../node_modules/.feega-inspect/launch.mjs <port> 127.0.0.1` with parent pid 1 after an agent killed `npx feega` hard (SIGTERM, then SIGKILL two seconds later); the port stays held and several pile up per session. **Move:** a SIGKILLed parent runs no handler, so `stopSpawned` and `stopGroup` never fire, and the child is `detached` into its own group. The child must watch its parent: `dieWithParent` in `inspect/launcher/die-with-parent.mjs` kills its own group when stdin (the pipe feega keeps open) ends or `process.ppid` changes. Test in `orphan-launcher.test.ts`: a fake parent spawns the watcher plus a worker, the test SIGKILLs the parent and asserts both pids are gone and the port refuses. Next and `--command` servers do not call it yet.
## An edit lands on the wrong line, or is refused, on an attached server or a component library

**Signal:** `card.tsx:32` refused for text typed in a page, or `App.tsx:54` for an `<h1>` on line 19, with `attaching to the dev server already running` in the log. **Cause:** text a component takes as `children` or `{...props}` is written at the call site, not in the component. On a server Feega did not start there is no transform, and React 19 `_debugStack` gives positions in compiled code. **Move:** `callSiteText` resolves children to the page that writes them; `stampSources` marks stack and Vue positions with `data-feega-guess`, and the host refuses edits while the page only has guesses. The refusal wording lives in `UNTRACKED_ELEMENT` (`packages/live-edit/src/refusal.ts`).
## A framework fixture that only uses the happy styling path hides the refusal

**Signal:** a user on a plain Vite + React app gets "className is not a CSS module class, not written" while the `react-css` matrix is green. **Cause:** the fixture styled every element through a CSS module, so the global-class path never ran, and the writer refused a class with no rule or a stylesheet imported only by the entry. **Move:** every styling path a docs page promises has an element in the fixture and a test on the real writer (`css-module.test.ts`).

## A dependency that loads locally can crash on Vercel functions

**Signal:** every route that imports `@vercel/sandbox` answers 500 on Vercel with `ERR_REQUIRE_ESM ... @workflow/serde ... from @vercel/drives/dist/drive.js`, while it works in local dev on any Node and in tests. **Move:** Vercel's function loader refuses `require()` of an ES-only module even on nodejs24.x. Keep `@vercel/sandbox` at 4.0.0 (5.x pulls `@vercel/drives`, pinned by `sdk-version.test.ts`), and prove a new server dependency on a `vercel deploy` preview with `vercel curl` before calling it shipped.

## npm publishes through trusted publishing, not a token

**Signal:** a release's `npm` job fails with 403 "Two-factor authentication or granular access token with bypass 2fa enabled is required", or an OIDC error. **Move:** `feega` and `feega-source-map` trust GitHub Actions on npmjs.com (repo andreabuttarelli/feega, workflows `vscode-release.yml` and `source-map-release.yml`). The publishing job needs `id-token: write` and npm 11.5 or later, and no `NODE_AUTH_TOKEN`. Renaming either workflow file breaks publishing until the trusted publisher on npmjs.com is updated.

### Sandbox: "nav_wiki is not a function" è una rete chiusa, non un bug dell'app
Una app con Paraglide carica i plugin inlang da `cdn.jsdelivr.net` a dev time; la policy di rete deny-by-default li blocca e i messaggi compilano vuoti. Segnale: `X is not a function` su messaggi i18n in un sandbox, e `share failed` nel log. Mossa: leggi `/vercel/feega.log`, poi aggiungi l'host a `Host` in `cloud-sandbox/policy.ts`. Il boot ora scrive `failed:share:<ultima riga feega:>` in `.feega-stage` e lo stato lo espone come `failedStage`/`failedReason`.

### A sandbox share refused with "The app does not answer" while the app was just slow
**Signal:** `failed:share:feega: share failed: The app does not answer` and, a minute later, the app answers 200. A cold dev server (Paraglide, 42 s) misses the 5 s page check. **Move:** the check reads a port that accepts connections as `Warming`, and `Warming` shares; only a port nobody listens on is `Silent`. The row lives in `SHARES_WHEN`.

### A bootstrap that installs on its own diverges from local
**Signal:** `ERR_PNPM_BROKEN_LOCKFILE` in a sandbox for a repo that opens fine with `npx feega`. The bootstrap ran `--frozen-lockfile`; the host installs the way local does. **Move:** the bootstrap never installs the app; the host does, and diagnoses first. Every boot step goes to `/vercel/boot.log`, and a failure stores `failed:<step>:<last line>`. The wait for `share live` ends when the host pid is dead.

### A guest stays on "Relaying" after the host stops sharing
**Signal:** the editor freezes and the websocket reconnect loop logs `302`: the relay answered the upgrade of an ended session with a redirect, which a handshake cannot follow, and the webview retried on every close code. **Move:** the relay refuses the upgrade with `410` and closes visitors with `CloseCode.Closed`; `retryOf` in `packages/share-protocol/src/close.ts` is the one table of codes that stop the retry.

### A share started through MCP gives guests an empty editor
**Signal:** guests see "Waiting for the page to load…" and the host log shows no edits from them. `feega_share` runs in the MCP process while `npx/src/mcp/editors.ts` spawns the editor as a child, so a registry held in a module map is empty in the editor. **Move:** state the editor needs about a visitor travels in the context header; a module map is only an optimisation for the process that holds the share. A cross-process test imports the module twice with `vi.resetModules()`.

### A sandboxed snapshot iframe loses its stylesheets
**Signal:** `/s/<id>/snapshot/styles/0.css` answers 401 while `index.html` loads. `sandbox=""` gives the frame an opaque origin, so its subresources carry no cookies. **Move:** the page mints a ten minute key and the frame loads `/s/<id>/snapshot/k/<key>/index.html`; relative URLs keep the key. The iframe stays sandboxed.

### A sandbox host allowlist breaks apps that call their own APIs
**Signal:** `fetch failed` / 500 in a sandbox for an app that works locally (`sveltejs/realworld`): the dev server calls an external API the allowlist never listed. **Move:** the sandbox policy is `allow: { '*': [] }` with the token transform only on `api.github.com` and `codeload.github.com` and `subnets.deny` for private ranges; exceptions live in the tables of `policy.ts`, never a per-project host list.

### A dead agent was reported as a protocol error and a crash
**Signal:** `ai_session_error` pairs of `agent_protocol` then `agent_crashed` with no hint, mostly `gemini` on Windows. The request rejected with "ACP connection closed" (matches `ACP`) before the exit event, and stderr was ignored. **Move:** `openAcpAgent` keeps the stderr tail, waits for the close to name the exit (`the agent exited (1): <first line>`), and drops non-JSON stdout lines instead of answering them with a parse error. The `Crashed` row sits before `Protocol` in `agent-error.ts`.

### A build's version came from a file the release never stamped
**Signal:** `ext_version` 0.3.0 from `editor=desktop` and Cloud 0.0.0. The desktop release stamped `desktop/package.json` after the bundled CLI was built from `inspect/package.json`. **Move:** `versionToBuild` in `npx/release-version.mjs` takes `--version=` and refuses a tagged build whose version is not the tag.

### A sandbox that opens "slowly" was waiting out a page compile
**Signal:** `share live` 40 s or more after `editor ready`, or `share failed: The app does not answer`, on a heavy Vite or Next app; adding vCPUs changes nothing. The host asked the app for its first page twice (`replyOf` in `dev-server.ts`, `appStateOf` in `page-answers.ts`) with a 5 s wait each. **Move:** both wait 1.5 s and a listening app shares as `Warming`. Measure with a host built from the branch (`node npx/build.mjs`, `npm pack ./npx/dist`): the npm `latest` predates the fix. A page prewarm gains nothing, the host already requests the page.

### Comments said "not signed in" in a Cloud sandbox while the logo menu showed an account
**Signal:** red `not signed in to Feega` and a round-line blob in the Comments tab of a `feega.link` sandbox share. The account in the menu is the visitor's; the sandbox host holds no Feega login by design, so `cloudApi` had no bearer. **Move:** the host sends its share host token (`callerTokenOf` in `npx/src/cloud.ts`) and `openMemberCall` accepts it for its own session. A scoped class named like a global one (`.round` in `AiPanel.svelte`) restyles another panel: name classes by what they are.

### The app, its install scripts and the AI agent could read the sandbox host token
**Signal:** `printenv` in a dependency `postinstall`, the dev server or the agent showed `FEEGA_SHARE_HOST_TOKEN`: `dev-server.ts` and `acp-session.ts` passed `process.env` to every child. **Move:** `HOST_ONLY` in `inspect/src/host/child-env.ts` is the one table of names and prefixes that never reach a child; `childEnvOf` filters at the three spawn sites and `claimHostEnv` deletes them from the host after `hostModeOf` and returns the copy the host keeps. Residual: a same-user child can still read the start-up block through `/proc/<host pid>/environ`; closing it needs the token handed over by file or stdin, not env.

### The GitHub token brokered into a sandbox worked for the whole GitHub API
**Signal:** a network policy rule on `api.github.com` or `codeload.github.com` with `transform` and no `match`: code in the sandbox could read other private repos, open PRs or push through the git data API with the user token (a GitHub App user-to-server token, so every repo of every installation the user reaches). **Move:** `networkPolicyOf` takes a `Brokering` (token, repo, sha) and `BROKERED_PATH` is the one table of what the token may fetch: `GET` of that tarball only, on both hosts. Wake brokers nothing, and its `retarget` overwrites the policy the snapshot restored. Vercel rules run in order and `match` takes `method` and `path` (`exact`, `startsWith`, `regex`), so scope a transform instead of removing it.

### An org viewer opened a sandbox share as an editor
**Signal:** a `viewer` of the org reads terminal Logs or edits code in a `/s/<sid>` sandbox: `roleIn` handed `session.visitor_role` (`editor`) to every org member without a share row, and kept a stored `editor` row as is. **Move:** `SHARE_ROLE_CEILING` in `org-roles.ts` is the one table of the highest share role per org role, and `roleIn` applies it to both paths. A new org role needs a row there, and a missing row reads as `viewer`.

### A token with no audience works until a date in the code, then every sandbox host is refused
**Signal:** `LEGACY_CUTOFF_S` in `packages/share-protocol/src/transition.ts` (2026-12-26): after it `audienceOk` rejects a token with no `aud`, and the relay and the comments API refuse sandbox hosts that connected fine the day before. Nothing fails before the date. **Move:** every signing site names its audience (`hostToken` signs `Audience.Host`), and a test asserts the signed claims. `sandboxHostOf` binds the token to the session org, host user, live status and a route table (`HOST_METHODS`), and `closeRow` closes the share and the relay so a leaked token dies with the sandbox.

### A woken sandbox showed Host offline for hours while the row said running
**Signal:** a stopped project reopens, the page joins its share and the host never answers; `cloud_sandboxes` says `running` with the old `started_at` and the old share, and a newer share sits `live` beside it. The wake probe read the share-live line left in `feega.log` by the previous session, `statusOf` flipped `starting` to `running`, and the wake's own write (`move` from `starting`) then matched no row, so the new share and session were never recorded. **Move:** the wake probe also needs the host pid alive, and the wake records its share with `store.patch` (keeps the state) before it starts the host. Two checks on any "row stuck running" report: `cloud_sandbox_sessions` shows what the provider really billed, and the Supabase api log shows every PATCH on the row.

### "The project is not open" on a screenshot while the sandbox was running
**Signal:** `agent_actions` shows `feega_screenshot` refused with "The project is not open" at the same millisecond for three projects, and the project in use fine seconds before. Claude passed names of other projects (`fixture`, `anomalia-leads`) that have no live `share_sessions` row: `LivePort.ask` returns null for a project with no place, which is the right answer, worded as if it were about the project in use. **Move:** the refusal names the project (`traidue is not open. Call feega_open with project traidue`) so a wrong name is seen. Check `share_sessions` of the named project before suspecting routing.

### A browser in the sandbox base image is invisible to every sandbox already running
**Signal:** `feega_screenshot` with a route answers "No headless browser is installed here" on a sandbox that was fine yesterday. The browser lives in the base snapshot (`scripts/sandbox-base.ts`, `baseSetupScript`) and a project's own snapshot keeps the base it was made from. **Move:** rebuild the base, set the new `SANDBOX_BASE_SNAPSHOT_ID`, and expect old sandboxes to show the message until they are recreated.

## Cloud sandbox

### Gli snapshot si fatturano dopo la fine del test
Segnale: lo storage snapshot Vercel arriva a 30 GB con 3 snapshot necessari; test (parity, sweep) e
vecchie basi restano vivi 30 giorni. Mossa: i sandbox di progetto sono non persistenti (nessuno
snapshot allo stop), il reaper cancella ogni snapshot tranne la base oltre un'ora, e ogni sandbox di
prova si elimina con `deleteOrphanSnapshots`. Lo stato sta in `/app/admin/stats/sandboxes`.

## A Svelte effect that reads a prop object re-runs on every new object

**Signal:** a panel resets its draft, sort or open sheet each time the host re-posts the same view; or the page freezes (an `$effect` that reads and writes the same `$state` through a function that returns a fresh object each time). **Cause:** `result.id` inside `$effect` tracks `result`, and so does anything else the body reads from it, so a refresh with the same id still re-runs the effect. **Move:** read the id through a `$derived` (it only changes when the value does), wrap the body in `untrack`, and make a settling function return its input when nothing changed.
## Inspect harness

### Gli shots dell'harness girano con vite-node e un toast copre l'hover
Segnale: `node test/x.mts` fallisce con `TypeScript enum is not supported`, oppure `add-handle` non compare mai dopo una modifica. Cause: gli enum richiedono `npx vite-node test/x.mts` (con `PANEL_PORT` libero e `FEEGA_TELEMETRY=0`); il toast "Saved" sta in basso a sinistra sulla pagina e intercetta il puntatore su quell'elemento. Mossa: passa sopra un elemento in alto, o chiudi il toast; e in Content `Enter` a fine testo apre un nuovo blocco, per salvare e basta usa `Escape`. Le pagine HTML piatte non compaiono tra le route: il sidebar le prende dai link della pagina.

## Two radio groups share a label, so a role-only locator breaks

- **Signal:** e2e fails with `strict mode violation: getByRole('radio', { name: 'Design' }) resolved to 2 elements` after a new mode switch lands.
- **Move:** scope the locator to its `radiogroup` (`Mode` for Design/Navigate, `Editor mode` for Design/CMS).

## Un ramo di revisione che contiene un cambio già pubblicato lo resuscita all'approvazione

**Segnale:** dopo "Undo publish" di un cambio, "Approve" di un altro cambio dello stesso invio rimette il valore annullato; la lista "in attesa" mostra campi già pubblicati.
**Mossa:** il commit del ramo di revisione contiene solo i cambi che aspettano, costruito in un worktree temporaneo dopo aver fuso il ramo di deploy; l'elenco in attesa confronta con `merge-base`, non con la punta del deploy. Test: `non riporta indietro un cambio pubblicato e poi annullato`.

## A user waits on the preview and no event says why

**Signal:** installs with `opened`, `session_end` and no `preview_ready`, `dev_server_failed`, `no_project` or `framework_unsupported`; sessions of 5-300 s. **Cause:** four exits with a screen but no event. (1) `PlanRefusal.ChooseApp` mapped to no `StartCause`, so a monorepo root with several apps run without a terminal (`npx feega` from an agent, a script, the desktop app) showed "Dev server stopped: choose one" and tracked nothing; the "Choose app…" button only prints to the terminal there. (2) The webview waited for the page forever ("Waiting for the page to load…"), (3) showed "no Feega source map" when the bridge never connected (a Node server or static folder), neither reported. `preview_ready` is the bridge connecting, not the dev server answering. **Move:** every stall is a row of `StartCause` (`start-cause.ts`) mapped in `START_FAILURES` (`session.ts`); the webview reports `ToHost.PreviewStalled` after `PREVIEW_STALL_MS` and its text lives in `preview-load.ts`. A new stall is a new `StartCause` plus its message row in `first-run.ts` or `preview-load.ts`. To reproduce with the published package, preload a script that wraps `fetch` for `/api/v1/telemetry` (`node --require ./preload.cjs <pkg>/cli.cjs <dir> --open --no-open`), not `NODE_OPTIONS`: Next 15 breaks on two `--require` entries (`Cannot find module 'a b'`) because Feega appends its own.

## Workspace packages resolve to the checkout node_modules points at

**Signal:** a test imports `@feega/<pkg>/...` and ignores your edit in `packages/<pkg>` in a worktree whose `node_modules` is a symlink to another checkout. **Move:** keep the new code in the layer that uses it (`inspect/src/host/guess-refusal.ts`), or install in the worktree; CI installs its own, so it only bites locally.


## A new workspace package is invisible until it is linked and locked

**Signal:** `Could not resolve "@feega/<new-pkg>/..."` in esbuild or vitest right after creating `packages/<new-pkg>`, in a worktree with a symlinked `node_modules`. **Move:** add the `node_modules/@feega/<new-pkg>` link entry and the `packages/<new-pkg>` entry to `package-lock.json` (so `npm ci` stays in sync) and symlink the package into the shared `node_modules/@feega/` locally; esbuild entries outside `npm ci` can use an `alias` to `packages/<new-pkg>/src`.

## A text edited in a test repo no longer matches the built site

**Signal:** the e2e fails on `h1[data-feega]` or the click-to-field step on a second run, while the first passed.
**Move:** the built site is static and the sandbox repo moved on. Reset the sandbox branch to its baseline commit before each phase (`resetRepo` in `site-extension/test/e2e.mjs`).

## A rebuilt tool still runs the old server code

**Signal:** an e2e fails on behavior you just changed in `src/lib/server`, while the unit tests pass. **Move:** `site-extension/dist-tools/local-target.mjs` bundles the handlers; run `node site-extension/build.mjs` before every e2e.

## Another person's publish leaves your fields on the old text

**Signal:** after a teammate publishes, your next edit of the same field is refused as not publishable. **Move:** a publish keeps the draft row as `published`, and every open panel rebases the field to that text (`publishedBy` in `packages/cms-ui/src/model.ts`).

## A local Supabase from the CLI cannot take the migrations as they are

**Signal:** `db-migrate` stops at `relation "realtime.messages" does not exist`, then at `stripe.subscriptions`. **Move:** start the stack with `realtime` off and its own `project_id` and ports, create the `realtime.messages` and `topic()` stubs as `supabase_admin` and the `stripe` stub tables from `scripts/billing-rls-harness.mjs`, then run `db-migrate`. `scripts/invite-client-e2e.mjs` refuses any non-local database.

## The editor webview breaks on a message kind its handler table lacks

**Signal:** a new `ToView` kind makes every later handler silently stop in the browser, and the dialog waits forever. **Move:** `handlers` in `App.svelte` is a table over every `ToView` kind: add a row for each new kind, even when another component listens.

## The invite dialog waits forever when a host call never answers

**Signal:** "Invite client" stays on "Reading this project" with no error. **Move:** the form renders from local reads at once; the account call runs after it and posts `InviteAccountState`. Every account failure is a `Problem` in `invite-problems.ts` (one rule table: message and action); `invite-api.ts` types 404 on `/site-edit/*` as `NotAvailable` (production lacks those routes until Studio ships). A new host step that awaits the network goes through `within(stepMs, ...)` and a `Problem`.

## Studio on a site inside a monorepo finds texts in the other apps, or none

**Signal:** a text of the site shows as shared with another app of the repo, or as "Not found as plain text" though it is in the code (the repo has more than 800 text files, so the snapshot drops the site's). **Move:** register the site with `root` (`landing`): the snapshot, the routes and the commit only see files under it (`underRoot`, `withinRoot` in `repo-port.ts`). Tests, specs, `e2e`, `scripts` never count as sources. A site that builds its text in code (`lower(HERO)`) stays locked: the rendered text is not the literal.

## A site registered as feega.app is "not registered" at www.feega.app

**Signal:** Studio refuses a site that is registered, or the frame never answers, when the page redirects between the apex and www. **Move:** every address goes through `originOfAddress` and every comparison through `sameSite` (`packages/site-text/src/address.ts`); never `===` two origins. A message to the framed page goes to `alternatesOf(origin)`, since a redirect changes the frame's origin.
