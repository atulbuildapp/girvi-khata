const { app, BrowserWindow, protocol, net, shell, Menu, dialog } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');
const { autoUpdater } = require('electron-updater');
const { start } = require('./start.json');

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

let mainWindow;

function setupAutoUpdate() {
  autoUpdater.channel = start;
 
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('update-available', async info => {
    const answer = await dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: 'Girvi App Update',
      message: `नया अपडेट उपलब्ध है: ${info.version}`,
      detail: 'क्या आप अभी अपडेट डाउनलोड करना चाहते हैं?',
      buttons: ['अभी अपडेट करें', 'बाद में'],
      defaultId: 0,
      cancelId: 1
    });
    if (answer.response === 0) autoUpdater.downloadUpdate();
  });

  autoUpdater.on('update-downloaded', async info => {
    const answer = await dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: 'Update तैयार है',
      message: `Version ${info.version} डाउनलोड हो गया है।`,
      detail: 'अपडेट लगाने के लिए ऐप रीस्टार्ट होगा।',
      buttons: ['अभी Install करें', 'बाद में'],
      defaultId: 0,
      cancelId: 1
    });
    if (answer.response === 0) autoUpdater.quitAndInstall();
  });

  autoUpdater.on('error', error => console.error('Auto update error:', error));
  // ऐप खुलने के बाद GitHub Release में नया Windows installer जाँचें।
  setTimeout(() => autoUpdater.checkForUpdates().catch(err => console.error(err)), 5000);
}

app.whenReady().then(() => {
  const root = path.join(__dirname, 'www');
  protocol.handle('app', req => {
    const file = path.join(root, decodeURIComponent(new URL(req.url).pathname));
    if (!file.startsWith(root + path.sep)) return new Response('', { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
  Menu.setApplicationMenu(null);
  mainWindow = new BrowserWindow({ width: 1100, height: 800 });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https:')) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.loadURL(`app://local/${start}/index.html`);
  setupAutoUpdate();
});
app.on('window-all-closed', () => app.quit());
