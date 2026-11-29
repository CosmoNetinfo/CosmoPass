'use strict';
// La rete resta confinata a electron-updater; nessun dato dell'archivio è coinvolto.
function createUpdateController({ updater, packaged, platform = process.platform, env = process.env, notify = () => {} }) {
  let state = { status: 'disabled', version: '', message: 'Gli aggiornamenti si controllano nell’app installata.' }, checking = false, interval;
  const listeners = [];
  const manual = platform === 'darwin';
  const enabled = packaged && !env.PORTABLE_EXECUTABLE_DIR && (platform !== 'linux' || Boolean(env.APPIMAGE));
  function set(status, message, version = '') { state = { status, message, version: typeof version === 'string' ? version.slice(0, 40) : '' }; notify({ ...state }); }
  function on(name, callback) { updater.on(name, callback); listeners.push([name, callback]); }
  if (enabled) {
    updater.autoDownload = !manual; updater.autoInstallOnAppQuit = !manual;
    updater.allowPrerelease = false; updater.allowDowngrade = false;
    on('checking-for-update', () => set('checking', 'Controllo aggiornamenti…'));
    on('update-not-available', () => set('current', 'Hai già la versione più recente pubblicata.'));
    on('update-available', info => set(manual ? 'manual' : 'downloading', manual ? 'È disponibile una nuova versione. Su macOS senza firma Apple va installata manualmente.' : 'Nuova versione disponibile. Download automatico in corso.', info?.version));
    on('update-downloaded', info => set('ready', 'Aggiornamento pronto: verrà installato alla prossima chiusura dell’app. Salva prima le modifiche.', info?.version));
    on('error', () => set('offline', 'Aggiornamenti non disponibili. Puoi continuare a usare l’archivio offline.'));
    set('idle', manual ? 'Controllo disponibile. Su macOS non firmato l’installazione resta manuale.' : 'Controllo automatico attivo; gli aggiornamenti pronti si installano alla chiusura.');
  } else if (env.PORTABLE_EXECUTABLE_DIR) set('disabled', 'Il controllo aggiornamenti è disattivato in modalità portable.');
  else if (packaged && platform === 'linux') set('disabled', 'Gli aggiornamenti automatici Linux richiedono l’avvio del pacchetto AppImage.');
  async function check() {
    if (!enabled || checking) return { ...state };
    checking = true;
    try { await updater.checkForUpdates(); }
    catch { set('offline', 'Aggiornamenti non disponibili. Puoi continuare a usare l’archivio offline.'); }
    finally { checking = false; }
    return { ...state };
  }
  return {
    getState: () => ({ ...state }), check,
    start() { if (enabled && !interval) { void check(); interval = setInterval(() => { void check(); }, 4 * 60 * 60 * 1000); interval.unref?.(); } },
    dispose() { clearInterval(interval); for (const [name, callback] of listeners) updater.removeListener(name, callback); },
  };
}
module.exports = { createUpdateController };
