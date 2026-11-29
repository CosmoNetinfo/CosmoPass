'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const cipher = require('./crypto');
const { decodeBase32 } = require('./totp');
const DB = 'vaultkey.vk', SALT = 'vaultkey.salt';
function validate(vault) {
  if (!vault || !Array.isArray(vault.entries) || vault.entries.length > 100000 || JSON.stringify(vault).length > 32 * 1024 * 1024) throw new Error('Struttura vault non valida.');
  const ids = new Set();
  for (const entry of vault.entries) {
    if (!entry || typeof entry.id !== 'string' || !entry.id || ids.has(entry.id) || typeof entry.name !== 'string' || typeof entry.password !== 'string') throw new Error('Voce vault non valida.');
    ids.add(entry.id);
    for (const key of ['id', 'name', 'username', 'password', 'url', 'notes', 'category', 'createdAt', 'updatedAt', 'totp']) if (entry[key] !== undefined && (typeof entry[key] !== 'string' || entry[key].length > 1000000)) throw new Error('Campo vault non valido.');
    if (entry.favorite !== undefined && typeof entry.favorite !== 'boolean') throw new Error('Preferito non valido.');
    if (entry.totp) decodeBase32(entry.totp);
  }
  if (vault.settings) {
    const { autoLockSeconds, clipboardSeconds } = vault.settings;
    if (!Number.isInteger(autoLockSeconds) || autoLockSeconds < 30 || autoLockSeconds > 3600 || !Number.isInteger(clipboardSeconds) || clipboardSeconds < 5 || clipboardSeconds > 300) throw new Error('Impostazioni non valide.');
  }
  return vault;
}
function atomicWrite(file, data, { backup = true, io = fs, exclusive = false } = {}) {
  const temp = `${file}.${crypto.randomUUID()}.tmp`;
  let handle;
  try {
    handle = io.openSync(temp, 'wx', 0o600); io.writeFileSync(handle, data); io.fsyncSync(handle); io.closeSync(handle); handle = undefined;
    if (backup && io.existsSync(file)) atomicWrite(`${file}.bak`, io.readFileSync(file), { backup: false, io });
    if (exclusive) { io.linkSync(temp, file); io.unlinkSync(temp); }
    else io.renameSync(temp, file);
  } finally {
    if (handle !== undefined) io.closeSync(handle);
    if (io.existsSync(temp)) io.unlinkSync(temp);
  }
}
function datedBackup(folder) {
  const stamp = `${new Date().toISOString().replace(/[:.]/g, '-')}-${crypto.randomUUID().slice(0, 8)}`;
  for (const name of [DB, SALT]) {
    const file = path.join(folder, name);
    if (fs.existsSync(file)) fs.copyFileSync(file, `${file}.${stamp}.bak`, fs.constants.COPYFILE_EXCL);
  }
}
function errorMessage(error, folder) {
  if (error.message === 'AUTH') return { code: 'AUTH', error: 'Password errata o file alterato.' };
  if (['EROFS', 'EACCES', 'EPERM'].includes(error.code)) return { code: 'READ_ONLY', error: 'Unità in sola lettura o accesso negato.' };
  if (['ENODEV', 'EIO', 'ENXIO'].includes(error.code) || (folder && !fs.existsSync(folder))) return { code: 'REMOVED', error: 'Unità rimossa o non disponibile.' };
  if (error.code === 'ENOENT') return { code: 'MISSING', error: 'File vault o salt mancante.' };
  if (error.code === 'EEXIST') return { code: 'EXISTS', error: 'Esiste già un vault. Per sostituirlo digita SOVRASCRIVI: prima verrà creato un backup con data.' };
  return { code: 'IO', error: error.message };
}
class VaultStore {
  constructor() { this.session = null; this.epoch = 0; }
  lock() { this.epoch++; this.session?.key.fill(0); this.session = null; }
  get vault() { if (!this.session) throw new Error('Vault bloccato.'); return structuredClone(this.session.vault); }
  async create(folder, password, confirmation, overwrite) {
    if (typeof password !== 'string' || password.length < 12 || password !== confirmation) throw new Error('Conferma la master password: minimo 12 caratteri.');
    const file = path.join(folder, DB);
    const exists = fs.existsSync(file) || fs.existsSync(path.join(folder, SALT));
    if (exists && overwrite !== 'SOVRASCRIVI') { const error = new Error(); error.code = 'EEXIST'; throw error; }
    const epoch = this.epoch; const salt = crypto.randomBytes(32); const key = await cipher.deriveKey(password, salt);
    try {
      if (this.epoch !== epoch) throw new Error('Operazione interrotta dal blocco.');
      if (exists) datedBackup(folder);
      const vault = { entries: [], version: 2, createdAt: new Date().toISOString(), settings: { autoLockSeconds: 300, clipboardSeconds: 30 } };
      atomicWrite(file, cipher.encrypt(vault, key, salt), { exclusive: !exists });
      this.lock(); this.session = { folder, key, salt, vault }; return this.vault;
    } catch (error) { key.fill(0); throw error; }
  }
  async open(folder, password) {
    const epoch = this.epoch, file = path.join(folder, DB), original = fs.readFileSync(file, 'utf8');
    let result; let migrated = false; let warning;
    if (original.trimStart().startsWith('{')) result = await cipher.unlockV2(original, password);
    else {
      const saltFile = path.join(folder, SALT), oldSalt = fs.readFileSync(saltFile, 'utf8');
      const vault = validate(await cipher.unlockV1(original, oldSalt, password));
      const salt = crypto.randomBytes(32), key = await cipher.deriveKey(password, salt);
      result = { vault, key, salt };
      try {
        if (this.epoch !== epoch) throw new Error('Blocco in corso.');
        for (const [target, contents] of [[`${file}.v1.bak`, original], [`${saltFile}.v1.bak`, oldSalt]]) {
          if (!fs.existsSync(target)) atomicWrite(target, contents, { backup: false, exclusive: true });
          else if (fs.readFileSync(target, 'utf8') !== contents) { datedBackup(folder); }
        }
        const text = cipher.encrypt({ ...vault, version: 2 }, key, salt);
        validate(cipher.decrypt(JSON.parse(text), key));
        atomicWrite(file, text);
        try { validate(cipher.decrypt(JSON.parse(fs.readFileSync(file, 'utf8')), key)); }
        catch (error) { atomicWrite(file, original, { backup: false }); throw error; }
        result.vault.version = 2; migrated = true;
      } catch (error) { warning = `Migrazione non completata; il vault v1 è conservato. ${errorMessage(error, folder).error}`; result.legacy = true; }
    }
    try {
      validate(result.vault);
      if (epoch !== this.epoch) throw new Error('Operazione interrotta dal blocco.');
      this.lock(); this.session = { ...result, folder };
      return { vault: this.vault, migrated, warning };
    } catch (error) { result.key.fill(0); throw error; }
  }
  save(vault) {
    validate(vault); if (!this.session) throw new Error('Vault bloccato.');
    if (this.session.legacy) throw new Error('Salvataggio disabilitato: risolvi il problema di migrazione e riapri il vault.');
    const next = structuredClone(vault); next.version = 2; next.updatedAt = new Date().toISOString();
    const old = new Map(this.session.vault.entries.map(e => [e.id, e]));
    for (const e of next.entries) if (old.has(e.id) && old.get(e.id).createdAt) e.createdAt = old.get(e.id).createdAt;
    atomicWrite(path.join(this.session.folder, DB), cipher.encrypt(next, this.session.key, this.session.salt));
    this.session.vault = next; return this.vault;
  }
  async changePassword(current, password, confirmation) {
    const session = this.session; if (!session || session.legacy) throw new Error('Apri un vault v2.');
    if (password.length < 12 || password !== confirmation) throw new Error('Conferma la nuova password: minimo 12 caratteri.');
    const checked = await cipher.unlockV2(fs.readFileSync(path.join(session.folder, DB), 'utf8'), current); checked.key.fill(0);
    const salt = crypto.randomBytes(32), key = await cipher.deriveKey(password, salt);
    try {
      if (session !== this.session) throw new Error('Vault bloccato.');
      datedBackup(session.folder);
      const text = cipher.encrypt(session.vault, key, salt); cipher.decrypt(JSON.parse(text), key);
      atomicWrite(path.join(session.folder, DB), text);
      session.key.fill(0); session.key = key; session.salt = salt;
    } catch (error) { key.fill(0); throw error; }
  }
}
module.exports = { VaultStore, validate, atomicWrite, datedBackup, errorMessage, DB, SALT };
