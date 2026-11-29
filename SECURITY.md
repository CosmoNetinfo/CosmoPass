# Sicurezza di CosmoPass

## Cifratura e compatibilità

Il formato v2 usa AES-256-GCM con chiave di 32 byte, IV casuale di 12 byte e tag di 16 byte. Scrypt usa N=131072, r=8, p=1 e maxmem=256 MiB; il salt casuale è di 32 byte. L’intestazione del JSON è autenticata come AAD. La stringa interna `VaultKey/2` resta invariata per compatibilità, anche per i nuovi file `cosmopass.vk`.

I file v1 usano PBKDF2-SHA512 con 310000 iterazioni e salt separato; la migrazione conserva le copie originali e verifica il risultato rileggendolo. I vecchi file `vaultkey.vk` e `vaultkey.salt` non vengono rinominati. Campi mancanti/null vengono normalizzati senza perdere le voci; le password vuote restano consentite. I test usano esclusivamente dati finti e fixture create dalle funzioni originali.

Le scritture usano un temporaneo, fsync e rename; la versione precedente resta `.bak`. Le sostituzioni esplicite richiedono conferma testuale e copie con data. Se una scrittura fallisce, lo stato salvato in memoria non viene aggiornato. La protezione non garantisce il comportamento dell’hardware in caso di guasto o interruzione di corrente: servono copie su un altro supporto.

## Processi e rete

La chiave derivata e il percorso restano nel main Electron. Il renderer riceve le voci decifrate necessarie all’interfaccia, non conserva la master password dopo l’operazione e usa DOM API, `textContent` e `value`. Sandbox e context isolation sono attive; navigazioni, nuove finestre, webview e permessi vengono bloccati. L’IPC valida l’origine e la struttura dei salvataggi; non esiste lettura generica di file dal renderer.

La CSP usa risorse locali e `connect-src 'none'`. Font e icone non richiedono rete. L’unica rete del processo principale riguarda gli aggiornamenti; l’apertura volontaria di URL http/https passa al browser di sistema. Il tema è l’unica preferenza memorizzata localmente dal renderer; non contiene segreti.

Il controllo aggiornamenti non invia voci, password o percorsi dell’archivio. Usa la configurazione GitHub di CosmoPass, accetta soltanto versioni stabili più nuove e gestisce gli errori offline. Windows NSIS e Linux AppImage usano electron-updater; su macOS senza firma il controllo resta disponibile ma l’installazione è manuale. I pacchetti sono non firmati: non è disponibile una garanzia di autenticità basata su un certificato del produttore. Il workflow di prova ha permessi GitHub in sola lettura e non pubblica Release o tag.

Download e installazione automatici sono disabilitati. Ognuna delle due operazioni richiede una conferma distinta, verificata nel main prima di chiamare electron-updater. La sola chiusura dell’app non installa un aggiornamento scaricato. L’installazione autorizzata blocca l’archivio e pulisce gli appunti prima di avviare il riavvio.

Il riconoscimento dei servizi confronta il dominio esatto o un sottodominio delimitato da un punto, usando solo icone locali. Nomi delle voci, userinfo, percorso e query non determinano il servizio. I test includono domini ingannevoli e omografi. L’icona identifica una corrispondenza del catalogo: non verifica la sicurezza del sito né quella dei sottodomini.

## Blocco e limiti

Il blocco azzera il Buffer della chiave attiva e svuota campi, ricerca, generatore e notifiche. Scatta dopo cinque minuti di inattività e su sospensione o blocco schermo. La pulizia appunti aspetta trenta secondi e controlla che il testo sia ancora quello copiato dall’app; avviene anche alla chiusura.

Un keylogger, malware, software privilegiato o PC compromesso può catturare dati durante l’uso. JavaScript e il sistema operativo non garantiscono la cancellazione fisica di tutte le copie dalla memoria, dallo swap, dai dump o dalla cronologia appunti. Una password debole resta attaccabile offline. La master password dimenticata non è recuperabile. Non è stato eseguito un audit indipendente.

## Segnalazioni

Usa le [GitHub Security Advisories](https://github.com/CosmoNetinfo/CosmoPass/security/advisories/new) per comunicazioni riservate. Non allegare archivi reali o password alle issue pubbliche. Test, verifiche desktop e `npm audit --audit-level=high` vengono eseguiti in CI; il loro superamento non sostituisce un audit indipendente.
