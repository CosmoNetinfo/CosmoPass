'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, session, powerMonitor, clipboard } = require('electron');
const path = require('node:path'), fs = require('node:fs'), os = require('node:os');
const { randomUUID } = require('node:crypto');
const { VaultStore, errorMessage, DB } = require('./lib/vault-store');
const { importCSV } = require('./lib/csv');
const { generate } = require('./lib/generator');
const store = new VaultStore(), choices = new Map();
let window, inactivity, clipboardTimer, copied = null, busy = false;
let clipboardWork = Promise.resolve(), quitCleaned = false;
const smoke = !app.isPackaged && process.argv.includes('--vaultkey-smoke');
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
function describe(folder) {
  const id = randomUUID(); choices.set(id, folder);
  return { id, label: path.basename(folder) || folder.slice(0, 2), hasVault: fs.existsSync(path.join(folder, DB)) };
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
handler('scan-usb', async () => { choices.clear(); const folders = await drives(); return { choices: [...new Set(folders)].map(describe) }; });
handler('select-folder', async () => { const folder = await directory('Seleziona la cartella del vault'); return { choice: folder ? describe(folder) : null }; });
handler('create-vault', async ({ choice, masterPassword, confirmation, overwrite }) => {
  const folder = folderFor(choice);
  try { const vault = await store.create(folder, masterPassword, confirmation, overwrite); activity(); return { vault }; }
  catch (error) { return { success: false, ...errorMessage(error, folder) }; }
});
handler('open-vault', async ({ choice, masterPassword }) => {
  const folder = folderFor(choice);
  try { const result = await store.open(folder, masterPassword); activity(); return result; }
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
ipcMain.on('lock', event => { if (event.sender === window?.webContents) lock(); });
ipcMain.on('activity', event => { if (event.sender === window?.webContents) activity(); });
function createWindow() {
  window = new BrowserWindow({ width: 1240, height: 800, minWidth: 800, minHeight: 600, backgroundColor: '#0C0E1A', icon: path.join(__dirname, 'assets/icon.png'), webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }, show: false });
  window.webContents.on('will-navigate', event => event.preventDefault());
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-attach-webview', event => event.preventDefault());
  window.on('close', lock); window.once('ready-to-show', () => window.show());
  window.loadFile(path.join(__dirname, 'index.html'));
  if (smoke) window.webContents.once('did-finish-load', () => require('./tools/desktop-smoke.cjs').run({ app, window, store, choices, describe, lock, clearClipboard, timers: () => ({ inactivity, clipboardTimer }) }).catch(error => { console.error(error); app.exit(1); }));
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (window?.isMinimized()) window.restore(); window?.focus(); });
  app.whenReady().then(() => {
    if (process.platform === 'win32') app.setAppUserModelId('com.vaultkey.app');
    session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
    session.defaultSession.webRequest.onBeforeRequest((details, callback) => callback({ cancel: !details.url.startsWith('file://') && !details.url.startsWith('devtools://') }));
    powerMonitor.on('suspend', lock); powerMonitor.on('lock-screen', lock); createWindow();
    if (app.isPackaged && !smoke) {
      const { autoUpdater } = require('electron-updater');
      autoUpdater.on('error', () => {});
      autoUpdater.checkForUpdatesAndNotify().catch(() => {});
    }
  }).catch(error => { console.error(error); app.exit(1); });
  app.on('before-quit', event => {
    if (quitCleaned) return;
    event.preventDefault(); lock();
    clipboardWork.then(() => { quitCleaned = true; app.quit(); });
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
}
