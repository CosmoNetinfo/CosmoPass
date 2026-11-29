Fixture generata prima della modifica della cifratura eseguendo le funzioni
deriveKey/encrypt originali di test-crypto.js al commit 62ed866.
Password pubblica: fixture-v1. Contiene solo dati inventati.
PBKDF2-SHA512, 310000 iterazioni, salt 32 byte, AES-256-GCM.
Formato v1: base64(IV 12 byte + tag 16 byte + ciphertext).
Le estensioni .vk.fixture e .salt.fixture evitano i file vault reali in git.

incomplete.vk.fixture e incomplete.salt.fixture: stessa password pubblica e
funzioni originali del commit 62ed866, con cinque voci finte contenenti
campi mancanti/null e password vuote. Verificano apertura, migrazione senza
perdita di voci, conservazione dei backup e successivo salvataggio v2.
