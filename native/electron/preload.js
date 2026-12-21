const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('GirviBridge', {
  savePdf: () => ipcRenderer.invoke('girvi:save-pdf')
});
