const path = require('path');
const { app, BrowserWindow, ipcMain, Notification, Tray, Menu, nativeImage } = require('electron');
const { createSettings } = require('./settings');
const { createPoller } = require('../core/poller');
const { createActivityGate } = require('../core/activity');
const { createChangeDetector } = require('../core/changes');
const { createSubagentStore } = require('../core/subagents');

const ROOT = path.join(__dirname, '..', '..');
const ICON = path.join(ROOT, 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon.png');
const APP_ID = 'com.agentpeek.app'; // must match build.appId so Windows routes notifications to the installed shortcut
const DEMO = process.argv.includes('--demo') || process.env.AGENT_PEEK_DEMO === '1';

let win = null;
let tray = null;
let placement = null; // where the last window was, so reopening puts it back
let quitting = false;
let settings = null;
let hookPort = null;

function send(channel, data) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, data);
}

const detector = createChangeDetector();
let lastResult = null;
let lastGood = null;

function handleResult(result) {
  lastResult = { ...result, demo: DEMO };
  if (result.ok) lastGood = lastResult;
  send('sessions', lastResult);
  // Failed polls carry no sessions; feeding them to the detector would look like everyone left.
  if (result.ok) detector.update(result.sessions).forEach(notify);
}

// Hold notifications until dismissed: once garbage-collected, their click handler never fires.
const liveNotifications = new Set();

// With the main window open its renderer plays the chime. Closed to the tray there is no renderer,
// so borrow an invisible one for the two seconds the sound lasts.
let chimeWin = null;

function chimeFromTray() {
  if (win || chimeWin) return;
  chimeWin = new BrowserWindow({
    show: false,
    width: 100,
    height: 100,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
  });
  chimeWin.on('closed', () => { chimeWin = null; });
  chimeWin.loadFile(path.join(ROOT, 'src', 'renderer', 'chime.html'))
    .catch((err) => console.error('agent-peek: chime failed:', err.message))
    .finally(() => setTimeout(() => { if (chimeWin) chimeWin.destroy(); }, 2500));
}

function notify(alert) {
  send('alert', alert);
  if (settings.get('muted')) return;
  chimeFromTray();
  if (!Notification.isSupported()) return;
  const n = new Notification({ title: alert.name, body: alert.message, silent: true, icon: ICON });
  const release = () => liveNotifications.delete(n);
  n.on('click', () => { release(); showWindow(); });
  n.on('close', release);
  n.on('failed', release);
  liveNotifications.add(n);
  n.show();
}

const subagents = createSubagentStore({});

function handleSubagentEvent(payload) {
  if (subagents.handleEvent(payload)) send('subagents', subagents.list());
}

async function startHookServer() {
  const { createHookServer } = require('../core/hookServer');
  const port = Number(process.env.AGENT_PEEK_PORT) || 47821;
  try {
    ({ port: hookPort } = await createHookServer({ port, onEvent: handleSubagentEvent }).start());
  } catch (err) {
    // Port taken (e.g. a second copy running): the app still works, just without subagents.
    console.error(`agent-peek: hook server not started on 127.0.0.1:${port}:`, err.message);
  }
}

// Nothing changed since the last poll: only the "updated" clock moves on.
function handleQuiet(at) {
  if (lastResult) lastResult.at = at;
  send('checked', at);
}

function startSource() {
  const source = DEMO
    ? require('../core/demo').createDemo({ onResult: handleResult, onSubagentEvent: handleSubagentEvent })
    : createPoller({ onResult: handleResult, gate: createActivityGate(), onQuiet: handleQuiet });
  source.start();
  return source;
}

