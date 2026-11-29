'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, session, powerMonitor, clipboard } = require('electron');
const path = require('node:path'), fs = require('node:fs'), os = require('node:os');
const { randomUUID } = require('node:crypto');
const { VaultStore, errorMessage, resolveArchive, DB, LEGACY_DB, SALT } = require('./lib/vault-store');
const { importCSV } = require('./lib/csv');
const { generate } = require('./lib/generator');
const { createUpdateController } = require('./lib/updater');
const { portableDirectory } = require('./lib/portable');
let updateController;
const store = new VaultStore(), choices = new Map();
const locations = new Map();
let selectedChoice;
let window, inactivity, clipboardTimer, copied = null, busy = false;
let clipboardWork = Promise.resolve(), quitCleaned = false, closeApproved = false;
const smoke = !app.isPackaged && process.argv.includes('--cosmopass-smoke');
if (smoke) app.disableHardwareAcceleration();
function clipboardTask(task) {
  const work = clipboardWork.then(task);
  clipboardWork = work.catch(() => {
    if (window && !window.isDestroyed()) window.webContents.send('clipboard-error');
  });
  return work;
}
function clearClipboard() {
  clearTimeout(clipboardTimer);
  return clipboardTask(async () => {
    const previous = copied; copied = null;
    if (previous !== null && await clipboard.readText() === previous) clipboard.clear();
  });
}
function lock() { clearTimeout(inactivity); store.lock(); clearClipboard(); if (window && !window.isDestroyed()) window.webContents.send('locked'); }
function activity() { clearTimeout(inactivity); if (store.session) inactivity = setTimeout(lock, 300 * 1000); }
function describe(folder, archive) {
  const filename = resolveArchive(folder, archive);
  const known = [...choices].find(([, value]) => value.folder === folder && value.filename === filename);
  const id = known?.[0] || randomUUID(); choices.set(id, { folder, filename });
  if (!locations.has(folder)) locations.set(folder, randomUUID());
  const label = path.basename(folder) || folder.slice(0, 2);
  const hasCurrent = fs.existsSync(path.join(folder, DB)), hasLegacy = fs.existsSync(path.join(folder, LEGACY_DB));
  return { id, location: locations.get(folder), archive: filename === DB ? 'current' : 'legacy', label: `${label} · ${filename}`, hasVault: fs.existsSync(path.join(folder, filename)), hasCurrent, hasLegacy, creationNeedsConfirmation: hasCurrent || hasLegacy || fs.existsSync(path.join(folder, SALT)) };
}
function describeChoices(folder) {
  const filenames = [DB, LEGACY_DB].filter(name => fs.existsSync(path.join(folder, name)));
  return (filenames.length ? filenames : [DB]).map(name => describe(folder, name));
}
async function drives() {
  const platform = process.platform;
  if (platform === 'win32') {
    // Windows: tutte le lettere di unità dalla D: alla Z:
    const drives = [];
    for (let c = 68; c <= 90; c++) {
      const drive = `${String.fromCharCode(c)}:\\`;
      if (fs.existsSync(drive)) drives.push(drive);
    }
    return drives;
  } else if (platform === 'darwin') {
    // macOS: volumi montati
    const volumes = '/Volumes';
    if (!fs.existsSync(volumes)) return [];
    return fs.readdirSync(volumes)
      .map(v => path.join(volumes, v))
      .filter(v => {
        try { fs.accessSync(v, fs.constants.W_OK); return true; } catch { return false; }
      });
  } else {
    // Linux: /media e /mnt
    const candidates = [];
    const user = os.userInfo().username;
    const mediaPaths = [`/media/${user}`, '/media', '/mnt', `/run/media/${user}`];
    for (const base of mediaPaths) {
      if (fs.existsSync(base)) {
        try {
          fs.readdirSync(base).forEach(d => candidates.push(path.join(base, d)));
        } catch {}
      }
    }
    return candidates;
  }
}


