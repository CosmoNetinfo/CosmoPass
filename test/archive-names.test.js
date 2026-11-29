'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { VaultStore, DB, LEGACY_DB, SALT } = require('../lib/vault-store');
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cosmopass-nomi-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
test('nuovi archivi cosmopass.vk; salvataggio e riapertura senza salt separato', async t => {
  const dir = fixture(t), store = new VaultStore(); t.after(() => store.lock());
  await store.create(dir, 'password-finta-123', 'password-finta-123');
  assert.equal(fs.existsSync(path.join(dir, DB)), true); assert.equal(fs.existsSync(path.join(dir, LEGACY_DB)), false); assert.equal(fs.existsSync(path.join(dir, SALT)), false);
  const vault = store.vault; vault.entries.push({ id: 'nuova', name: 'Nuova', password: '' }); store.save(vault); store.lock();
  assert.equal((await store.open(dir, 'password-finta-123')).vault.entries[0].name, 'Nuova');
  assert.ok(fs.existsSync(path.join(dir, `${DB}.bak`)));
});
test('legacy v1 mantiene nome vaultkey.vk e salt originale dopo migrazione e salvataggio', async t => {
  const dir = fixture(t), store = new VaultStore(); t.after(() => store.lock());
  fs.copyFileSync(path.join(__dirname, 'fixtures/legacy.vk.fixture'), path.join(dir, LEGACY_DB));
  fs.copyFileSync(path.join(__dirname, 'fixtures/legacy.salt.fixture'), path.join(dir, SALT));
  const salt = fs.readFileSync(path.join(dir, SALT));
  const r = await store.open(dir, 'fixture-v1'); assert.equal(r.migrated, true); store.save(r.vault);
  assert.equal(fs.existsSync(path.join(dir, DB)), false); assert.deepEqual(fs.readFileSync(path.join(dir, SALT)), salt); assert.ok(fs.existsSync(path.join(dir, `${LEGACY_DB}.v1.bak`)));
  store.lock(); assert.equal((await store.open(dir, 'fixture-v1')).vault.entries[0].id, 'legacy');
});
test('v2 legacy e CosmoPass coesistono: entrambi selezionabili e nessuna rinomina', async t => {
  const dir = fixture(t), store = new VaultStore(); t.after(() => store.lock());
  await store.create(dir, 'vecchia-password-123', 'vecchia-password-123');
  const old = store.vault; old.entries.push({ id: 'vecchia', name: 'Vecchia', password: '' }); store.save(old); store.lock();
  fs.renameSync(path.join(dir, DB), path.join(dir, LEGACY_DB)); const original = fs.readFileSync(path.join(dir, LEGACY_DB));
  await assert.rejects(store.create(dir, 'nuova-password-123', 'nuova-password-123'), { code: 'EEXIST' });
  await store.create(dir, 'nuova-password-123', 'nuova-password-123', 'SOVRASCRIVI');
  assert.deepEqual(fs.readFileSync(path.join(dir, LEGACY_DB)), original); store.lock();
  assert.equal((await store.open(dir, 'vecchia-password-123', LEGACY_DB)).vault.entries[0].id, 'vecchia'); store.lock();
  assert.equal((await store.open(dir, 'nuova-password-123', DB)).vault.entries.length, 0);
  await assert.rejects(store.open(dir, 'x', '../altro.vk'), /Archivio non valido/);
});
