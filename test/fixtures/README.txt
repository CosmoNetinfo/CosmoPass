Fixture generata prima della modifica della cifratura eseguendo le funzioni
deriveKey/encrypt originali di test-crypto.js al commit 62ed866.
Password pubblica: fixture-v1. Contiene solo dati inventati.
PBKDF2-SHA512, 310000 iterazioni, salt 32 byte, AES-256-GCM.
Formato v1: base64(IV 12 byte + tag 16 byte + ciphertext).
Le estensioni .vk.fixture e .salt.fixture evitano i file vault reali in git.
