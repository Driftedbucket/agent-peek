const path = require('path');
const { app, BrowserWindow, ipcMain } = require('electron');
const { createSettings } = require('./settings');

const ROOT = path.join(__dirname, '..', '..');
const DEMO = process.argv.includes('--demo') || process.env.AGENT_PEEK_DEMO === '1';

let win = null;
let settings = null;
let hookPort = null;

function send(channel, data) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, data);
}

function registerIpc() {
  ipcMain.handle('settings:get', () => ({ muted: settings.get('muted'), demo: DEMO, hookPort }));
  ipcMain.handle('settings:setMuted', (_e, muted) => settings.set('muted', Boolean(muted)));
}

function createWindow() {
  win = new BrowserWindow({
    width: 980,
    height: 680,
    minWidth: 560,
    minHeight: 420,
    title: 'agent-peek',
    backgroundColor: '#04121f',
    icon: path.join(ROOT, 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.removeMenu();
  win.loadFile(path.join(ROOT, 'src', 'renderer', 'index.html'));
  win.on('closed', () => { win = null; });
}

app.whenReady().then(() => {
  settings = createSettings(app.getPath('userData'));
  registerIpc();
  createWindow();
});
app.on('window-all-closed', () => app.quit());
