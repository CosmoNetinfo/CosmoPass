'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os'), path = require('node:path');
const { portableDirectory } = require('../lib/portable');
test('portable Windows: usa la cartella originale della chiavetta, non quella di estrazione temporanea', () => {
  const folder = path.join(os.tmpdir(), 'Chiavetta di prova');
  assert.equal(portableDirectory('win32', { PORTABLE_EXECUTABLE_DIR:folder, TEMP:path.join(os.tmpdir(),'estrazione') }), path.resolve(folder));
  assert.equal(portableDirectory('win32', {}), null);
  assert.equal(portableDirectory('win32', { PORTABLE_EXECUTABLE_DIR:'cartella-relativa' }), null);
  assert.equal(portableDirectory('linux', { PORTABLE_EXECUTABLE_DIR:folder }), null);
});
