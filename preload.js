'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('vaultAPI', {
  scanUsb: () => ipcRenderer.invoke('scan-usb'), selectFolder: () => ipcRenderer.invoke('select-folder'),
  createVault: data => ipcRenderer.invoke('create-vault', data), openVault: data => ipcRenderer.invoke('open-vault', data),
  saveVault: vault => ipcRenderer.invoke('save-vault', vault), importCsv: () => ipcRenderer.invoke('import-csv'),
  generatePassword: options => ipcRenderer.invoke('generate-password', options), copy: text => ipcRenderer.invoke('copy', { text }),
  openExternal: url => ipcRenderer.invoke('open-external', url), lock: () => ipcRenderer.send('lock'), activity: () => ipcRenderer.send('activity'),
  onLock: callback => ipcRenderer.on('locked', () => callback()),
  onClipboardError: callback => ipcRenderer.on('clipboard-error', () => callback()),
  onRequestClose: callback => ipcRenderer.on('request-close', () => callback()),
  closeWindow: () => ipcRenderer.send('close-window'),
  platform: process.platform,
  updateStatus: () => ipcRenderer.invoke('update-status'),
  checkUpdates: () => ipcRenderer.invoke('check-updates'),
  downloadUpdate: () => ipcRenderer.invoke('download-update'),
  installUpdate: () => ipcRenderer.invoke('install-update'),
  onUpdateStatus: callback => ipcRenderer.on('update-status', (_event, update) => callback(update)),
});
