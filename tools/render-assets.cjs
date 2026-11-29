'use strict';
// Rasterizza il logo vettoriale approvato senza servizi di rete.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs'), path = require('node:path');
app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const window = new BrowserWindow({ width: 1024, height: 1024, useContentSize: true, show: true, transparent: true, frame: false, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } });
  const svg = fs.readFileSync(path.join(__dirname, '../assets/logo.svg'), 'utf8');
  await window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent('<html><body style="margin:0;background:transparent">' + svg + '</body></html>')}`);
  await new Promise(resolve => setTimeout(resolve, 350));
  const source = (await window.webContents.capturePage()).resize({ width: 1024, height: 1024 });
  fs.writeFileSync(path.join(__dirname, '../assets/icon.png'), source.toPNG());
  const sizes = [16, 24, 32, 48, 64, 128, 256], buffers = sizes.map(size => source.resize({ width: size, height: size, quality: 'best' }).toPNG());
  const header = Buffer.alloc(6 + sizes.length * 16); header.writeUInt16LE(1, 2); header.writeUInt16LE(sizes.length, 4); let offset = header.length;
  sizes.forEach((size, index) => { const p = 6 + index * 16; header[p] = header[p + 1] = size === 256 ? 0 : size; header.writeUInt16LE(1, p + 4); header.writeUInt16LE(32, p + 6); header.writeUInt32LE(buffers[index].length, p + 8); header.writeUInt32LE(offset, p + 12); offset += buffers[index].length; });
  fs.writeFileSync(path.join(__dirname, '../assets/icon.ico'), Buffer.concat([header, ...buffers]));
  console.log('Logo CosmoPass: PNG 1024 e ICO 16–256 generati.'); window.destroy(); app.quit();
}).catch(error => { console.error(error); app.exit(1); });
