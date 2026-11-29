'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createUpdateController } = require('../lib/updater');
function fixture(t, options = {}) {
  const updater = new EventEmitter(), calls = { download: 0, install: 0 };
  updater.checkForUpdates = async () => { updater.emit('checking-for-update'); updater.emit('update-not-available'); };
  updater.downloadUpdate = async () => { calls.download++; updater.emit('update-downloaded', { version: '1.2.1' }); return ['finto.exe']; };
  updater.quitAndInstall = () => { calls.install++; };
  const controller = createUpdateController({ updater, packaged: true, platform: 'win32', env: {}, ...options });
  t.after(() => controller.dispose()); return { updater, controller, calls };
}
test('disponibilità notificata senza download e consenso separato per scaricare e installare', async t => {
  const { updater, controller, calls } = fixture(t);
  assert.equal(updater.autoDownload, false); assert.equal(updater.autoInstallOnAppQuit, false); assert.equal(updater.allowDowngrade, false); assert.equal(updater.allowPrerelease, false);
  assert.equal((await controller.check()).status, 'current'); updater.emit('update-available', { version: '1.2.1' });
  assert.equal(controller.getState().status, 'available'); assert.deepEqual(calls, { download: 0, install: 0 });
  for (const consent of [undefined, false, 'true', 1]) await assert.rejects(controller.download(consent), /Conferma/);
  assert.equal((await controller.download(true)).status, 'ready'); assert.deepEqual(calls, { download: 1, install: 0 });
  for (const consent of [undefined, false, 'true', 1]) assert.throws(() => controller.install(consent), /Conferma/);
  assert.equal(controller.install(true).status, 'installing'); assert.deepEqual(calls, { download: 1, install: 1 });
  assert.throws(() => controller.install(true), /Nessun aggiornamento/);
});
test('evento downloaded non autorizzato e controllo periodico non saltano i consensi', async t => {
  const { updater, controller, calls } = fixture(t); updater.emit('update-downloaded', { version:'1.2.1' }); assert.equal(controller.getState().status, 'idle');
  updater.emit('update-available', { version:'1.2.1' }); await controller.download(true); await controller.check();
  assert.equal(controller.getState().status, 'ready'); assert.equal(calls.install, 0); assert.equal(updater.autoInstallOnAppQuit, false);
  assert.deepEqual(Object.keys(controller.getState()).sort(), ['message','status','version']);
});
test('offline: rifiuto asincrono, errore sincrono ed evento error non interrompono l’app', async t => {
  const { updater, controller } = fixture(t); updater.checkForUpdates = async () => { throw new Error('ENOTFOUND'); }; assert.equal((await controller.check()).status, 'offline');
  updater.checkForUpdates = () => { throw new Error('rete assente'); }; assert.equal((await controller.check()).status, 'offline');
  assert.doesNotThrow(() => updater.emit('error', new Error('rete assente'))); assert.equal(controller.getState().status, 'offline');
});
test('errore download e installazione non abilita installazioni alla chiusura', async t => {
  const { updater, controller } = fixture(t); updater.emit('update-available', { version:'1.2.1' }); updater.downloadUpdate = async () => { throw new Error('offline'); };
  assert.equal((await controller.download(true)).status, 'offline'); assert.throws(() => controller.install(true), /Nessun aggiornamento/); assert.equal(updater.autoInstallOnAppQuit, false);
});
test('sviluppo e portable non chiamano la rete', async t => {
  for (const options of [{ packaged:false }, { env:{ PORTABLE_EXECUTABLE_DIR:'X:/app' } }]) {
    const { updater, controller } = fixture(t, options); updater.checkForUpdates = () => assert.fail('Rete vietata'); controller.start(); assert.equal((await controller.check()).status, 'disabled');
  }
});
test('Linux AppImage richiede consensi; macOS senza firma resta manuale', async t => {
  const unpacked = fixture(t, { platform:'linux' }); assert.equal((await unpacked.controller.check()).status, 'disabled');
  const linux = fixture(t, { platform:'linux', env:{ APPIMAGE:'/home/demo/CosmoPass.AppImage' } }); assert.equal(linux.updater.autoDownload, false); assert.equal(linux.updater.autoInstallOnAppQuit, false);
  const mac = fixture(t, { platform:'darwin' }); assert.equal(mac.updater.autoDownload, false); mac.updater.emit('update-available',{version:'1.2.1'}); assert.equal(mac.controller.getState().status, 'manual'); await assert.rejects(mac.controller.download(true), /Nessun aggiornamento/);
});
