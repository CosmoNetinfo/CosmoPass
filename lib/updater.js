'use strict';
// Il controllo può essere periodico; download e installazione richiedono consensi separati.
function createUpdateController({ updater, packaged, platform = process.platform, env = process.env, notify = () => {} }) {
  let state = { status: 'disabled', version: '', message: 'Gli aggiornamenti si controllano nell’app installata.' }, checking = false, interval, downloadApproved = false;
  const listeners = [], manual = platform === 'darwin';
  const enabled = packaged && !env.PORTABLE_EXECUTABLE_DIR && (platform !== 'linux' || Boolean(env.APPIMAGE));
  const pending = () => ['downloading', 'ready', 'installing'].includes(state.status);
  function set(status, message, version = '') { state = { status, message, version: typeof version === 'string' ? version.slice(0, 40) : '' }; notify({ ...state }); }
  function on(name, callback) { updater.on(name, callback); listeners.push([name, callback]); }
  if (enabled) {
    updater.autoDownload = false; updater.autoInstallOnAppQuit = false;
    updater.allowPrerelease = false; updater.allowDowngrade = false;
    on('checking-for-update', () => { if (!pending()) set('checking', 'Controllo aggiornamenti…'); });
    on('update-not-available', () => { if (!pending()) set('current', 'Hai già la versione più recente pubblicata.'); });
    on('update-available', info => {
      if (!pending()) set(manual ? 'manual' : 'available', manual ? 'È disponibile una nuova versione. Su macOS senza firma Apple va installata manualmente.' : 'Nuova versione disponibile. Il download partirà soltanto dopo la tua conferma.', info?.version);
    });
    on('update-downloaded', info => { if (downloadApproved && state.status === 'downloading') set('ready', 'Aggiornamento scaricato. L’installazione richiede una nuova conferma; chiudere l’app non lo installa.', info?.version || state.version); });
    on('error', () => set('offline', 'Aggiornamenti non disponibili. Puoi continuare a usare l’archivio offline.'));
    set('idle', manual ? 'Controllo disponibile. Su macOS non firmato l’installazione resta manuale.' : 'Controllo automatico attivo. Download e installazione richiedono ciascuno la tua conferma.');
  } else if (env.PORTABLE_EXECUTABLE_DIR) set('disabled', 'Il controllo aggiornamenti è disattivato in modalità portable.');
  else if (packaged && platform === 'linux') set('disabled', 'Gli aggiornamenti Linux richiedono l’avvio del pacchetto AppImage.');
  async function check() {
    if (!enabled || checking || pending()) return { ...state };
    checking = true;
    try { await updater.checkForUpdates(); }
    catch { set('offline', 'Aggiornamenti non disponibili. Puoi continuare a usare l’archivio offline.'); }
    finally { checking = false; }
    return { ...state };
  }
  async function download(confirmed = false) {
    if (confirmed !== true) throw new Error('Conferma il download dell’aggiornamento.');
    if (!enabled || manual || state.status !== 'available') throw new Error('Nessun aggiornamento da scaricare.');
    const version = state.version; downloadApproved = true;
    set('downloading', 'Download autorizzato in corso. L’installazione richiederà una conferma separata.', version);
    try {
      const files = await updater.downloadUpdate();
      if (state.status === 'downloading') set(files?.length ? 'ready' : 'available', files?.length ? 'Aggiornamento scaricato. Conferma separatamente l’installazione.' : 'Download non completato. Puoi riprovare.', version);
    } catch { set('offline', 'Download non completato. L’app resta utilizzabile offline.'); }
    return { ...state };
  }
  function install(confirmed = false) {
    if (confirmed !== true) throw new Error('Conferma l’installazione dell’aggiornamento.');
    if (!enabled || manual || state.status !== 'ready') throw new Error('Nessun aggiornamento pronto da installare.');
    const version = state.version; set('installing', 'Installazione autorizzata. Riavvio di CosmoPass…', version);
    try { updater.quitAndInstall(false, true); }
    catch { set('ready', 'Installazione non avviata. Puoi riprovare dopo una nuova conferma.', version); throw new Error('Impossibile avviare l’installazione.'); }
    return { ...state };
  }
  return {
    getState: () => ({ ...state }), check, download, install,
    start() { if (enabled && !interval) { void check(); interval = setInterval(() => { void check(); }, 4 * 60 * 60 * 1000); interval.unref?.(); } },
    dispose() { clearInterval(interval); for (const [name, callback] of listeners) updater.removeListener(name, callback); },
  };
}
module.exports = { createUpdateController };
