'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { dialog, clipboard, powerMonitor, nativeTheme } = require('electron');
const { EventEmitter } = require('node:events');
const { createUpdateController } = require('../lib/updater');
exports.run = async ({ app, window, store, describe, lock, clearClipboard, timers, setUpdateController }) => {
  const timeout = setTimeout(() => { console.error('Timeout verifica desktop'); app.exit(1); }, 60000);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cosmopass-desktop-'));
  const screenshotDir = path.join(__dirname, '../docs/screenshots'); fs.mkdirSync(screenshotDir, { recursive: true });
  const errors = [], dialogs = [], oldDialog = dialog.showOpenDialog, oldMessageBox = dialog.showMessageBox;
  window.webContents.on('console-message', event => { if (event.level === 'error') errors.push(event.message); });
  const js = source => window.webContents.executeJavaScript(source, true);
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  const wait = async condition => { for (let n = 0; n < 120; n++) { if (await js(condition)) return; await pause(100); } throw new Error(`Attesa scaduta: ${condition}`); };
  const snapshot = async name => { await pause(200); fs.writeFileSync(path.join(screenshotDir, `${name}.png`), (await window.webContents.capturePage()).toPNG()); };
  const key = (keyCode, modifiers = ['control']) => { window.focus(); window.webContents.focus(); window.webContents.sendInputEvent({ type: 'keyDown', keyCode, modifiers }); window.webContents.sendInputEvent({ type: 'keyUp', keyCode, modifiers }); };
  let previousTheme;
  dialog.showOpenDialog = async () => { const file = dialogs.shift(); assert.ok(file, 'Dialogo non previsto'); return { canceled: false, filePaths: [file] }; };
  try {
    await pause(1800);
    previousTheme = await js(`localStorage.getItem('cosmopass-theme')`);
    await js(`cosmoTheme.setPreference('system')`); nativeTheme.themeSource = 'dark'; await wait(`document.documentElement.dataset.theme === 'dark'`);
    nativeTheme.themeSource = 'light'; await wait(`document.documentElement.dataset.theme === 'light'`);
    await js(`$('theme-toggle').click()`); assert.equal(await js(`localStorage.getItem('cosmopass-theme')`), 'dark');
    await new Promise(resolve => { window.webContents.once('did-finish-load', resolve); window.webContents.reload(); });
    await pause(200); assert.equal(await js(`document.documentElement.dataset.theme`), 'dark');
    nativeTheme.themeSource = 'light'; assert.equal(await js(`document.documentElement.dataset.theme`), 'dark');
    await js(`$('theme-system').click()`); await wait(`document.documentElement.dataset.theme === 'light'`);
    assert.equal(await js(`typeof api.readFile`), 'undefined'); assert.equal(await js(`typeof api.totp`), 'undefined');
    assert.equal(window.webContents.getLastWebPreferences().sandbox, true);
    const empty = path.join(root, 'vuoto'); fs.mkdirSync(empty); dialogs.push(empty);
    const browse = await js(`api.selectFolder()`); assert.equal(browse.choice.hasVault, false);
    assert.equal((await js(`api.openVault({choice:${JSON.stringify(browse.choice.id)},masterPassword:'qualunque'})`)).code, 'MISSING');
    for (const [file, fixture] of [['vaultkey.vk','legacy.vk.fixture'],['vaultkey.salt','legacy.salt.fixture']]) fs.copyFileSync(path.join(__dirname, '../test/fixtures', fixture), path.join(root, file));
    const choice = describe(root);
    await js(`addChoice(${JSON.stringify(choice)}); $('master-pwd').value='fixture-v1'; unlock()`);
    assert.ok(store.session, 'Sblocco v1 dentro Electron'); assert.equal(store.session.vault.version, 2);
    assert.equal(fs.readFileSync(path.join(root, 'vaultkey.vk'), 'utf8')[0], '{'); assert.equal(await js(`$('master-pwd').value`), '');
    console.log(`scrypt e migrazione verificati dentro Electron ${process.versions.electron}, Node ${process.versions.node}`);
    const vault = store.vault;
    vault.entries = [{ id: 'xss', name: '<img src=x onerror=alert(1)>', username: '<script>alert(1)</script>', password: ' finta,"password" ', notes: '</textarea><img src=x>', url: 'https://example.com', category: 'web', createdAt: '2024-01-01T00:00:00.000Z' }];
    const saved = await js(`api.saveVault(${JSON.stringify(vault)})`); assert.ok(saved.success, saved.error); await js(`enter(${JSON.stringify(saved.vault)}); selectEntry(state.vault.entries[0])`);
    assert.equal(await js(`$('entry-name').value`), vault.entries[0].name); assert.equal(await js(`document.querySelectorAll('#detail-form img,#detail-form script,#entries-list script').length`), 0);
    const serviceVault = store.vault; serviceVault.entries[0].url = 'https://accounts.google.com';
    const serviceSaved = await js(`api.saveVault(${JSON.stringify(serviceVault)})`); assert.ok(serviceSaved.success, serviceSaved.error); await js(`enter(${JSON.stringify(serviceSaved.vault)}); selectEntry(state.vault.entries[0])`);
    await wait(`document.querySelector('#detail-avatar img')?.naturalWidth > 0`);
    assert.equal(await js(`document.querySelector('#detail-avatar img').getAttribute('src')`), 'assets/services/google.svg');
    assert.equal(await js(`document.querySelector('#entries-list .avatar img').getAttribute('src')`), 'assets/services/google.svg');
    await js(`$('entry-url').value='https://google.com.evil.example'; state.dirty=true; saveEntry()`);
    assert.equal(await js(`document.querySelectorAll('#entries-list .avatar img,#detail-avatar img').length`), 0);
    assert.equal(await js(`$('detail-avatar').textContent`), '<');
    assert.equal(await js(`$('toast-container').querySelectorAll('img').length`), 0);
    assert.equal((await js(`api.openExternal('file:///C:/Windows/System32/calc.exe')`)).success, false);
    await js(`$('btn-generate').click()`); await wait(`$('gen-output')?.textContent.length === 20`); await js(`$('dialog-ok').click()`); await wait(`!$('dialog').open`); assert.equal(await js(`$('entry-password').value.length`), 20);
    await js(`saveEntry()`); assert.equal(store.vault.entries[0].createdAt, '2024-01-01T00:00:00.000Z');
    assert.equal(await js(`$('toast-container').querySelectorAll('img').length`), 0);
    console.log('Desktop: DOM sicuro e generatore verificati');
    for (const url of ['google.com', 'android://hash@com.example', '']) {
      await js(`$('entry-url').value=${JSON.stringify(url)}; $('entry-password').value=''; state.dirty=true`);
      assert.equal(await js(`$('detail-form').checkValidity()`), true);
      await js(`$('detail-form').requestSubmit()`);
      await wait(`state.dirty === false && !working`);
      assert.equal(store.vault.entries[0].url, url); assert.equal(store.vault.entries[0].password, '');
      if (url) assert.equal((await js(`api.openExternal(${JSON.stringify(url)})`)).success, false);
    }
    const reopenedEmpty = await js(`api.openVault({choice:${JSON.stringify(choice.id)},masterPassword:'fixture-v1'})`);
    assert.equal(reopenedEmpty.success, true); assert.equal(reopenedEmpty.vault.entries[0].password, '');
    console.log('Desktop: salvataggio password vuota e URL liberi verificato; Apri rifiuta schemi non http/https');
    const csv = path.join(root, 'finto.csv'); fs.writeFileSync(csv, '\uFEFFname,url,username,password,note\r\nCSV,https://csv.example.com,u,"  pa,ss""word  ","nota\r\nmultilinea"\r\nPassword vuota,no,u,,n\r\n'); dialogs.push(csv);
    await js(`$('btn-import').click()`); await wait(`state.vault.entries.some(e=>e.name==='CSV')`);
    assert.equal(store.vault.entries.find(e => e.name === 'CSV').password, '  pa,ss"word  '); assert.match(await js(`$('toast-container').textContent`), /Importate: 1 · duplicate: 0 · scartate: 1/);
    assert.equal(await js(`$('toast-container').querySelectorAll('img[src="assets/mascotte.png"]').length`), 1);
    dialogs.push(csv); await js(`$('btn-import').click()`); await wait(`$('toast-container').textContent.includes('duplicate: 1')`);
    console.log('Desktop: CSV e conteggi verificati');
    // Forza un errore di backup: il modello salvato in memoria non deve cambiare.
    const file = path.join(root, 'vaultkey.vk'), previous = store.vault; fs.unlinkSync(`${file}.bak`); fs.mkdirSync(`${file}.bak`);
    await js(`selectEntry(state.vault.entries[0])`);
    await js(`$('entry-name').value='Non salvata'; state.dirty=true; saveEntry().catch(e=>toast(e.message,true))`);
    assert.deepEqual(store.vault, previous); assert.deepEqual(await js(`state.vault`), previous); assert.match(await js(`$('toast-container').textContent`), /Errore|sola lettura|negato/i);
    assert.equal(await js(`$('toast-container').querySelectorAll('img[src="assets/mascotte.png"]').length`), 1);
    console.log('Desktop: rollback verificato');
    assert.equal(timers().inactivity._idleTimeout, 300000);
    const copied = await js(`api.copy('segreto-finto')`); assert.ok(copied.success); assert.equal(await clipboard.readText(), 'segreto-finto'); assert.equal(timers().clipboardTimer._idleTimeout, 30000);
    console.log('Desktop: copia verificata');
    await clipboard.writeText('testo scritto dopo'); await clearClipboard(); assert.equal(await clipboard.readText(), 'testo scritto dopo');
    await js(`api.copy('da-cancellare')`); await timers().clipboardTimer._onTimeout(); assert.equal(await clipboard.readText(), '');
    console.log('Desktop: pulizia appunti verificata');
    powerMonitor.emit('suspend'); await wait(`state.vault === null`); assert.equal(store.session, null);
    console.log('Desktop: sospensione verificata');
    assert.equal(await js(`$('entry-password').value + $('entry-notes').value + $('search-box').value + $('toast-container').textContent`), '');
    fs.rmdirSync(`${file}.bak`);
    const reopened = await js(`api.openVault({choice:${JSON.stringify(choice.id)},masterPassword:'fixture-v1'})`); assert.ok(reopened.success, reopened.error); await js(`enter(${JSON.stringify(reopened.vault)})`);
    timers().inactivity._onTimeout(); await wait(`state.vault === null`); assert.equal(store.session, null);
    const again = await js(`api.openVault({choice:${JSON.stringify(choice.id)},masterPassword:'fixture-v1'})`); assert.ok(again.success, again.error); await js(`enter(${JSON.stringify(again.vault)})`);
    powerMonitor.emit('lock-screen'); await wait(`state.vault === null`);
    const created = await js(`api.createVault({choice:${JSON.stringify(browse.choice.id)},masterPassword:'nuova-password-finta',confirmation:'nuova-password-finta'})`); assert.ok(created.success, created.error); lock();
    const denied = await js(`api.createVault({choice:${JSON.stringify(browse.choice.id)},masterPassword:'nuova-password-finta',confirmation:'nuova-password-finta'})`); assert.equal(denied.code, 'EXISTS');
    assert.ok(fs.existsSync(path.join(empty, 'cosmopass.vk'))); assert.equal(fs.existsSync(path.join(empty, 'vaultkey.vk')), false);
    // Scorciatoie e conferme sulle modifiche non salvate.
    const activeNew = await js(`api.openVault({choice:${JSON.stringify(browse.choice.id)},masterPassword:'nuova-password-finta'})`); assert.ok(activeNew.success, activeNew.error);
    await js(`enter(${JSON.stringify(activeNew.vault)})`);
    key('F'); await wait(`document.activeElement.id === 'search-box'`);
    key('N'); await wait(`!$('detail-form').hidden && state.current === null`);
    await js(`$('entry-name').value='Voce di prova'; $('entry-url').value='android://esempio'; $('entry-password').value=''`);
    key('S'); await wait(`state.vault.entries.some(e=>e.name==='Voce di prova') && !state.dirty`);
    await js(`$('entry-notes').value='Bozza non salvata'; $('entry-notes').dispatchEvent(new Event('input',{bubbles:true})); $('btn-new-entry').click()`);
    await wait(`$('dialog').open`); await js(`$('dialog-cancel').click()`); assert.equal(await js(`$('entry-notes').value`), 'Bozza non salvata');
    window.close(); await wait(`$('dialog').open`); await js(`$('dialog-cancel').click()`); assert.equal(window.isDestroyed(), false);
    assert.equal(await js(`state.dirty`), true);
    key('Escape', []);
    await wait(`$('dialog').open`); await js(`$('dialog-ok').click()`); await wait(`$('detail-form').hidden`);
    await js(`$('btn-generate').click()`); await wait(`$('gen-output')?.textContent.length === 20`); assert.equal(await js(`$('dialog-ok').hidden`), true); await js(`$('dialog-cancel').click()`);
    key('L'); await wait(`state.vault === null`);
    // Creazione nella cartella di un legacy: nessuna sostituzione, selezione moderna aggiornata.
    const oldBytes = fs.readFileSync(path.join(root, 'vaultkey.vk'));
    await js(`addChoice(${JSON.stringify(describe(root, 'vaultkey.vk'))}); $('btn-create-vault').click()`);
    await wait(`$('dialog').open && $('new-password') !== null`);
    const creationMessage = await js(`$('dialog-body').textContent`);
    assert.match(creationMessage, /accanto a vaultkey\.vk/); assert.match(creationMessage, /non verrà sostituito né rinominato/); assert.doesNotMatch(creationMessage, /Prima della sostituzione/);
    await js(`$('new-password').value='master-ui-finta-123'; $('confirmation').value='master-ui-finta-123'; $('overwrite').value='SOVRASCRIVI'; $('dialog-ok').click()`);
    await wait(`state.vault !== null && !working && state.choices.find(c=>c.id===$('usb-select').value)?.archive === 'current'`);
    assert.deepEqual(fs.readFileSync(path.join(root, 'vaultkey.vk')), oldBytes);
    assert.match(await js(`$('usb-select').selectedOptions[0].textContent`), /cosmopass\.vk · presente/);
    const currentId = await js(`$('usb-select').value`);
    const currentVault = store.vault; currentVault.entries.push({ id:'nuovo-archivio', name:'Archivio appena creato', password:'' });
    const currentSaved = await js(`api.saveVault(${JSON.stringify(currentVault)})`); assert.ok(currentSaved.success, currentSaved.error); await js(`enter(${JSON.stringify(currentSaved.vault)}); $('btn-lock').click()`);
    await wait(`state.vault === null`); assert.equal(await js(`$('usb-select').value`), currentId);
    await js(`$('master-pwd').value='master-ui-finta-123'; $('unlock-form').requestSubmit()`);
    await wait(`state.vault?.entries[0]?.id === 'nuovo-archivio' && !working`); assert.equal(store.session.filename, 'cosmopass.vk');
    await js(`scan()`); assert.equal(await js(`$('usb-select').value`), currentId);
    assert.equal(await js(`state.choices.find(c=>c.id===$('usb-select').value).hasVault`), true);
    assert.equal(await js(`new Set([...$('usb-select').options].map(o=>o.value)).size === $('usb-select').options.length`), true);
    lock(); await wait(`state.vault === null`);
    console.log('Desktop: creazione da legacy, selezione moderna, riapertura, servizi in lista/dettaglio e mascotte solo negli avvisi verificati');
    console.log('Desktop: temi di sistema/manuali e persistenza, scorciatoie, conferme e nomi archivio verificati');
    // Schermate reali: solo dati finti e nessuna rete applicativa.
    window.setContentSize(1180, 700);
    await js(`$('usb-select').selectedOptions[0].textContent='Chiavetta di esempio · archivio precedente'`);
    for (const [theme, suffix] of [['light','chiaro'], ['dark','scuro']]) {
      await js(`cosmoTheme.setPreference('${theme}')`); await snapshot(`blocco-${suffix}`);
    }
    const visual = path.join(root, 'schermate'); fs.mkdirSync(visual); const visualChoice = describe(visual);
    const demo = await js(`api.createVault({choice:${JSON.stringify(visualChoice.id)},masterPassword:'dimostrazione-finta-123',confirmation:'dimostrazione-finta-123'})`); assert.ok(demo.success, demo.error);
    await js(`enter(${JSON.stringify(demo.vault)})`);
    for (const [theme, suffix] of [['light','chiaro'], ['dark','scuro']]) { await js(`cosmoTheme.setPreference('${theme}')`); await snapshot(`vuoto-${suffix}`); }
    const demoVault = store.vault; demoVault.entries = [
      { id:'posta', name:'Posta personale', username:'anna@example.com', password:'Password-Finta!2026#', url:'https://mail.google.com', notes:'Un account di esempio, senza dati reali.', category:'web', createdAt:'2026-11-29T10:00:00.000Z', updatedAt:'2026-11-29T10:00:00.000Z' },
      { id:'banca', name:'Banca di esempio', username:'anna.rossi', password:'Altra-Password!Finta', url:'https://example.org', notes:'Dati inventati.', category:'bank', createdAt:'2026-11-29T10:00:00.000Z' },
      { id:'archivio', name:'Archivio documenti', username:'anna@example.com', password:'Documenti-Finti#123', url:'android://com.example.documents', notes:'Applicazione dimostrativa.', category:'app', createdAt:'2026-11-29T10:00:00.000Z' }
    ];
    const savedDemo = await js(`api.saveVault(${JSON.stringify(demoVault)})`); assert.ok(savedDemo.success, savedDemo.error); await js(`enter(${JSON.stringify(savedDemo.vault)})`);
    for (const [theme, suffix] of [['light','chiaro'], ['dark','scuro']]) {
      await js(`cosmoTheme.setPreference('${theme}'); resetDetail(); render()`); await snapshot(`lista-${suffix}`);
      await js(`selectEntry(state.vault.entries[0])`); await snapshot(`dettaglio-${suffix}`);
      assert.equal(await js(`document.querySelectorAll('#entries-list img[src="assets/mascotte.png"],#detail-form img[src="assets/mascotte.png"]').length`), 0);
      assert.equal(await js(`document.querySelector('#detail-avatar img').getAttribute('src')`), 'assets/services/gmail.svg');
      assert.equal(await js(`getComputedStyle($('btn-generate')).display !== 'none'`), true);
      await js(`$('btn-generate').click()`); await wait(`$('gen-output')?.textContent.length === 20`); assert.equal(await js(`$('dialog-ok').hidden`), false);
      await snapshot(`generatore-${suffix}`); await js(`$('dialog-cancel').click()`);
      window.setContentSize(800,600); await pause(150); await snapshot(`800x600-${suffix}`);
      assert.equal(await js(`document.documentElement.scrollWidth <= innerWidth`), true);
      assert.equal(await js(`['.sidebar','.list-panel','.detail-panel'].every(s=>{const r=document.querySelector(s).getBoundingClientRect();return r.width>0&&r.left>=0&&r.right<=innerWidth;})`), true);
      assert.equal(await js(`$('btn-save-entry').getBoundingClientRect().bottom <= innerHeight`), true);
      window.setContentSize(1180,700);
    }
    // Conferme native nel main: annullare non chiama download/installazione.
    const fakeUpdater = new EventEmitter(), updateCalls = { download:0, install:0 }, confirmations = [1,0,1,0], shown = [];
    fakeUpdater.checkForUpdates = async () => {};
    fakeUpdater.downloadUpdate = async () => { updateCalls.download++; fakeUpdater.emit('update-downloaded',{version:'1.2.1'}); return ['aggiornamento-finto.exe']; };
    fakeUpdater.quitAndInstall = () => { updateCalls.install++; };
    const fakeController = createUpdateController({updater:fakeUpdater,packaged:true,platform:'win32',env:{},notify:update=>window.webContents.send('update-status',update)});
    setUpdateController(fakeController);
    dialog.showMessageBox = async (_parent, options) => { shown.push(options); assert.ok(confirmations.length, 'Conferma non prevista'); return {response:confirmations.shift()}; };
    fakeUpdater.emit('update-available',{version:'1.2.1'}); await wait(`updateState.status === 'available'`);
    assert.deepEqual(updateCalls,{download:0,install:0}); assert.match(await js(`$('toast-container').textContent`), /conferma/);
    await js(`void (window.__updateRun=showUpdates())`); await wait(`$('dialog').open`); assert.equal(await js(`$('dialog-ok').textContent`), 'Scarica…'); await js(`$('dialog-ok').click()`); await js(`window.__updateRun`);
    assert.equal(updateCalls.download,0); assert.equal(fakeController.getState().status,'available');
    const acceptedDownload = await js(`api.downloadUpdate()`); assert.equal(acceptedDownload.update.status,'ready'); assert.deepEqual(updateCalls,{download:1,install:0});
    assert.equal(fakeUpdater.autoDownload,false); assert.equal(fakeUpdater.autoInstallOnAppQuit,false);
    const canceledInstall = await js(`api.installUpdate()`); assert.equal(canceledInstall.canceled,true); assert.equal(updateCalls.install,0); assert.ok(store.session);
    const acceptedInstall = await js(`api.installUpdate()`); assert.equal(acceptedInstall.update.status,'installing'); assert.deepEqual(updateCalls,{download:1,install:1}); assert.equal(store.session,null);
    assert.equal(shown.length,4); assert.equal(shown[0].defaultId,1); assert.equal(shown[0].cancelId,1); assert.match(shown[0].message,/Scaricare CosmoPass 1\.2\.1/); assert.match(shown[2].message,/Installare CosmoPass 1\.2\.1/);
    fakeController.dispose(); lock();
    console.log('Desktop: download e installazione richiedono conferme separate; annullamenti verificati senza eseguire installer reali');
    assert.deepEqual(errors, []);
    console.log('Desktop superato: scrypt, v1/v2, IPC, XSS, CSV, rollback, no overwrite, pulizia DOM/appunti, sospensione, blocco schermo e timer fissi 300/30s (callback invocate nella prova).');
  } finally { clearTimeout(timeout); dialog.showOpenDialog = oldDialog; dialog.showMessageBox = oldMessageBox; lock(); if (!window.isDestroyed()) { await js(`cosmoTheme.setPreference(${JSON.stringify(previousTheme || 'system')})`); window.destroy(); } nativeTheme.themeSource='system'; fs.rmSync(root, { recursive: true, force: true }); }
  app.quit();
};
