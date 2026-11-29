'use strict';
const { createHmac } = require('node:crypto');
function decodeBase32(text) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const input = text.toUpperCase().replace(/\s/g, '').replace(/=+$/, '');
  if (!/^[A-Z2-7]+$/.test(input)) throw new Error('Segreto TOTP Base32 non valido.');
  let bits = 0, value = 0; const bytes = [];
  for (const c of input) { value = (value << 5) | alphabet.indexOf(c); bits += 5; if (bits >= 8) { bytes.push((value >>> (bits - 8)) & 255); bits -= 8; } }
  if (!bytes.length) throw new Error('Segreto TOTP non valido.');
  return Buffer.from(bytes);
}
function totp(secret, time = Date.now(), { digits = 6, period = 30, algorithm = 'sha1' } = {}) {
  if (![6, 8].includes(digits) || !['sha1', 'sha256', 'sha512'].includes(algorithm) || period !== 30) throw new Error('Parametri TOTP non validi.');
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(Math.floor(time / 1000 / period)));
  const hmac = createHmac(algorithm, decodeBase32(secret)).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 15;
  return ((hmac.readUInt32BE(offset) & 0x7fffffff) % (10 ** digits)).toString().padStart(digits, '0');
}
module.exports = { decodeBase32, totp };
