'use strict';
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const scrypt = promisify(crypto.scrypt);
const pbkdf2 = promisify(crypto.pbkdf2);
const KDF = Object.freeze({ name: 'scrypt', N: 131072, r: 8, p: 1 });
const maxmem = 256 * 1024 * 1024;
function decode(value, size) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) throw new Error('AUTH');
  const bytes = Buffer.from(value, 'base64');
  if (bytes.toString('base64') !== value || (size && bytes.length !== size)) throw new Error('AUTH');
  return bytes;
}
function header(file) {
  if (file.format !== 'VaultKey/2' || JSON.stringify(file.kdf) !== JSON.stringify(KDF)) throw new Error('AUTH');
  decode(file.salt, 32); decode(file.iv, 12);
  return Buffer.from(JSON.stringify({ format: file.format, kdf: file.kdf, salt: file.salt, iv: file.iv }));
}
async function deriveKey(password, salt) {
  return scrypt(password, salt, 32, { N: KDF.N, r: KDF.r, p: KDF.p, maxmem });
}
function encrypt(vault, key, salt) {
  const file = { format: 'VaultKey/2', kdf: { ...KDF }, salt: salt.toString('base64'), iv: crypto.randomBytes(12).toString('base64') };
  const cipher = crypto.createCipheriv('aes-256-gcm', key, decode(file.iv, 12));
  cipher.setAAD(header(file));
  file.data = Buffer.concat([cipher.update(JSON.stringify(vault), 'utf8'), cipher.final()]).toString('base64');
  file.tag = cipher.getAuthTag().toString('base64');
  return JSON.stringify(file);
}
function decrypt(file, key) {
  const aad = header(file);
  const cipher = crypto.createDecipheriv('aes-256-gcm', key, decode(file.iv, 12));
  cipher.setAAD(aad); cipher.setAuthTag(decode(file.tag, 16));
  return JSON.parse(Buffer.concat([cipher.update(decode(file.data)), cipher.final()]).toString('utf8'));
}
async function unlockV2(text, password) {
  let key;
  try {
    const file = JSON.parse(text); header(file);
    const salt = decode(file.salt, 32);
    key = await deriveKey(password, salt);
    return { vault: decrypt(file, key), key, salt };
  } catch { key?.fill(0); throw new Error('AUTH'); }
}
async function unlockV1(text, saltText, password) {
  let key;
  try {
    const salt = decode(saltText, 32);
    key = await pbkdf2(password, salt, 310000, 32, 'sha512');
    const bytes = decode(text);
    const cipher = crypto.createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
    cipher.setAuthTag(bytes.subarray(12, 28));
    return JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]).toString('utf8'));
  } catch { throw new Error('AUTH'); } finally { key?.fill(0); }
}
module.exports = { KDF, deriveKey, encrypt, decrypt, unlockV1, unlockV2 };