function handler(name, callback, { unlocked = false, serial = true } = {}) {
  ipcMain.handle(name, async (event, data) => {
    if (event.sender !== window?.webContents || event.senderFrame !== window.webContents.mainFrame) return { success: false, error: 'Origine non autorizzata.' };
    if (unlocked && !store.session) return { success: false, error: 'Vault bloccato.' };
    if (serial && busy) return { success: false, error: 'Operazione in corso.' };
    if (serial) busy = true;
    try { return { success: true, ...(await callback(data)) }; }
    catch (error) { return { success: false, ...errorMessage(error, store.session?.folder) }; }
    finally { if (serial) busy = false; }
  });
}
function folderFor(id) { const folder = choices.get(id); if (!folder) throw new Error('Seleziona una cartella.'); return folder; }
async function directory(title) { const result = await dialog.showOpenDialog(window, { title, properties: ['openDirectory', 'createDirectory'] }); return result.canceled ? null : result.filePaths[0]; }
handler('scan-usb', async () => { const folders = await drives(), portable = portableDirectory(); if (portable) folders.unshift(portable); if (selectedChoice) folders.unshift(selectedChoice.folder); const options = [...new Set(folders)].flatMap(describeChoices); const choice = selectedChoice ? options.find(option => option.id === describe(selectedChoice.folder, selectedChoice.filename).id) : options[0]; return { choices: options, choice: choice || null }; });
handler('select-folder', async () => { const folder = await directory('Seleziona la cartella dell’archivio'); const options = folder ? describeChoices(folder) : []; if (options[0]) selectedChoice = choices.get(options[0].id); return { choice: options[0] || null, choices: options }; });
handler('create-vault', async ({ choice, masterPassword, confirmation, overwrite }) => {
  const { folder } = folderFor(choice);
  try { const vault = await store.create(folder, masterPassword, confirmation, overwrite); selectedChoice = { folder, filename: DB }; const options = describeChoices(folder); activity(); return { vault, choices: options, choice: options.find(option => option.archive === 'current') }; }
  catch (error) { return { success: false, ...errorMessage(error, folder) }; }
});
handler('open-vault', async ({ choice, masterPassword }) => {
  const { folder, filename } = folderFor(choice);
  try { const result = await store.open(folder, masterPassword, filename); selectedChoice = { folder, filename }; activity(); return { ...result, choice: describe(folder, filename), choices: describeChoices(folder) }; }
  catch (error) { return { success: false, ...errorMessage(error, folder) }; }
});
handler('save-vault', vault => { const saved = store.save(vault); activity(); return { vault: saved }; }, { unlocked: true });
handler('import-csv', async () => {
  const active = store.session;
  const result = await dialog.showOpenDialog(window, { title: 'Importa password da Chrome', filters: [{ name: 'CSV', extensions: ['csv'] }], properties: ['openFile'] });
  if (result.canceled) return { canceled: true };
  if (store.session !== active) throw new Error('Vault bloccato.');
  const file = result.filePaths[0]; if (fs.statSync(file).size > 32 * 1024 * 1024) throw new Error('CSV troppo grande (massimo 32 MB).');
  const imported = importCSV(fs.readFileSync(file, 'utf8'), store.vault.entries);
  const vault = store.vault; vault.entries.push(...imported.entries);
  return { vault: store.save(vault), imported: imported.imported, duplicate: imported.duplicate, discarded: imported.discarded };
}, { unlocked: true });
handler('generate-password', options => ({ password: generate(options) }), { unlocked: true });
handler('copy', async ({ text }) => {
  if (typeof text !== 'string' || text.length > 1000000) throw new Error('Testo non valido.');
  const active = store.session;
  await clipboardTask(async () => {
    if (store.session !== active) throw new Error('Vault bloccato.');
    clearTimeout(clipboardTimer);
    await clipboard.writeText(text); copied = text;
    if (store.session !== active) {
      if (await clipboard.readText() === text) clipboard.clear(); copied = null;
      throw new Error('Vault bloccato.');
    }
    clipboardTimer = setTimeout(clearClipboard, 30 * 1000);
  });
  return {};
}, { unlocked: true, serial: false });
handler('open-external', async url => { const parsed = new URL(url); if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Sono ammessi solo URL http e https.'); await shell.openExternal(parsed.href); return {}; }, { serial: false });
handler('update-status', () => ({ update: updateController.getState() }), { serial: false });
handler('check-updates', async () => ({ update: await updateController.check() }), { serial: false });
async function confirmUpdate(install) {
  const before = updateController.getState(), expected = install ? 'ready' : 'available';
  if (before.status !== expected) throw new Error('Stato dell’aggiornamento non disponibile.');
  const result = await dialog.showMessageBox(window, { type: 'question', buttons: [install ? 'Installa e riavvia' : 'Scarica', 'Annulla'], defaultId: 1, cancelId: 1, noLink: true, title: 'Aggiornamento CosmoPass', message: `${install ? 'Installare' : 'Scaricare'} CosmoPass ${before.version}?`, detail: install ? 'CosmoPass verrà chiuso e riavviato. Verifica di aver salvato le modifiche.' : 'Il download partirà solo con questa conferma. Prima dell’installazione verrà chiesto un nuovo consenso.' });
  if (result.response !== 0) return { canceled: true, update: updateController.getState() };
  const after = updateController.getState();
  if (after.status !== expected || after.version !== before.version) throw new Error('L’aggiornamento è cambiato: riprova e conferma la versione corrente.');
  if (!install) return { update: await updateController.download(true) };
  lock(); await clearClipboard(); closeApproved = true;
  try { return { update: updateController.install(true) }; } catch (error) { closeApproved = false; throw error; }
}
handler('download-update', () => confirmUpdate(false));
handler('install-update', () => confirmUpdate(true));
ipcMain.on('lock', event => { if (event.sender === window?.webContents) lock(); });
ipcMain.on('activity', event => { if (event.sender === window?.webContents) activity(); });
ipcMain.on('close-window', event => { if (event.sender === window?.webContents) { closeApproved = true; app.quit(); } });
function createWindow() {
  closeApproved = false;
  window = new BrowserWindow({ width: 1240, height: 800, minWidth: 800, minHeight: 600, title: 'CosmoPass', titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default', backgroundColor: '#102b47', icon: path.join(__dirname, 'assets/icon.png'), webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }, show: false });
  window.webContents.on('will-navigate', event => event.preventDefault());
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-attach-webview', event => event.preventDefault());
  window.on('close', event => { if (store.session && !closeApproved) { event.preventDefault(); window.webContents.send('request-close'); } else lock(); }); window.once('ready-to-show', () => window.show());
  window.loadFile(path.join(__dirname, 'index.html'));
  if (smoke) window.webContents.once('did-finish-load', () => require('./tools/desktop-smoke.cjs').run({ app, window, store, choices, describe, lock, clearClipboard, timers: () => ({ inactivity, clipboardTimer }), setUpdateController: value => { updateController.dispose(); updateController = value; } }).catch(error => { console.error(error); app.exit(1); }));
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (window?.isMinimized()) window.restore(); window?.focus(); });
  app.whenReady().then(() => {
    if (process.platform === 'win32') app.setAppUserModelId('info.cosmonet.cosmopass');
    session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
    session.defaultSession.webRequest.onBeforeRequest((details, callback) => callback({ cancel: !details.url.startsWith('file://') && !details.url.startsWith('devtools://') }));
    powerMonitor.on('suspend', lock); powerMonitor.on('lock-screen', lock);
    updateController = createUpdateController({ updater: app.isPackaged && !smoke ? require('electron-updater').autoUpdater : null, packaged: app.isPackaged && !smoke, notify: update => { if (window && !window.isDestroyed()) window.webContents.send('update-status', update); } });
    createWindow(); updateController.start();
  }).catch(error => { console.error(error); app.exit(1); });
  app.on('before-quit', event => {
    if (quitCleaned) return;
    event.preventDefault();
    if (store.session && !closeApproved && window && !window.isDestroyed()) { window.webContents.send('request-close'); return; }
    lock();
    clipboardWork.then(() => { quitCleaned = true; app.quit(); });
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
}
