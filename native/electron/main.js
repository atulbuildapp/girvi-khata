const { app, BrowserWindow, protocol, net, shell, Menu } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');
const { start } = require('./start.json'); // girvi या developer

// ES modules file:// से नहीं चलते, इसलिए app:// protocol
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

app.whenReady().then(() => {
  const root = path.join(__dirname, 'www');
  protocol.handle('app', req => {
    const file = path.join(root, decodeURIComponent(new URL(req.url).pathname));
    if (!file.startsWith(root + path.sep)) return new Response('', { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
  Menu.setApplicationMenu(null);
  const win = new BrowserWindow({ width: 1100, height: 800 });
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https:')) shell.openExternal(url); return { action: 'deny' }; });
  win.loadURL(`app://local/${start}/index.html`);
});
app.on('window-all-closed', () => app.quit());
