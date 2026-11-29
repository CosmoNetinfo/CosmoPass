# CosmoPass 1.2.1 — versione di prova per Windows

Questa è una **Pre-release di prova**, autorizzata da Daniele. Prima di usarla con dati importanti, fai una copia di sicurezza dell’archivio. Per iniziare è preferibile usare password e account inventati.

## Quale file scaricare

- **`CosmoPass-Portable-1.2.1-x64.exe`**: scelta consigliata per la chiavetta USB. Non richiede installazione. Copia il file sulla chiavetta e avvialo da lì.
- **`CosmoPass-Setup-1.2.1-x64.exe`**: installer per usare CosmoPass sul PC. Scaricalo, avvialo e segui la procedura; poi apri CosmoPass dal collegamento creato.

I due file richiedono Windows a 64 bit. Chiudi eventuali altre finestre di CosmoPass prima di avviare la versione che vuoi usare.

`latest.yml` e il file `.blockmap` servono al sistema di aggiornamento dell’installer: non occorre aprirli o copiarli sulla chiavetta.

## Avviso Windows “app non riconosciuta”

L’app **non è firmata con un certificato**. Windows può mostrare “app non riconosciuta” o un avviso di SmartScreen. Verifica di aver scaricato il file da questa pagina ufficiale. Se decidi di procedere e Windows lo consente, puoi usare **Ulteriori informazioni → Esegui comunque**. Non disattivare antivirus o protezioni del sistema.

## Avvio da chiavetta e primo utilizzo

1. Copia la portable sulla chiavetta e avviala. La cartella del suo eseguibile viene proposta come posizione dell’archivio: i dati non vengono salvati nella cartella temporanea di estrazione del programma.
2. Per un archivio già presente seleziona il file e inserisci la master password. I vecchi `vaultkey.vk` e `vaultkey.salt` restano utilizzabili e non vengono rinominati. Al primo sblocco di un v1 vengono create copie `.v1.bak` prima della migrazione verificata.
3. Per partire da zero premi **Crea un nuovo archivio**, scegli una master password di almeno 12 caratteri e ripetila. Il nuovo file si chiama `cosmopass.vk` e resta selezionato anche dopo il blocco.
4. Premi **Nuova**, inserisci i dati e poi **Salva**. Puoi cercare le voci, usare categorie, generare password e copiarle negli appunti.
5. Prima di estrarre la chiavetta attendi il salvataggio, blocca l’archivio, chiudi l’app ed espelli la chiavetta da Windows.

Se usi l’installer, premi **Sfoglia** per scegliere la cartella sulla chiavetta o sul PC. Se ci sono sia `cosmopass.vk` sia `vaultkey.vk`, il menu mostra entrambi i nomi. La creazione accanto a un vecchio archivio non lo sostituisce; se viene richiesta la parola `SOVRASCRIVI`, leggi l’avviso e conserva prima una copia separata.

## Importare le password da Chrome

Esporta le password da Google Password Manager in un file CSV. In CosmoPass apri l’archivio, premi **Importa CSV** e scegli quel file. Il risultato indica quante voci sono state importate, duplicate o scartate. I duplicati hanno URL, username e password uguali.

**Dopo l’importazione elimina il CSV in chiaro**, anche dalle eventuali copie nel cestino o nelle cartelle sincronizzate. Controlla alcune voci importate prima di eliminare eventuali copie di sicurezza.

## Master password e copie di sicurezza

**La master password non è recuperabile.** Non esiste un pulsante per reimpostarla. Scrivila e custodiscila al sicuro, separata dalla chiavetta.

Per fare una copia manuale, blocca l’archivio e chiudi CosmoPass, poi copia `cosmopass.vk` su un secondo supporto. Se stai ancora usando un archivio v1, copia insieme `vaultkey.vk` e `vaultkey.salt`. Conserva i file originali e le copie `.v1.bak` finché non hai verificato la migrazione. Il file `.bak` della versione precedente, conservato sulla stessa unità, non protegge dal guasto o dalla perdita della chiavetta.

## Aggiornamenti e funzioni ancora mancanti

Questa Pre-release non viene proposta agli utenti del canale stabile. Nell’installer, gli aggiornamenti futuri richiedono una conferma prima del download e una seconda conferma prima dell’installazione; la semplice chiusura non installa nulla. Nella portable il controllo aggiornamenti è disattivato: le nuove versioni si scaricano manualmente.

Non sono ancora disponibili: backup automatico sul PC, cronologia delle ultime password, cambio master password dall’interfaccia, ripristino guidato dei backup, preferiti e ordinamento, TOTP e controllo complessivo delle password deboli o ripetute. L’import da Edge e Firefox non è dichiarato disponibile. Non ci sono cloud o sincronizzazione. Il blocco è fisso a 5 minuti e la pulizia appunti a 30 secondi.

## Limiti e prove eseguite

- I test automatici coprono vecchi e nuovi archivi, CSV, generatore, 47 servizi con icone locali, domini ingannevoli, selezione dopo la creazione e conferme separate per gli aggiornamenti.
- L’avvio del **vero EXE portable x64** viene verificato su Windows in CI: apertura/migrazione di un archivio v1 finto, creazione e salvataggio di un nuovo archivio, blocco e riapertura dalla cartella dell’eseguibile. Si usa una cartella che simula la chiavetta: **non è una prova su USB fisica**.
- L’installer NSIS viene generato e i metadati sono verificati; la sua installazione interattiva e un aggiornamento reale da una Release non sono stati provati. I consensi all’aggiornamento sono provati con un updater simulato, senza installare aggiornamenti veri.
- Non sono allegati pacchetti macOS o Linux a questa Release. Il desktop di questi sistemi non è stato provato su macchine reali.
- Un keylogger, malware o un PC compromesso può leggere ciò che digiti o visualizzi. La forza indicata è una stima, non una garanzia. Le icone dei servizi non certificano il sito. I gestori della cronologia appunti possono conservare copie indipendenti.
- Non è stato svolto un audit indipendente. `npm audit --audit-level=high` è il controllo automatico richiesto; restano segnalazioni moderate upstream negli strumenti di build.

## Segnalare problemi

Apri una [segnalazione su GitHub](https://github.com/CosmoNetinfo/CosmoPass/issues) indicando: versione **1.2.1**, portable o installer, versione di Windows, passaggi per riprodurre il problema e messaggio di errore. Usa dati inventati negli screenshot. **Non allegare l’archivio reale, la master password o il CSV delle password.**

Per una vulnerabilità usa una [segnalazione riservata](https://github.com/CosmoNetinfo/CosmoPass/security/advisories/new).

Codice MIT; mascotte, logo e marchio Cosmonet riservati. Un progetto [Cosmonet](https://www.cosmonet.info/).
