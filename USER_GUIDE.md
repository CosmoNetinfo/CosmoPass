# Guida a CosmoPass 1.2.0

## Aprire o creare un archivio

Scegli la posizione con **Sfoglia** oppure dall’elenco delle unità. Gli archivi vecchi `vaultkey.vk` si aprono con la loro password; se sono v1 serve anche il corrispondente `vaultkey.salt`. Non vengono rinominati. Se esiste anche `cosmopass.vk`, la scelta “archivio precedente” apre il vecchio file.

**Crea un nuovo archivio** usa `cosmopass.vk`. Richiede una master password di almeno 12 caratteri, ripetuta due volte. Il minimo non si applica all’apertura degli archivi vecchi. Se nella cartella è già presente un archivio, la creazione viene rifiutata salvo digitare `SOVRASCRIVI`: prima vengono salvate copie con data, e i file con nome precedente restano presenti.

Non esiste recupero della master password. Scrivila e custodiscila al sicuro.

## Voci, ricerca e generatore

Sidebar, lista e dettaglio rimangono affiancati; a 800×600 il dettaglio può scorrere, mentre i pulsanti di salvataggio restano accessibili. **Nuova** crea una voce; **Salva** applica le modifiche. I campi non vengono salvati finché non confermi. Prima di cambiare voce o chiudere l’app compare un avviso se ci sono modifiche non salvate.

La password può essere vuota. Il campo URL ammette anche `google.com`, riferimenti `android://` o testo libero; **Apri** avvia il browser soltanto per indirizzi completi http/https. Le voci usano iniziale e colore derivati dal nome; nessuna icona di servizio viene scaricata.

**Genera** è sempre disponibile ad archivio aperto. Scegli lunghezza e gruppi, poi premi **Rigenera** o **Copia**. **Usa questa** appare soltanto quando è aperto il modulo di modifica di una voce; dopo averla usata devi salvare. La forza della password è una stima indicativa, mostrata anche come testo.

Scorciatoie: Ctrl/Cmd+N nuova, F ricerca, S salva, L blocca; Esc chiude il dialogo o il dettaglio con avviso sulle modifiche.

## Importare da Chrome

Esporta le password in CSV e premi **Importa CSV**. I campi quotati, le virgole, i doppi apici e le note multilinea vengono letti senza togliere spazi dalle password. Si importano le righe ben formate con password non vuota, conservando anche URL vuoti o non http/https. Un duplicato ha URL, username e password identici.

Il riepilogo mostra importate, duplicate e scartate. **Elimina il CSV in chiaro dopo l’importazione**, comprese le eventuali copie nel cestino o in cartelle sincronizzate.

## Temi e blocco

Il tema iniziale segue Windows o il sistema operativo in uso. Il pulsante sole/luna sceglie chiaro/scuro e ricorda la scelta sul computer. Il pulsante monitor ripristina la modalità di sistema.

**Blocca** o Ctrl/Cmd+L azzera la chiave attiva e svuota campi, ricerca, generatore e notifiche. Il blocco avviene anche dopo 5 minuti senza attività e su sospensione/blocco schermo: le modifiche non salvate si perdono. Gli appunti vengono puliti dopo 30 secondi e alla chiusura solo se contengono ancora quanto copiato dall’app. Un gestore di cronologia appunti può conservare copie proprie.

## Backup e migrazione

Conserva una copia separata dell’archivio su un altro supporto. Per un v1 copia insieme `vaultkey.vk` e `vaultkey.salt`; per il v2 basta il file `.vk`. Il salvataggio automatico mantiene la versione precedente in `.bak`. Queste copie nella stessa unità non proteggono dal guasto o dalla perdita della chiavetta.

Al primo sblocco di un v1 l’app crea le copie `.v1.bak` di vault e salt, poi scrive e rilegge il v2 nello stesso `vaultkey.vk`. Se la migrazione fallisce, il v1 resta disponibile e il salvataggio è disabilitato finché non risolvi l’errore e riapri. Non eliminare gli originali e le copie prima di aver verificato il contenuto.

## Aggiornamenti e pacchetti di prova

Il pulsante **Aggiornamenti** mostra lo stato e consente un controllo manuale. Nell’installer Windows e nell’AppImage Linux l’app controlla anche all’avvio e ogni quattro ore; scarica una nuova versione stabile e la installa alla chiusura. Prima salva le modifiche. Senza rete l’archivio continua a funzionare.

Su macOS i pacchetti non firmati richiedono installazione manuale. I pacchetti di prova si scaricano dagli artifact di [Actions](https://github.com/CosmoNetinfo/CosmoPass/actions/workflows/ci.yml); gli aggiornamenti automatici leggono solo le [Releases autorizzate](https://github.com/CosmoNetinfo/CosmoPass/releases). Non vengono pubblicate nuove Release durante questa fase.

I pacchetti sono privi di certificato: Windows può mostrare “app non riconosciuta”. macOS e Linux desktop non sono stati provati su macchine reali.