function showWindow() {
  if (!win) return createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function createTray() {
  const image = nativeImage.createFromPath(path.join(ROOT, 'assets', 'tray.png'));
  tray = new Tray(image.isEmpty() ? nativeImage.createFromPath(ICON) : image);
  tray.setToolTip(DEMO ? 'agent-peek (demo)' : 'agent-peek');
  tray.on('click', showWindow);
  updateTrayMenu();
}

function updateTrayMenu() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Show agent-peek', click: showWindow },
    { label: 'Mute alerts', type: 'checkbox', checked: Boolean(settings.get('muted')), click: (item) => setMuted(item.checked) },
    { type: 'separator' },
    { label: 'Quit', click: () => { quitting = true; app.quit(); } },
  ]));
}

function setMuted(muted) {
  if (muted === Boolean(settings.get('muted'))) return muted;
  settings.set('muted', muted);
  updateTrayMenu();
  send('settings', { muted });
  return muted;
}

function registerIpc() {
  ipcMain.handle('settings:get', () => ({ muted: settings.get('muted'), demo: DEMO, hookPort }));
  ipcMain.handle('settings:setMuted', (_e, muted) => setMuted(Boolean(muted)));
}

function createWindow() {
  const asked = { width: 980, height: 680, ...(placement && placement.bounds) };
  win = new BrowserWindow({
    ...asked,
    minWidth: 560,
    minHeight: 420,
    title: 'agent-peek',
    backgroundColor: '#04121f',
    icon: ICON,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false, // no text fields
    },
  });
  if (placement && placement.maximized) win.maximize();
  win.removeMenu();
  win.loadFile(path.join(ROOT, 'src', 'renderer', 'index.html'));
  win.webContents.on('did-finish-load', () => {
    // After a failed poll, show the last known sessions first so they stay up, marked stale.
    if (lastGood && lastGood !== lastResult) send('sessions', lastGood);
    if (lastResult) send('sessions', lastResult);
    send('subagents', subagents.list());
  });
  // Closing drops the window and its renderer process, not the app: polling, notifications and the
  // tray live here in the main process, and showWindow() builds a fresh window. Quit is in the tray.
  // On scaled displays Windows reports a slightly larger size than was asked for. Remember a size
  // only if the user changed it, or the window would grow every time it is reopened.
  const opened = win.getNormalBounds();
  win.on('close', () => {
    const { x, y, width, height } = win.getNormalBounds();
    placement = {
      bounds: {
        x,
        y,
        width: width === opened.width ? asked.width : width,
        height: height === opened.height ? asked.height : height,
      },
      maximized: win.isMaximized(),
    };
  });
  win.on('closed', () => { win = null; });
  const shot = process.argv.find((a) => a.startsWith('--screenshot='));
  if (shot) scheduleScreenshot(shot.slice('--screenshot='.length));
}

// Dev aid for README images and smoke tests: --screenshot=<file.png> captures the window and quits.
function scheduleScreenshot(file) {
  setTimeout(async () => {
    const image = await win.webContents.capturePage();
    require('fs').writeFileSync(path.resolve(file), image.toPNG());
    quitting = true;
    app.quit();
  }, Number(process.env.AGENT_PEEK_SHOT_DELAY) || 8000);
}

if (process.platform === 'win32') app.setAppUserModelId(APP_ID);

// The app only loads its own files, so Chromium's separate network process is ~80 MB for nothing.
// If Chromium ever drops this feature name the switch is ignored and the process comes back.
app.commandLine.appendSwitch('enable-features', 'NetworkServiceInProcess2');

// One copy only: a second launch would fight over the hook port and double every alert.
const primary = app.requestSingleInstanceLock();
if (!primary) app.quit();
app.on('second-instance', showWindow);

app.whenReady().then(() => {
  if (!primary) return; // quit() is async; don't start a second window, tray and poller meanwhile
  settings = createSettings(app.getPath('userData'));
  registerIpc();
  createWindow();
  createTray();
  startSource();
  if (!DEMO) startHookServer();
  setInterval(() => {
    if (subagents.prune(Date.now())) send('subagents', subagents.list());
  }, 60_000).unref();
});
app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', () => { if (quitting || !tray) app.quit(); });
