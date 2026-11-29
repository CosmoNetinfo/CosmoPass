'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const platform = process.argv[2], files = fs.readdirSync('dist');
const expected = { Windows: ['.exe'], macOS: ['.dmg','.zip'], Linux: ['.AppImage'] };
assert.ok(expected[platform], 'Sistema operativo non riconosciuto');
for (const suffix of expected[platform]) assert.ok(files.some(file => file.endsWith(suffix)), `Manca un pacchetto ${suffix}`);
if (platform === 'Windows') {
  for (const kind of ['Setup','Portable']) assert.ok(files.includes(`CosmoPass-${kind}-${require('../package.json').version}-x64.exe`), `Manca il file Windows ${kind} x64`);
}
const manifest = {Windows:'latest.yml',macOS:'latest-mac.yml',Linux:'latest-linux.yml'}[platform];
assert.ok(files.includes(manifest), `Mancano i metadati ${manifest}`);
const text = fs.readFileSync(path.join('dist',manifest),'utf8');
assert.match(text, new RegExp(`version: ${require('../package.json').version.replaceAll('.', '\\.')}`));
assert.match(text, /sha512:/);
if (platform === 'Windows') { assert.match(text, /CosmoPass-Setup-/); assert.doesNotMatch(text, /CosmoPass-Portable-/); }
console.log(`Pacchetti ${platform} e ${manifest} verificati, nessuna pubblicazione.`);
