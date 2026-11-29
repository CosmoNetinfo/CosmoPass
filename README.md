<p align="center"><img src="assets/logo.svg" width="88" alt="Logo CosmoPass"></p>

# CosmoPass

Le tue password in un archivio cifrato locale, sulla chiavetta USB o sul computer.

[![CI](https://github.com/CosmoNetinfo/CosmoPass/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/CosmoNetinfo/CosmoPass/actions/workflows/ci.yml)
[![Codice MIT](https://img.shields.io/badge/codice-MIT-087FA3)](LICENSE)
[![Electron](https://img.shields.io/badge/Electron-45-47848F)](https://www.electronjs.org/)

CosmoPass è il nuovo nome di VaultKey. La versione 1.2.1 di prova include la proposta **Capsula**, scelta da Daniele: temi chiaro e scuro, colori Cosmonet, mascotte originale e lista con dettaglio affiancato, oltre alla portable Windows x64.

## L’interfaccia

| Chiaro | Scuro |
| --- | --- |
| ![Schermata di blocco chiara](docs/screenshots/blocco-chiaro.png) | ![Schermata di blocco scura](docs/screenshots/blocco-scuro.png) |
| ![Dettaglio chiaro](docs/screenshots/dettaglio-chiaro.png) | ![Dettaglio scuro](docs/screenshots/dettaglio-scuro.png) |
| ![Generatore chiaro](docs/screenshots/generatore-chiaro.png) | ![Generatore scuro](docs/screenshots/generatore-scuro.png) |

Schermate acquisite dall’app con dati inventati. Altre immagini in [docs/screenshots](docs/screenshots), compreso il layout a 800×600. La mascotte appare nel blocco, negli stati vuoti e negli avvisi, mai nei messaggi di successo. Lista e dettaglio riconoscono 47 servizi dal dominio esatto o dai suoi sottodomini e usano icone locali; per i servizi sconosciuti resta l’iniziale colorata. Il riconoscimento non certifica l’autenticità del sito.

## Pacchetti di prova e download

Apri [GitHub Actions](https://github.com/CosmoNetinfo/CosmoPass/actions/workflows/ci.yml), scegli una esecuzione verde di `main` e scarica gli **artifact** in fondo alla pagina. Può essere necessario accedere a GitHub. Gli artifact vengono conservati per 14 giorni.

| Sistema | Pacchetto prodotto da Actions | Verifica desktop |
| --- | --- | --- |
| Windows x64 | Portable `.exe`, installer NSIS `.exe`, metadati e blockmap | Electron e avvio del vero EXE portable in CI |
| macOS Intel e Apple Silicon | `.dmg` e `.zip`, metadati | Non testato su un Mac reale |
| Linux x64 | `.AppImage` e metadati | Non testato su Linux desktop reale |

Il workflow esegue i test e l’audit prima delle build e crea i pacchetti come artifact. **Nessun tag o Release viene creato automaticamente.** Daniele ha autorizzato una sola eccezione: la [Pre-release Windows 1.2.1 di prova](https://github.com/CosmoNetinfo/CosmoPass/releases/tag/v1.2.1), pubblicabile solo dopo test, audit e CI verdi. Le pubblicazioni successive restano soggette al suo via libera.

Non è configurato un certificato di firma. Windows può mostrare l’avviso **“app non riconosciuta”**; i pacchetti macOS non sono firmati né notarizzati. Una build riuscita su CI non equivale a una prova completa di installazione su quel sistema.

Per la chiavetta usa **CosmoPass-Portable-1.2.1-x64.exe**: copialo sulla USB e avvialo; propone la propria cartella per l’archivio. Per installare sul PC usa **CosmoPass-Setup-1.2.1-x64.exe**. I nomi dei due file sono distinti. La prova di avvio della portable usa una cartella che simula la chiavetta, non una USB fisica. La guida semplice per questa prova è in [docs/PROVA-1.2.1.md](docs/PROVA-1.2.1.md). Le altre funzioni della fase 3 restano rimandate.

## Uso rapido

1. Premi **Sfoglia** e scegli la cartella dell’archivio oppure seleziona un’unità dalla lista.
2. Apri l’archivio esistente con la sua password, oppure scegli **Crea un nuovo archivio**: nuova master password di almeno 12 caratteri, digitata due volte.
3. Premi **Nuova** e salva la voce. Username, password, riferimenti ad app e note restano nell’archivio cifrato.
4. Usa **Genera** per una password casuale, **Importa CSV** per Chrome e **Blocca** quando hai finito.

Il tema segue il sistema operativo. Il pulsante sole/luna permette di scegliere chiaro o scuro e memorizza la preferenza; l’icona monitor ripristina il tema del sistema.

Scorciatoie Ctrl/Cmd+N nuova voce, F ricerca, S salva, L blocca. Esc chiude il dialogo o il dettaglio. L’app avvisa prima di abbandonare modifiche non salvate; il blocco automatico prevale e le elimina. Leggi [USER_GUIDE.md](USER_GUIDE.md).

## Compatibilità con VaultKey

I **nuovi** archivi si chiamano `cosmopass.vk` e usano il formato v2 a file unico. Gli archivi esistenti `vaultkey.vk` e l’eventuale `vaultkey.salt` **non vengono rinominati**. Se una cartella contiene entrambi i tipi di archivio, puoi scegliere il file dal suo nome. Dopo la creazione viene selezionato `cosmopass.vk`, indicato come presente, anche al successivo blocco e sblocco. I salvataggi mantengono il nome dell’archivio aperto.

Al primo sblocco di un v1, CosmoPass conserva `vaultkey.vk.v1.bak` e `vaultkey.salt.v1.bak`, migra il contenuto nello stesso `vaultkey.vk` e lo rilegge per verificare la cifratura. Se la migrazione fallisce, il v1 resta disponibile e le modifiche vengono bloccate. Voci con password vuota, campi mancanti o null vengono conservate e normalizzate.

Ogni salvataggio conserva la versione precedente in `.bak`. La sovrascrittura richiede `SOVRASCRIVI` e prima crea copie con data; creare un nuovo `cosmopass.vk` non rinomina né elimina un vecchio `vaultkey.vk`. Conserva copie separate del tuo archivio prima di aggiornare o rimuovere la chiavetta.

## Aggiornamenti automatici

L’app installata controlla GitHub all’avvio e ogni quattro ore. Puoi usare il pulsante **Aggiornamenti** per un controllo manuale. Propone soltanto versioni stabili più nuove; un errore di rete lascia l’app utilizzabile offline. Il controllo non avvia il download: l’app avvisa e chiede una conferma per scaricare, poi una seconda conferma per installare e riavviare.

- **Windows NSIS:** scegli **Scarica**, conferma il download e, quando è pronto, scegli **Installa e riavvia** e conferma separatamente. La sola chiusura dell’app non installa l’aggiornamento.
- **Linux AppImage:** stesso comportamento con conferme separate quando l’app è avviata come AppImage e il file può essere aggiornato.
- **macOS senza firma Apple:** controllo della versione e installazione manuale. L’auto-update nativo richiede un’app firmata, come indicato dalla [documentazione Electron](https://github.com/electron/electron/blob/main/docs/api/auto-updater.md).
- **Sviluppo:** nessun controllo di rete. Gli artifact di Actions servono alle prove e non alimentano l’auto-update: questo legge le future Releases autorizzate e i relativi `latest*.yml`.
- **Portable Windows:** controllo aggiornamenti disattivato; le nuove versioni si scaricano manualmente. La Pre-release 1.2.1 non viene proposta dal canale stabile.

La catena di configurazione e i casi offline sono coperti da test. L’installazione completa di un aggiornamento da una nuova Release non è stata provata: in questo intervento non vengono pubblicate Releases.

## Sicurezza

AES-256-GCM con intestazione autenticata (AAD), salt casuale da 32 byte e scrypt N=131072, r=8, p=1, chiave da 32 byte. I v1 PBKDF2 restano leggibili. Chiave e percorso dell’archivio rimangono nel processo principale Electron; sandbox, CSP locale e DOM senza interpolazioni HTML proteggono il renderer.

Blocco fisso dopo **5 minuti** di inattività e su sospensione/blocco schermo. Gli appunti vengono puliti dopo **30 secondi** e alla chiusura, soltanto se contengono ancora il testo copiato dall’app. L’unica rete applicativa prevista è il controllo/scaricamento aggiornamenti; l’apertura volontaria di un sito avvia il browser di sistema.

**Limiti:** un keylogger o un PC compromesso può leggere ciò che digiti o visualizzi. Una master password dimenticata non è recuperabile: scrivila e custodiscila in un posto sicuro. Non è stato eseguito un audit indipendente. La stima di forza non garantisce la sicurezza; JavaScript, il sistema operativo e i gestori degli appunti possono conservare copie dei segreti. Vedi [SECURITY.md](SECURITY.md).

## Sviluppo e build

Richiede Node >=22.12 (CI: Node 24), npm e una sessione grafica per le prove Electron.

```sh
git clone https://github.com/CosmoNetinfo/CosmoPass.git
cd CosmoPass
npm ci
npm test
npm audit --audit-level=high
npm start
npm run test:desktop
```

`npm run build-win`, `npm run build-mac` e `npm run build-linux` producono pacchetti in `dist/` con `--publish never`. Le build macOS richiedono macOS. Actions usa i runner nativi dei tre sistemi e conserva anche i metadati necessari all’updater.

`lib/` contiene cifratura, archivio, CSV, generatore, servizi, portable e controllo aggiornamenti; `test/` verifica i moduli reali e contiene fixture v1 finte; `main.js` e `preload.js` gestiscono Electron; `renderer.js`, `theme.js`, `index.html` e `styles.css` gestiscono l’interfaccia vanilla. `tools/` contiene le verifiche desktop e dei pacchetti. TOTP, backup automatico sul PC e cronologia password non fanno parte della versione 1.2.1.

## Licenza e marchio

Il **codice è MIT**: [LICENSE](LICENSE). **Mascotte, logo e marchio Cosmonet sono riservati ed esclusi dalla MIT**, comprese le loro riproduzioni nelle bozze e negli screenshot. Le icone funzionali originali restano MIT. Dettagli in [assets/LICENSE-ASSETS.md](assets/LICENSE-ASSETS.md).

Un progetto [Cosmonet](https://www.cosmonet.info/).
