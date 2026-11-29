'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { VaultStore, atomicWrite, validate, errorMessage } = require('../lib/vault-store');
const cipher = require('../lib/crypto');
const { importCSV } = require('../lib/csv');
const { generate } = require('../lib/generator');
function folder(t) { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vaultkey-test-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; }
function legacy(dir) { for (const [file, fixture] of [['vaultkey.vk', 'legacy.vk.fixture'], ['vaultkey.salt', 'legacy.salt.fixture']]) fs.copyFileSync(path.join(__dirname, 'fixtures', fixture), path.join(dir, file)); }
test('apertura fixture creata con il codice v1 originale, password brevi consentite', async t => {
  const dir = folder(t); legacy(dir);
  const vault = await cipher.unlockV1(fs.readFileSync(path.join(dir, 'vaultkey.vk'), 'utf8'), fs.readFileSync(path.join(dir, 'vaultkey.salt'), 'utf8'), 'fixture-v1');
  assert.equal(vault.entries[0].password, ' finta, "password" ');
  await assert.rejects(cipher.unlockV1(fs.readFileSync(path.join(dir, 'vaultkey.vk'), 'utf8'), fs.readFileSync(path.join(dir, 'vaultkey.salt'), 'utf8'), 'errata'), /AUTH/);
});
test('migrazione v1 verificata, copie intatte e riapertura v2', async t => {
  const dir = folder(t); legacy(dir); const original = fs.readFileSync(path.join(dir, 'vaultkey.vk'));
  const store = new VaultStore(); t.after(() => store.lock());
  const r = await store.open(dir, 'fixture-v1'); assert.equal(r.migrated, true); assert.deepEqual(fs.readFileSync(path.join(dir, 'vaultkey.vk.v1.bak')), original); assert.ok(fs.existsSync(path.join(dir, 'vaultkey.salt.v1.bak')));
  store.lock(); const next = await store.open(dir, 'fixture-v1'); assert.equal(next.vault.entries[0].createdAt, '2024-01-01T00:00:00.000Z');
});
test('v1 incompleto: nessuna voce persa, campi null normalizzati e password vuote salvabili', async t => {
  const dir = folder(t), store = new VaultStore(); t.after(() => store.lock());
  for (const [file, fixture] of [['vaultkey.vk', 'incomplete.vk.fixture'], ['vaultkey.salt', 'incomplete.salt.fixture']]) fs.copyFileSync(path.join(__dirname, 'fixtures', fixture), path.join(dir, file));
  const original = fs.readFileSync(path.join(dir, 'vaultkey.vk'));
  const opened = await store.open(dir, 'fixture-v1');
  assert.equal(opened.migrated, true); assert.equal(opened.vault.entries.length, 5);
  const entries = opened.vault.entries;
  assert.equal(entries[0].password, ''); assert.equal(entries[1].name, 'android://hash@com.example'); assert.equal(entries[1].password, '');
  assert.equal(entries[2].name, 'Senza nome'); assert.equal(entries[3].name, 'https://example.com'); assert.ok(entries[3].id);
  for (const key of ['password', 'username', 'url', 'notes', 'category', 'createdAt', 'updatedAt']) assert.equal(entries[2][key], '');
  assert.equal(entries[4].name, '  Nome  '); assert.equal(entries[4].password, ' p, " q '); assert.equal(entries[4].notes, 'Nota originale');
  assert.deepEqual(fs.readFileSync(path.join(dir, 'vaultkey.vk.v1.bak')), original);
  entries[0].notes = 'Modificata senza aggiungere una password';
  const saved = store.save(opened.vault); assert.equal(saved.entries[0].password, ''); store.lock();
  const reopened = await store.open(dir, 'fixture-v1'); assert.deepEqual(reopened.vault, saved);
});
test('migrazione fallita mantiene originale v1 e blocca salvataggio', async t => {
  const dir = folder(t); legacy(dir); const file = path.join(dir, 'vaultkey.vk'), original = fs.readFileSync(file);
  fs.mkdirSync(`${file}.v1.bak`); // Impedisce la creazione/verifica del backup su ogni piattaforma.
  const store = new VaultStore(); t.after(() => store.lock()); const r = await store.open(dir, 'fixture-v1');
  assert.ok(r.warning); assert.equal(r.migrated, false); assert.deepEqual(fs.readFileSync(file), original); assert.throws(() => store.save(r.vault), /migrazione/);
});
test('v2: password errata, contenuto, tag e intestazione alterati vengono rifiutati', async t => {
  const dir = folder(t), store = new VaultStore(); t.after(() => store.lock());
  await store.create(dir, 'password-finta-123', 'password-finta-123'); const file = path.join(dir, 'vaultkey.vk'), text = fs.readFileSync(file, 'utf8'); store.lock();
  await assert.rejects(store.open(dir, 'sbagliata'), /AUTH/);
  for (const property of ['data', 'tag', 'salt', 'iv']) { const json = JSON.parse(text); json[property] = (json[property][0] === 'A' ? 'B' : 'A') + json[property].slice(1); fs.writeFileSync(file, JSON.stringify(json)); await assert.rejects(store.open(dir, 'password-finta-123'), /AUTH/); }
  const json = JSON.parse(text); json.kdf.N = 262144; fs.writeFileSync(file, JSON.stringify(json)); await assert.rejects(store.open(dir, 'password-finta-123'), /AUTH/);
});
test('no sovrascrittura, conferma nuova password, backup con data solo con parola esatta', async t => {
  const dir = folder(t), store = new VaultStore(); t.after(() => store.lock()); legacy(dir); const original = fs.readFileSync(path.join(dir, 'vaultkey.vk'));
  await assert.rejects(store.create(dir, 'breve', 'breve'), /12/);
  await assert.rejects(store.create(dir, 'nuova-password-123', 'diversa'), /Conferma/);
  await assert.rejects(store.create(dir, 'nuova-password-123', 'nuova-password-123'), { code: 'EEXIST' }); assert.deepEqual(fs.readFileSync(path.join(dir, 'vaultkey.vk')), original);
  await store.create(dir, 'nuova-password-123', 'nuova-password-123', 'SOVRASCRIVI'); const backups = fs.readdirSync(dir).filter(x => /vaultkey\.vk\..*\.bak$/.test(x)); assert.ok(backups.some(x => fs.readFileSync(path.join(dir, x)).equals(original)));
});
test('salvataggio conserva createdAt e .bak; errore non modifica stato o file', async t => {
  const dir = folder(t), store = new VaultStore(); t.after(() => store.lock()); await store.create(dir, 'password-finta-123', 'password-finta-123');
  let vault = store.vault; vault.entries.push({ id: '1', name: 'Prova', password: 'abc', createdAt: '2020-01-01' }); store.save(vault);
  const file = path.join(dir, 'vaultkey.vk'), before = fs.readFileSync(file); vault = store.vault; vault.entries[0].name = 'Aggiornata'; delete vault.entries[0].createdAt; store.save(vault);
  assert.equal(store.vault.entries[0].createdAt, '2020-01-01'); assert.deepEqual(fs.readFileSync(`${file}.bak`), before);
  const saved = store.vault, bytes = fs.readFileSync(file); fs.unlinkSync(`${file}.bak`); fs.mkdirSync(`${file}.bak`); vault = store.vault; vault.entries[0].password = 'non salvata';
  assert.throws(() => store.save(vault)); assert.deepEqual(store.vault, saved); assert.deepEqual(fs.readFileSync(file), bytes); assert.ok(!fs.readdirSync(dir).some(x => x.endsWith('.tmp')));
});
test('scrittura atomica: fsync precede rename e rename fallita conserva originale', t => {
  const dir = folder(t), file = path.join(dir, 'prova'); fs.writeFileSync(file, 'prima'); const calls = [];
  const io = { ...fs, fsyncSync(fd) { calls.push('fsync'); fs.fsyncSync(fd); }, renameSync() { calls.push('rename'); throw new Error('guasto'); } };
  assert.throws(() => atomicWrite(file, 'dopo', { io, backup: false }), /guasto/); assert.deepEqual(calls, ['fsync', 'rename']); assert.equal(fs.readFileSync(file, 'utf8'), 'prima');
});
test('blocco durante derivazione non riapre sessione e chiave precedente azzerata', async t => {
  const dir = folder(t), store = new VaultStore(); await store.create(dir, 'password-finta-123', 'password-finta-123'); const key = store.session.key; const opening = store.open(dir, 'password-finta-123'); store.lock(); assert.ok(key.every(x => x === 0)); await assert.rejects(opening, /blocco/); assert.equal(store.session, null);
});
test('CSV RFC 4180: BOM, CRLF, virgole, doppi apici, note multilinea e spazi esatti', () => {
  const text = '\uFEFFname,url,username,password,note\r\n"Esempio",https://example.com, utente ,"  pa,ss""word  ","riga 1\r\nriga 2"\r\nErrato,::::,u,p,n\r\nIncompleta,https://example.org\r\nValido,https://example.net,u,p,n\r\n';
  const result = importCSV(text); assert.equal(result.imported, 3); assert.equal(result.discarded, 1); assert.equal(result.entries[0].password, '  pa,ss"word  '); assert.equal(result.entries[0].username, ' utente '); assert.equal(result.entries[0].notes, 'riga 1\r\nriga 2');
  assert.equal(importCSV(text, result.entries).duplicate, 3);
});
test('CSV: URL arbitrari conservati, nome con fallback e solo password vuote o righe malformate scartate', () => {
  const rows = [
    ['Nome esplicito', 'https://example.com/percorso', 'u', ' p, "q" '],
    ['', 'https://host.example/path', 'u', 'p'],
    ['', 'android://hash@com.example', 'u', 'p'],
    ['', 'android://', 'u', 'p'],
    ['', '', 'u', 'p'],
    ['', 'google.com', 'u', 'p'],
    ['', 'javascript:alert(1)', 'u', 'p'],
    ['', 'ftp://ftp.example/path', 'u', 'p'],
    ['', '  google.com  ', 'u', ' '],
    ['Password vuota', 'https://example.org', 'u', ''],
  ];
  const csv = ['name,url,username,password', ...rows.map(row => row.map(value => '"' + value.replaceAll('"', '""') + '"').join(',')), 'Riga,incompleta'].join('\r\n');
  const result = importCSV(csv); assert.equal(result.imported, 9); assert.equal(result.discarded, 2);
  assert.deepEqual(result.entries.map(e => e.url), rows.slice(0, 9).map(row => row[1]));
  assert.deepEqual(result.entries.map(e => e.password), rows.slice(0, 9).map(row => row[3]));
  assert.deepEqual(result.entries.map(e => e.name), ['Nome esplicito', 'host.example', 'com.example', 'Senza nome', 'Senza nome', 'Senza nome', 'Senza nome', 'ftp.example', 'Senza nome']);
  assert.equal(importCSV(csv, result.entries).duplicate, 9);
});
test('CSV Chrome, duplicati esatti e riga malformata isolata', () => {
  const r = importCSV('url,username,password,httpRealm\nhttps://example.com,u," pa,ss ",\nhttps://example.com,u," pa,ss ",\nhttps://example.com,u,p2,\nhttps://example.com,u,bad"quote,\nhttps://example.net,u,p,\n'); assert.equal(r.imported, 3); assert.equal(r.duplicate, 1); assert.equal(r.discarded, 1);
  assert.equal(importCSV('name,url,username,password\nChrome,https://example.com,u,p').imported, 1);
  const recovered = importCSV('name,url,username,password\nErrata,https://example.com,u,"non chiusa\nValida,https://example.net,u,p\n');
  assert.equal(recovered.imported, 1); assert.equal(recovered.discarded, 1);
});
test('generatore: tutti i gruppi scelti, nessun gruppo non scelto, opzioni invalide', () => {
  for (let n = 0; n < 100; n++) { const password = generate({ length: 20 }); assert.equal(password.length, 20); for (const pattern of [/[A-Z]/, /[a-z]/, /[0-9]/, /[^A-Za-z0-9]/]) assert.match(password, pattern); }
  assert.match(generate({ length: 10, upper: false, lower: false, symbols: false }), /^\d{10}$/);
  assert.throws(() => generate({ upper: false, lower: false, digits: false, symbols: false })); assert.throws(() => generate({ length: -1 }));
});
test('validazione struttura e categorie di errore distinte', () => {
  assert.throws(() => validate({ entries: [{}] })); assert.equal(errorMessage(new Error('AUTH')).code, 'AUTH'); assert.equal(errorMessage({ code: 'ENOENT' }).code, 'MISSING'); assert.equal(errorMessage({ code: 'EROFS' }).code, 'READ_ONLY'); assert.equal(errorMessage({ code: 'ENODEV' }).code, 'REMOVED');
});
