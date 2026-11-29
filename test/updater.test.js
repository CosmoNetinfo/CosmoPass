'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createUpdateController } = require('../lib/updater');
function fixture(t, options = {}) {
  const updater = new EventEmitter(); updater.checkForUpdates = async () => { updater.emit('checking-for-update'); updater.emit('update-not-available'); };
  const controller = createUpdateController({ updater, packaged: true, platform: 'win32', env: {}, ...options });
  t.after(() => controller.dispose()); return { updater, controller };
}
test('updater Windows: download e installazione alla chiusura, solo versioni stabili', async t => {
  const { updater, controller } = fixture(t); assert.equal(updater.autoDownload, true); assert.equal(updater.autoInstallOnAppQuit, true); assert.equal(updater.allowDowngrade, false); assert.equal(updater.allowPrerelease, false);
  assert.equal((await controller.check()).status, 'current'); updater.emit('update-available', { version:'1.2.1' }); assert.equal(controller.getState().status, 'downloading');
  updater.emit('update-downloaded', { version:'1.2.1', path:'percorso-privato' }); assert.deepEqual(Object.keys(controller.getState()).sort(), ['message','status','version']); assert.equal(controller.getState().status, 'ready');
});
test('offline: rifiuto asincrono, errore sincrono ed evento error non interrompono l’app', async t => {
  const { updater, controller } = fixture(t); updater.checkForUpdates = async () => { throw new Error('ENOTFOUND'); }; assert.equal((await controller.check()).status, 'offline');
  updater.checkForUpdates = () => { throw new Error('rete assente'); }; assert.equal((await controller.check()).status, 'offline');
  assert.doesNotThrow(() => updater.emit('error', new Error('rete assente'))); assert.equal(controller.getState().status, 'offline');
});
test('sviluppo e portable non chiamano la rete', async t => {
  for (const options of [{ packaged:false }, { env:{ PORTABLE_EXECUTABLE_DIR:'X:/app' } }]) {
    const { updater, controller } = fixture(t, options); updater.checkForUpdates = () => assert.fail('Rete vietata'); controller.start(); assert.equal((await controller.check()).status, 'disabled');
  }
});
test('Linux usa auto-update soltanto sotto AppImage; macOS senza firma resta manuale', async t => {
  const unpacked = fixture(t, { platform:'linux' }); assert.equal((await unpacked.controller.check()).status, 'disabled');
  const linux = fixture(t, { platform:'linux', env:{ APPIMAGE:'/home/demo/CosmoPass.AppImage' } }); assert.equal(linux.updater.autoDownload, true);
  const mac = fixture(t, { platform:'darwin' }); assert.equal(mac.updater.autoDownload, false); assert.equal(mac.updater.autoInstallOnAppQuit, false); mac.updater.emit('update-available',{version:'1.2.1'}); assert.equal(mac.controller.getState().status, 'manual');
});
