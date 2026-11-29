'use strict';
const { randomUUID } = require('node:crypto');
function parseCSV(text) {
  text = text.replace(/^\uFEFF/, '');
  const rows = []; let row = [], field = '', quoted = false, closed = false, invalid = false, rowStart = 0;
  const cell = () => { row.push(field); field = ''; closed = false; };
  const line = () => { cell(); if (row.some(x => x !== '') || invalid) rows.push({ values: row, invalid }); row = []; invalid = false; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') { quoted = false; closed = true; }
      else field += c;
    } else if (c === ',') cell();
    else if (c === '\r' || c === '\n') { if (c === '\r' && text[i + 1] === '\n') i++; line(); rowStart = i + 1; }
    else if (c === '"' && field === '' && !closed) quoted = true;
    else { if (closed || c === '"') invalid = true; field += c; }
  }
  if (quoted) {
    // Una virgoletta mai chiusa non deve inghiottire tutte le righe successive.
    // Solo dopo aver escluso un campo multilinea valido, riparti dalla riga fisica seguente.
    rows.push({ values: [], invalid: true });
    const tail = text.slice(rowStart), newline = /\r\n|\r|\n/.exec(tail);
    if (newline) rows.push(...parseCSV(tail.slice(newline.index + newline[0].length)));
    return rows;
  }
  if (field || row.length || invalid) line();
  return rows;
}
function importCSV(text, existing = []) {
  const rows = parseCSV(text); const heads = rows.shift()?.values.map(x => x.toLowerCase().trim()) || [];
  const index = (...names) => heads.findIndex(x => names.includes(x));
  const columns = { name: index('name', 'nome'), url: index('url'), username: index('username', 'nome utente'), password: index('password'), notes: index('note', 'notes', 'nota') };
  if (columns.url < 0 || columns.password < 0 || columns.username < 0) throw new Error('Intestazione CSV non riconosciuta (Chrome).');
  const entries = [], seen = new Set(existing.map(e => JSON.stringify([e.url, e.username, e.password])));
  let duplicate = 0, discarded = 0;
  for (const { values, invalid } of rows) {
    try {
      if (invalid || values.length !== heads.length) throw new Error();
      const value = key => columns[key] < 0 ? '' : values[columns[key]];
      const url = value('url');
      if (!value('password')) throw new Error();
      let hostname = '';
      try { hostname = new URL(url).hostname; } catch { /* Conserva anche URL vuoti o non standard. */ }
      const entry = { id: randomUUID(), name: value('name') || hostname || 'Senza nome', url, username: value('username'), password: value('password'), notes: value('notes'), category: 'web', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
      const signature = JSON.stringify([entry.url, entry.username, entry.password]);
      if (seen.has(signature)) duplicate++;
      else { seen.add(signature); entries.push(entry); }
    } catch { discarded++; }
  }
  return { entries, imported: entries.length, duplicate, discarded };
}
module.exports = { parseCSV, importCSV };
