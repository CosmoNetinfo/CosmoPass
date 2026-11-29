'use strict';
const $ = id => document.getElementById(id), api = window.vaultAPI;
const state = { vault: null, current: null, category: 'all', dirty: false, epoch: 0, choices: [] };
let settleDialog, activityAt = 0, working = false;
function element(tag, text, className) { const el = document.createElement(tag); if (text !== undefined) el.textContent = text; if (className) el.className = className; return el; }
function icon() { return element('span'); }
function toast(message, error = false) { const el = element('div', message, `toast${error ? ' error' : ''}`); $('toast-container').replaceChildren(el); setTimeout(() => el.remove(), error ? 16000 : 9000); }
function check(result) { if (!result.success) throw new Error(result.error); return result; }
async function action(fn) { try { return await fn(); } catch (error) { toast(error.message, true); } }
function field(id, label, type = 'text', value = '') { const wrapper = element('div'), l = element('label', label), input = element('input'); l.htmlFor = id; input.id = id; input.type = type; input.value = value; input.autocomplete = 'off'; wrapper.append(l, input); return { wrapper, input }; }
function closeDialog(value = null) { if ($('dialog').open) $('dialog').close(); const resolve = settleDialog; settleDialog = null; resolve?.(value); $('dialog-body').replaceChildren(); }
function modal(title, build, submit = 'Conferma') {
  closeDialog(); $('dialog-title').textContent = title; $('dialog-ok').textContent = submit; $('dialog-ok').hidden = !submit;
  const body = $('dialog-body'); body.replaceChildren(); build(body); $('dialog').showModal();
  return new Promise(resolve => { settleDialog = resolve; });
}
$('dialog-form').addEventListener('submit', e => { e.preventDefault(); if ($('gen-output')) { closeDialog($('gen-output').textContent); return; } const values = {}; $('dialog-body').querySelectorAll('input,select').forEach(input => { values[input.id] = input.type === 'checkbox' ? input.checked : input.value; }); closeDialog(values); });
$('dialog-cancel').onclick = $('dialog-close').onclick = () => closeDialog();
$('dialog').addEventListener('cancel', e => { e.preventDefault(); closeDialog(); });
async function discard() { if (!state.dirty) return true; return Boolean(await modal('Modifiche non salvate', body => body.append(element('p', 'Abbandonare le modifiche a questa voce?')), 'Abbandona')); }
function resetDetail() { state.current = null; state.dirty = false; $('detail-form').reset(); $('entry-password').type = 'password'; $('detail-form').hidden = true; $('empty-detail').hidden = false; $('detail-title').textContent = 'Nuova voce'; $('strength-label').textContent = ''; $('strength-meter').value = 0; $('entry-dates').textContent = ''; }
function locked() {
  state.epoch++; state.vault = null; state.category = 'all'; resetDetail(); closeDialog();
  $('toast-container').replaceChildren(); $('entries-list').replaceChildren(); $('categories').replaceChildren(); $('search-box').value = ''; $('master-pwd').value = ''; $('lock-error').textContent = '';
  $('workspace').hidden = true; $('screen-lock').hidden = false; $('btn-lock').hidden = true; $('status').textContent = 'Il tuo vault, offline.';
}
api.onLock(locked); $('btn-lock').onclick = () => { api.lock(); locked(); };
api.onClipboardError(() => { const message = 'Impossibile accedere agli appunti. Verifica ed elimina manualmente eventuali password copiate.'; if (state.vault) toast(message, true); else $('lock-error').textContent = message; });
function enter(vault) { state.vault = vault; resetDetail(); $('screen-lock').hidden = true; $('workspace').hidden = false; $('btn-lock').hidden = false; $('status').textContent = 'Vault aperto · salvataggio locale'; render(); }
function addChoice(choice) { state.choices = state.choices.filter(x => x.id !== choice.id); state.choices.push(choice); const option = element('option', `${choice.label} · ${choice.hasVault ? 'vault presente' : 'nessun vault'}`); option.value = choice.id; $('usb-select').append(option); $('usb-select').value = choice.id; }
async function scan() { const result = check(await api.scanUsb()); state.choices = []; $('usb-select').replaceChildren(element('option', 'Scegli una cartella con Sfoglia')); $('usb-select').firstChild.value = ''; result.choices.forEach(addChoice); if (result.choices.length) $('usb-select').value = result.choices[0].id; }
$('btn-refresh-usb').onclick = () => action(scan);
$('btn-select-folder').onclick = () => action(async () => { const result = check(await api.selectFolder()); if (result.choice) addChoice(result.choice); });
async function unlock(create = false) {
  if (working) return;
  const choice = $('usb-select').value;
  if (!choice) { $('lock-error').textContent = 'Seleziona una cartella.'; return; }
  const epoch = state.epoch; let credentials;
  if (create) {
    const existing = state.choices.find(x => x.id === choice)?.hasVault;
    credentials = await modal('Crea un nuovo vault', body => {
      body.append(element('p', existing ? 'La cartella contiene un vault. Prima della sostituzione verrà creato un backup con data.' : 'Scegli una master password di almeno 12 caratteri. Se la dimentichi non è recuperabile.'));
      for (const [id, label, type] of [['new-password', 'Nuova master password', 'password'], ['confirmation', 'Ripeti master password', 'password'], ...(existing ? [['overwrite', 'Digita SOVRASCRIVI', 'text']] : [])]) { const f = field(id, label, type); f.input.required = true; if (type === 'password') f.input.minLength = 12; body.append(f.wrapper); }
    }, 'Crea vault');
    if (!credentials || epoch !== state.epoch) return;
  }
  working = true; const buttons = $('screen-lock').querySelectorAll('button,input,select'); buttons.forEach(b => b.disabled = true); $('lock-error').textContent = 'Sblocco in corso…';
  const payload = create ? { choice, masterPassword: credentials['new-password'], confirmation: credentials.confirmation, overwrite: credentials.overwrite } : { choice, masterPassword: $('master-pwd').value };
  $('master-pwd').value = ''; credentials = null;
  try {
    const result = check(await (create ? api.createVault(payload) : api.openVault(payload))); if (epoch !== state.epoch) return;
    enter(result.vault); $('lock-error').textContent = ''; if (result.warning) toast(result.warning, true); else if (result.migrated) toast('Vault migrato a v2. Le copie originali .v1.bak sono conservate.');
  } catch (error) { if (epoch === state.epoch) $('lock-error').textContent = error.message; }
  finally { payload.masterPassword = ''; payload.confirmation = ''; working = false; buttons.forEach(b => b.disabled = false); }
}
$('unlock-form').onsubmit = e => { e.preventDefault(); action(() => unlock()); };
$('btn-create-vault').onclick = () => action(() => unlock(true));
function strength(password) { return (password.length >= 12 ? 1 : 0) + (password.length >= 20 ? 1 : 0) + (/[a-z]/.test(password) && /[A-Z]/.test(password) ? 1 : 0) + (/\d/.test(password) && /[^a-zA-Z0-9]/.test(password) ? 1 : 0); }
function updateStrength() { const score = strength($('entry-password').value); $('strength-meter').value = score; $('strength-label').textContent = `Forza stimata: ${['molto debole', 'debole', 'media', 'buona', 'forte'][score]}`; }
function render() {
  if (!state.vault) return;
  const all = state.vault.entries, categories = [['all', 'Tutte'], ['web', 'Web'], ['app', 'App'], ['bank', 'Banca'], ['other', 'Altro']];
  $('categories').replaceChildren();
  for (const [id, label] of categories) {
    const count = all.filter(e => id === 'all' || e.category === id).length;
    const button = element('button', undefined, `category${state.category === id ? ' active' : ''}`); button.append(icon(id), element('span', label), element('small', String(count))); button.onclick = () => { state.category = id; render(); }; $('categories').append(button);
  }
  const query = $('search-box').value.toLowerCase();
  const entries = all.filter(e => (state.category === 'all' || e.category === state.category) && [e.name, e.username, e.url].some(x => (x || '').toLowerCase().includes(query)));
  $('entry-count').textContent = all.length; $('entries-list').replaceChildren();
  if (!entries.length) $('entries-list').append(element('p', query ? 'Nessun risultato.' : 'Nessuna voce. Premi Nuova per iniziare.', 'empty'));
  for (const entry of entries) {
    const button = element('button', undefined, `entry-item${state.current?.id === entry.id ? ' active' : ''}`); button.dataset.entryId = entry.id;
    const info = element('span', undefined, 'entry-text'); info.append(element('strong', entry.name || 'Senza nome'), element('small', entry.username || 'Nessun username'));
    const avatar = element('img'); avatar.src = 'assets/icon.png'; avatar.alt = ''; avatar.className = 'avatar'; button.append(avatar, info);
    button.onclick = () => action(() => selectEntry(entry)); $('entries-list').append(button);
  }
}
$('search-box').oninput = render;
async function selectEntry(entry = null) {
  if (!await discard() || !state.vault) return;
  resetDetail(); state.current = entry; $('empty-detail').hidden = true; $('detail-form').hidden = false;
  const source = entry || { category: 'web' };
  for (const key of ['name', 'username', 'password', 'url', 'notes']) $(`entry-${key}`).value = source[key] || '';
  $('entry-cat').value = source.category || 'other';
  $('detail-title').textContent = entry?.name || 'Nuova voce'; $('btn-delete-entry').hidden = !entry;
  $('entry-dates').textContent = entry?.createdAt ? `Creata il ${new Date(entry.createdAt).toLocaleDateString('it-IT')} · Modificata il ${new Date(entry.updatedAt || entry.createdAt).toLocaleDateString('it-IT')}` : '';
  state.dirty = !entry; updateStrength(); render();
  if (!entry) $('entry-name').focus();
}
$('btn-new-entry').onclick = () => action(() => selectEntry());
$('detail-form').oninput = () => { state.dirty = true; updateStrength(); };
$('btn-discard').onclick = () => action(async () => { if (await discard()) { resetDetail(); render(); } });
async function persist(vault) { const epoch = state.epoch; const result = check(await api.saveVault(vault)); if (epoch !== state.epoch || !state.vault) return false; state.vault = result.vault; render(); return true; }
async function saveEntry() {
  if (!state.vault || $('detail-form').hidden || !$('detail-form').reportValidity()) return;
  const timestamp = new Date().toISOString(), entry = { ...(state.current || {}), id: state.current?.id || crypto.randomUUID(), createdAt: state.current?.createdAt || timestamp, updatedAt: timestamp };
  for (const key of ['name', 'username', 'password', 'url', 'notes']) entry[key] = $(`entry-${key}`).value;
  entry.category = $('entry-cat').value;
  if (!entry.name.trim()) throw new Error('Inserisci un nome.');
  const next = structuredClone(state.vault), i = next.entries.findIndex(e => e.id === entry.id);
  if (i < 0) next.entries.unshift(entry); else next.entries[i] = entry;
  if (await persist(next)) { state.dirty = false; await selectEntry(state.vault.entries.find(e => e.id === entry.id)); toast('Voce salvata.'); }
}
$('detail-form').onsubmit = e => { e.preventDefault(); if (working) return; working = true; $('btn-save-entry').disabled = true; action(saveEntry).finally(() => { working = false; $('btn-save-entry').disabled = false; }); };
$('btn-delete-entry').onclick = () => action(async () => { const id = state.current?.id; if (!id || !await modal('Elimina voce', body => body.append(element('p', 'Eliminare questa voce dal vault? La versione precedente resta nel backup automatico.')), 'Elimina')) return; const next = structuredClone(state.vault); next.entries = next.entries.filter(e => e.id !== id); if (await persist(next)) { resetDetail(); render(); toast('Voce eliminata.'); } });
const copy = async text => { check(await api.copy(text)); toast('Copiato. Gli appunti verranno puliti automaticamente.'); };
$('copy-user').onclick = () => action(() => copy($('entry-username').value)); $('copy-password').onclick = () => action(() => copy($('entry-password').value));
$('toggle-password').onclick = () => { $('entry-password').type = $('entry-password').type === 'password' ? 'text' : 'password'; };
$('open-url').onclick = () => action(async () => check(await api.openExternal($('entry-url').value)));
$('branding').onclick = e => { e.preventDefault(); action(async () => check(await api.openExternal(e.currentTarget.href))); };
async function generator() {
  if (!state.vault) return;
  const epoch = state.epoch;
  const promise = modal('Genera una password', body => {
    const output = element('output'); output.id = 'gen-output'; body.append(output);
    const length = field('gen-length', 'Lunghezza', 'number', '20'); length.input.min = 8; length.input.max = 128; body.append(length.wrapper);
    const checks = element('div', undefined, 'gen-checks');
    for (const [id, label] of [['upper', 'A–Z'], ['lower', 'a–z'], ['digits', '0–9'], ['symbols', '!@#$']]) { const l = element('label'), input = element('input'); input.type = 'checkbox'; input.id = `gen-${id}`; input.checked = true; l.append(input, document.createTextNode(label)); checks.append(l); } body.append(checks);
    const buttons = element('div', undefined, 'row'), refresh = element('button', 'Rigenera'), copyButton = element('button', 'Copia'); refresh.id = 'gen-refresh'; refresh.type = copyButton.type = 'button'; buttons.append(refresh, copyButton); body.append(buttons);
    const regenerate = async () => { const options = { length: Number(length.input.value) }; for (const k of ['upper', 'lower', 'digits', 'symbols']) options[k] = $(`gen-${k}`).checked; const r = check(await api.generatePassword(options)); if (epoch === state.epoch && output.isConnected) output.textContent = r.password; };
    refresh.onclick = () => action(regenerate); copyButton.onclick = () => action(() => copy(output.textContent));
    // Conserva il risultato solo nel dialogo; viene cancellato alla chiusura/blocco.
    action(regenerate);
  }, $('detail-form').hidden ? '' : 'Usa questa');
  const password = await promise;
  if (typeof password === 'string' && epoch === state.epoch && state.vault && !$('detail-form').hidden) { $('entry-password').value = password; state.dirty = true; updateStrength(); }
}
$('btn-generate').onclick = () => action(generator);
$('btn-import').onclick = () => action(async () => { if (!await discard()) return; const epoch = state.epoch, r = check(await api.importCsv()); if (r.canceled || epoch !== state.epoch) return; state.vault = r.vault; resetDetail(); render(); toast(`Importate: ${r.imported} · duplicate: ${r.duplicate} · scartate: ${r.discarded}.\nCancella il CSV in chiaro dopo l'importazione.`); });
document.addEventListener('keydown', e => {
  if (!state.vault || $('dialog').open) return;
  if (e.key === 'Escape') { action(async () => { if (await discard()) { resetDetail(); render(); } }); return; }
  if (!(e.ctrlKey || e.metaKey)) return;
  const key = e.key.toLowerCase(); if (!['n', 'f', 's', 'l'].includes(key)) return; e.preventDefault();
  if (key === 'n') action(() => selectEntry()); if (key === 'f') $('search-box').focus(); if (key === 's') $('detail-form').requestSubmit(); if (key === 'l') { api.lock(); locked(); }
});
for (const event of ['pointerdown', 'keydown', 'pointermove', 'wheel']) document.addEventListener(event, () => { if (state.vault && Date.now() - activityAt > 1000) { activityAt = Date.now(); api.activity(); } }, { passive: true });
window.addEventListener('beforeunload', () => api.lock());
action(scan);
