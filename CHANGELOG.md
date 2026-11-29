# Changelog

Tutte le modifiche rilevanti a CosmoPass sono documentate in questo file.

Il formato segue [Keep a Changelog](https://keepachangelog.com/it/1.0.0/),
e il progetto adotta il [Semantic Versioning](https://semver.org/lang/it/).

---

## 1.2.1 — prova Windows autorizzata da Daniele

- Include le correzioni 1.2.0: selezione di cosmopass.vk dopo creazione e blocco, 47 servizi e domini ingannevoli, mascotte esclusa dai successi, consensi separati per download e installazione.
- Aggiunge Windows portable x64 oltre a NSIS, con nomi file distinti e proposta della cartella dell’eseguibile originale.
- Verifica l’avvio del vero EXE portable in CI con archivi finti nella cartella che simula una chiavetta; controlli di rete disattivati in portable.
- Prepara una sola Pre-release v1.2.1 con i soli pacchetti Windows e guida italiana; tag e pubblicazione subordinati ai controlli verdi.

## 1.2.0 — Capsula e rinomina CosmoPass (sorgente, nessuna Release)

Correzioni successive:
- Dopo la creazione, selezione aggiornata su cosmopass.vk presente; il blocco non ripristina la scelta legacy. Testo di affiancamento corretto nelle cartelle con solo vaultkey.vk.
- Riconoscimento offline di 47 servizi con icone locali in lista e dettaglio, iniziale per gli sconosciuti e test sui domini ingannevoli.
- Mascotte rimossa dai messaggi di successo e mantenuta negli avvisi.
- Conferme separate nel main per download e installazione degli aggiornamenti; nessuna installazione automatica alla chiusura.

- Realizzazione della proposta Capsula scelta da Daniele, temi chiaro/scuro che seguono il sistema e scelta locale memorizzata.
- Nuovo logo alieno/lucchetto, mascotte originale, icone funzionali SVG locali, tre pannelli affiancati e avatar derivati dal nome.
- Indicatore forza testuale, generatore sempre accessibile, dialoghi e avvisi sulle modifiche non salvate, scorciatoie e layout minimo 800×600.
- Nome, appId, configurazione installer e repository aggiornati a CosmoPass. Nuovi file cosmopass.vk; vecchi nomi conservati, entrambi selezionabili nella stessa cartella.
- Codice MIT; mascotte, loghi e marchio Cosmonet riservati e separati dalla licenza del codice.
- Su richiesta aggiuntiva: build GitHub Actions Windows/macOS/Linux come artifact, metadati updater e gestione degli aggiornamenti/offline. macOS non firmato usa installazione manuale.
- README, guida e sicurezza aggiornati. Nessun tag o Release creato; funzioni rimanenti della fase 3 rimandate.

## 1.1.0 — Fase 1 (sorgente, nessuna Release)

- Moduli reali per cifratura, archivio, CSV e generatore; test con node --test e fixture v1 originale.
- Formato v2 AES-256-GCM con intestazione autenticata e scrypt; migrazione con copie v1 e rilettura di verifica.
- Salvataggi atomici con fsync e backup, protezione dalla sovrascrittura e conferma master password per nuovi vault.
- CSV con campi quotati e multilinea, conteggi e conservazione degli spazi nelle password; createdAt conservato.
- Sandbox Electron, CSP locale, DOM senza interpolazioni HTML e chiave nel main.
- Blocco a 5 minuti, sospensione/blocco schermo, pulizia condizionale appunti a 30 secondi.
- Electron 45.5.0, electron-builder 26.18.0 (tag npm latest) e Node 24 in CI. Rimangono segnalazioni moderate upstream nella catena di build.
- TOTP e fasi successive rimandati al controllo e al via di Daniele.

## [1.0.0] - 2026-02-18

### Aggiunto
- 🔐 Cifratura AES-256-GCM con autenticazione integrata
- 🔑 Derivazione chiave PBKDF2-SHA512 (310.000 iterazioni)
- 💾 Salvataggio vault su chiavetta USB
- 🔍 Rilevamento automatico USB su Windows, macOS e Linux
- ✨ Generatore password crittograficamente sicuro (CSPRNG)
- 📊 Indicatore visivo della forza della password
- 🏷️ Categorie per le voci (Web, App, Banca, Altro)
- 🔍 Ricerca istantanea nel vault
- 📋 Copia password con un clic negli appunti
- 🔒 Blocco vault con pulizia della memoria
- 📁 Selezione manuale della cartella vault (alternativa a USB)
- 🖥️ Interfaccia dark mode con design brutalist

### Sicurezza
- IV casuale da 96-bit generato ad ogni salvataggio
- Auth Tag GCM da 128-bit per protezione da manomissioni
- Salt da 256-bit generato alla creazione del vault
- La master password non viene mai persistita su disco
- Context isolation abilitata nel renderer Electron
