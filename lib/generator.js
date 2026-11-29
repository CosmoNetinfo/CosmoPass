'use strict';
const { randomInt } = require('node:crypto');
function generate(options = {}) {
  const { length = 20, upper = true, lower = true, digits = true, symbols = true } = options;
  const groups = [upper && 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', lower && 'abcdefghijklmnopqrstuvwxyz', digits && '0123456789', symbols && '!@#$%^&*()_+-=[]{}|;:,.<>?'].filter(Boolean);
  if (!groups.length || !Number.isInteger(length) || length < groups.length || length > 256) throw new Error('Scegli almeno un gruppo e una lunghezza valida.');
  const alphabet = groups.join('');
  const result = groups.map(group => group[randomInt(group.length)]);
  while (result.length < length) result.push(alphabet[randomInt(alphabet.length)]);
  for (let i = result.length - 1; i > 0; i--) { const j = randomInt(i + 1); [result[i], result[j]] = [result[j], result[i]]; }
  return result.join('');
}
module.exports = { generate };
