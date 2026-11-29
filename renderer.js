'use strict';
const $ = id => document.getElementById(id), api = window.vaultAPI;
const state = { vault: null, current: null, category: 'all', dirty: false, epoch: 0, choices: [] };
let settleDialog, activityAt = 0, working = false;
function element(tag, text, className) { const el = document.createElement(tag); if (text !== undefined) el.textContent = text; if (className) el.className = className; return el; }
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), use = document.createElementNS(svg.namespaceURI, 'use');
  svg.setAttribute('class', 'icon'); svg.setAttribute('aria-hidden', 'true'); use.setAttribute('href', `assets/icons.svg#${name}`); svg.append(use); return svg;
}
function initializeIcons(root = document) { root.querySelectorAll('[data-icon]').forEach(el => { if (!el.querySelector(':scope > .icon')) el.prepend(icon(el.dataset.icon)); }); }
function mascot(className = '') { const img = element('img', undefined, className); img.src = 'assets/mascotte.png'; img.alt = ''; img.width = 48; img.height = 60; return img; }
function avatar(entry, el = element('span')) {
  let hash = 0; for (const c of entry.name || '') hash = (hash * 31 + c.codePointAt(0)) >>> 0;
  el.className = `avatar tone-${hash % 5}`; el.replaceChildren();
  const service = window.CosmoServices.findService(entry.url);
  if (service) { const img = element('img'); img.src = service.icon; img.alt = service.name; el.classList.add('service-avatar'); el.append(img); }
  else el.textContent = Array.from(entry.name || '?')[0].toLocaleUpperCase('it');
  return el;
}
function toast(message, kind = 'success') { const warning = kind === true || kind === 'warning', error = kind === true; const el = element('div', undefined, `toast${error ? ' error' : ''}`); if (warning) el.append(mascot()); el.append(element('span', message)); $('toast-container').replaceChildren(el); setTimeout(() => el.remove(), warning ? 16000 : 9000); }
function check(result) { if (!result.success) throw new Error(result.error); return result; }
async function action(fn) { try { return await fn(); } catch (error) { toast(error.message, true); } }
function field(id, label, type = 'text', value = '') { const wrapper = element('div'), l = element('label', label), input = element('input'); l.htmlFor = id; input.id = id; input.type = type; input.value = value; input.autocomplete = 'off'; wrapper.append(l, input); return { wrapper, input }; }
function closeDialog(value = null) { if ($('dialog').open) $('dialog').close(); const resolve = settleDialog; settleDialog = null; resolve?.(value); $('dialog-body').replaceChildren(); }
function modal(title, build, submit = 'Conferma', { notice = true } = {}) {
  closeDialog(); $('dialog-title').textContent = title; $('dialog-ok').textContent = submit; $('dialog-ok').hidden = !submit;
  const body = $('dialog-body'); body.replaceChildren(); build(body); if (notice && !$('gen-output')) body.prepend(mascot('dialog-mascot')); $('dialog').showModal();
  return new Promise(resolve => { settleDialog = resolve; });
}
$('dialog-form').addEventListener('submit', e => { e.preventDefault(); if ($('gen-output')) { closeDialog($('gen-output').textContent); return; } const values = {}; $('dialog-body').querySelectorAll('input,select').forEach(input => { values[input.id] = input.type === 'checkbox' ? input.checked : input.value; }); closeDialog(values); });
$('dialog-cancel').onclick = $('dialog-close').onclick = () => closeDialog();
$('dialog').addEventListener('cancel', e => { e.preventDefault(); closeDialog(); });
async function discard() { if (!state.dirty) return true; return Boolean(await modal('Modifiche non salvate', body => body.append(element('p', 'Abbandonare le modifiche a questa voce?')), 'Abbandona')); }
function resetDetail() { state.current = null; state.dirty = false; $('detail-form').reset(); $('entry-password').type = 'password'; $('toggle-password').setAttribute('aria-label', 'Mostra password'); $('toggle-password').title = 'Mostra password'; $('detail-form').hidden = true; $('empty-detail').hidden = false; $('detail-title').textContent = 'Nuova voce'; $('detail-avatar').replaceChildren(); $('detail-avatar').className = 'avatar'; $('detail-subtitle').textContent = 'Credenziale'; $('strength-label').textContent = ''; $('strength-meter').value = 0; $('entry-dates').textContent = ''; }
function locked() {
  state.epoch++; state.vault = null; state.category = 'all'; resetDetail(); closeDialog();
  $('toast-container').replaceChildren(); $('entries-list').replaceChildren(); $('categories').replaceChildren(); $('search-box').value = ''; $('master-pwd').value = ''; $('lock-error').textContent = '';
  document.body.classList.remove('is-open'); $('workspace').hidden = true; $('screen-lock').hidden = false; $('btn-lock').hidden = true; $('status').textContent = 'Il tuo archivio, offline.';
}
api.onLock(locked); $('btn-lock').onclick = () => { api.lock(); locked(); };
api.onClipboardError(() => { const message = 'Impossibile accedere agli appunti. Verifica ed elimina manualmente eventuali password copiate.'; if (state.vault) toast(message, true); else $('lock-error').textContent = message; });
function enter(vault) { state.vault = vault; resetDetail(); document.body.classList.add('is-open'); $('screen-lock').hidden = true; $('workspace').hidden = false; $('btn-lock').hidden = false; $('status').textContent = 'Archivio aperto · locale'; render(); }
function renderChoices(selected) { $('usb-select').replaceChildren(element('option', 'Scegli una cartella con Sfoglia')); $('usb-select').firstChild.value = ''; for (const choice of state.choices) { const option = element('option', `${choice.label} · ${choice.hasVault ? 'presente' : 'non presente'}`); option.value = choice.id; $('usb-select').append(option); } $('usb-select').value = selected || ''; }
function addChoice(choice) { state.choices = state.choices.filter(x => x.id !== choice.id); state.choices.push(choice); renderChoices(choice.id); }
function updateChoices(result) { if (!result.choice) return; state.choices = state.choices.filter(choice => choice.location !== result.choice.location); state.choices.push(...(result.choices || [result.choice])); renderChoices(result.choice.id); }
async function scan() { const result = check(await api.scanUsb()); state.choices = result.choices; renderChoices(result.choice?.id || result.choices[0]?.id); }
$('btn-refresh-usb').onclick = () => action(scan);
$('btn-select-folder').onclick = () => action(async () => updateChoices(check(await api.selectFolder())));
async function unlock(create = false) {
  if (working) return;
  const choice = $('usb-select').value;
  if (!choice) { $('lock-error').textContent = 'Seleziona una cartella.'; return; }
  const epoch = state.epoch; let credentials;
  if (create) {
    const selected = state.choices.find(x => x.id === choice), existing = selected?.creationNeedsConfirmation;
    credentials = await modal('Crea un nuovo archivio', body => {
      body.append(element('p', selected?.hasCurrent ? 'cosmopass.vk è già presente. Prima di sostituirlo verrà creato un backup con data. L’eventuale vaultkey.vk resta invariato.' : selected?.hasLegacy ? 'Verrà creato cosmopass.vk accanto a vaultkey.vk. Il vecchio archivio non verrà sostituito né rinominato; prima sarà conservata una copia con data. Digita SOVRASCRIVI per confermare la creazione nella cartella già occupata.' : 'Scegli una master password di almeno 12 caratteri. Se la dimentichi non è recuperabile.'));
      for (const [id, label, type] of [['new-password', 'Nuova master password', 'password'], ['confirmation', 'Ripeti master password', 'password'], ...(existing ? [['overwrite', 'Digita SOVRASCRIVI', 'text']] : [])]) { const f = field(id, label, type); f.input.required = true; if (type === 'password') f.input.minLength = 12; body.append(f.wrapper); }
    }, 'Crea archivio');
    if (!credentials || epoch !== state.epoch) return;
  }
  working = true; $('unlock-form').setAttribute('aria-busy', 'true'); const buttons = $('screen-lock').querySelectorAll('button,input,select'); buttons.forEach(b => b.disabled = true); $('lock-error').textContent = 'Apertura in corso…';
  const payload = create ? { choice, masterPassword: credentials['new-password'], confirmation: credentials.confirmation, overwrite: credentials.overwrite } : { choice, masterPassword: $('master-pwd').value };
  $('master-pwd').value = ''; credentials = null;
  try {
    const result = check(await (create ? api.createVault(payload) : api.openVault(payload))); if (epoch !== state.epoch) return;
    updateChoices(result);
    enter(result.vault); $('lock-error').textContent = ''; if (result.warning) toast(result.warning, true); else if (result.migrated) toast('Vault migrato a v2. Le copie originali .v1.bak sono conservate.');
  } catch (error) { if (epoch === state.epoch) $('lock-error').textContent = error.message; }
  finally { payload.masterPassword = ''; payload.confirmation = ''; working = false; $('unlock-form').removeAttribute('aria-busy'); buttons.forEach(b => b.disabled = false); }
}
$('unlock-form').onsubmit = e => { e.preventDefault(); action(() => unlock()); };
$('btn-create-vault').onclick = () => action(() => unlock(true));
function strength(password) { return (password.length >= 12 ? 1 : 0) + (password.length >= 20 ? 1 : 0) + (/[a-z]/.test(password) && /[A-Z]/.test(password) ? 1 : 0) + (/\d/.test(password) && /[^a-zA-Z0-9]/.test(password) ? 1 : 0); }
function updateStrength() { const score = strength($('entry-password').value); $('strength-meter').value = score; const label = $('entry-password').value ? `Forza stimata: ${['molto debole', 'debole', 'media', 'buona', 'forte'][score]}` : 'Nessuna password inserita'; $('strength-label').textContent = label; $('strength-meter').setAttribute('aria-valuetext', label); }
function render() {
  if (!state.vault) return;
  const all = state.vault.entries, categories = [['all', 'Tutte'], ['web', 'Web'], ['app', 'App'], ['bank', 'Banca'], ['other', 'Altro']];
  $('empty-title').textContent = all.length ? 'I tuoi accessi, in ordine' : 'Il tuo archivio è pronto';
  $('empty-message').textContent = all.length ? 'Seleziona una voce per vedere i dettagli, oppure aggiungine una nuova.' : 'Aggiungi la prima password. La ritroverai qui quando ti serve.';
  $('categories').replaceChildren();
  for (const [id, label] of categories) {
    const count = all.filter(e => id === 'all' || e.category === id).length;
    const button = element('button', undefined, `category${state.category === id ? ' active' : ''}`); button.setAttribute('aria-pressed', String(state.category === id)); button.append(icon(id), element('span', label), element('small', String(count))); button.onclick = () => { state.category = id; render(); }; $('categories').append(button);
  }
  const query = $('search-box').value.toLowerCase();
  const entries = all.filter(e => (state.category === 'all' || e.category === state.category) && [e.name, e.username, e.url].some(x => (x || '').toLowerCase().includes(query)));
  $('entry-count').textContent = all.length; $('entries-list').replaceChildren();
  if (!entries.length) $('entries-list').append(element('p', query ? 'Nessun risultato. Prova un altro nome.' : 'Ancora nessuna voce. Premi Nuova per iniziare.', 'list-empty'));
  for (const entry of entries) {
    const button = element('button', undefined, `entry-item${state.current?.id === entry.id ? ' active' : ''}`); button.dataset.entryId = entry.id;
    const info = element('span', undefined, 'entry-text'); info.append(element('strong', entry.name || 'Senza nome'), element('small', entry.username || 'Nessun username'));
    button.append(avatar(entry), info); button.setAttribute('aria-pressed', String(state.current?.id === entry.id));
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
  avatar(entry || { name: '+' }, $('detail-avatar')); $('detail-subtitle').textContent = entry ? 'Credenziale salvata' : 'Nuova credenziale';
  $('entry-dates').textContent = entry?.createdAt ? `Creata il ${new Date(entry.createdAt).toLocaleDateString('it-IT')} · Modificata il ${new Date(entry.updatedAt || entry.createdAt).toLocaleDateString('it-IT')}` : '';
  state.dirty = !entry; updateStrength(); render();
  if (!entry) $('entry-name').focus();
}
$('btn-new-entry').onclick = () => action(() => selectEntry());
$('btn-empty-new').onclick = () => action(() => selectEntry());
$('detail-form').oninput = () => { state.dirty = true; $('detail-subtitle').textContent = 'Modifiche da salvare'; updateStrength(); };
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
$('toggle-password').onclick = () => { $('entry-password').type = $('entry-password').type === 'password' ? 'text' : 'password'; const label = $('entry-password').type === 'password' ? 'Mostra password' : 'Nascondi password'; $('toggle-password').setAttribute('aria-label', label); $('toggle-password').title = label; };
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
$('btn-import').onclick = () => action(async () => { if (!await discard()) return; const epoch = state.epoch, r = check(await api.importCsv()); if (r.canceled || epoch !== state.epoch) return; state.vault = r.vault; resetDetail(); render(); toast(`Importate: ${r.imported} · duplicate: ${r.duplicate} · scartate: ${r.discarded}.\nCancella il CSV in chiaro dopo l'importazione.`, 'warning'); });
document.addEventListener('keydown', e => {
  if (!state.vault || $('dialog').open) return;
  if (e.key === 'Escape') { e.preventDefault(); action(async () => { if (await discard()) { resetDetail(); render(); } }); return; }
  if (!(e.ctrlKey || e.metaKey)) return;
  const key = e.key.toLowerCase(); if (!['n', 'f', 's', 'l'].includes(key)) return; e.preventDefault();
  if (key === 'n') action(() => selectEntry()); if (key === 'f') $('search-box').focus(); if (key === 's') $('detail-form').requestSubmit(); if (key === 'l') { api.lock(); locked(); }
});
for (const event of ['pointerdown', 'keydown', 'pointermove', 'wheel']) document.addEventListener(event, () => { if (state.vault && Date.now() - activityAt > 1000) { activityAt = Date.now(); api.activity(); } }, { passive: true });
window.addEventListener('beforeunload', () => api.lock());
initializeIcons();
let updateState = { status: 'disabled', message: 'Controllo non disponibile.' };
let announcedUpdate = '';
api.onUpdateStatus(update => {
  updateState = update; const actionable = ['available', 'ready', 'manual'].includes(update.status);
  $('btn-updates').title = actionable ? 'Aggiornamento disponibile: apri per scegliere' : 'Aggiornamenti'; $('btn-updates').classList.toggle('update-ready', actionable);
  const announcement = `${update.status}:${update.version}`;
  if (actionable && announcement !== announcedUpdate) { announcedUpdate = announcement; toast(`${update.message}\nApri Aggiornamenti per scegliere come procedere.`, 'warning'); }
});
async function showUpdates() {
  const initial = check(await api.updateStatus()); updateState = initial.update;
  const status = updateState.status, version = updateState.version;
  const label = status === 'available' ? 'Scarica…' : status === 'ready' ? 'Installa e riavvia…' : ['disabled', 'downloading', 'installing', 'manual'].includes(status) ? 'Chiudi' : 'Controlla ora';
  const result = await modal('Aggiornamenti CosmoPass', body => { body.append(element('p', `${version ? `Versione ${version}\n` : ''}${updateState.message}`)); const link = element('button', 'Apri le versioni pubblicate'); link.type = 'button'; link.onclick = () => action(async () => check(await api.openExternal('https://github.com/CosmoNetinfo/CosmoPass/releases'))); body.append(link); }, label, { notice: ['available', 'ready', 'offline', 'manual'].includes(status) });
  if (!result) return;
  if (status === 'available') { const result = check(await api.downloadUpdate()); updateState = result.update; if (!result.canceled && updateState.status === 'offline') toast(updateState.message, true); }
  else if (status === 'ready') { if (await discard()) check(await api.installUpdate()); }
  else if (!['disabled', 'downloading', 'installing', 'manual'].includes(status)) { const checked = check(await api.checkUpdates()); updateState = checked.update; if (['available','ready','manual'].includes(updateState.status)) await showUpdates(); else toast(updateState.message, updateState.status === 'offline'); }
}
$('btn-updates').onclick = () => action(showUpdates);
if (api.platform === 'darwin') document.body.classList.add('platform-darwin');
api.onRequestClose(() => action(async () => { if (await discard()) api.closeWindow(); }));
action(scan);
