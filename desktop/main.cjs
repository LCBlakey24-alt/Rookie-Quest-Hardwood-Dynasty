'use strict';
// Hardwood Champions desktop shell (Windows first, Linux/Steam Deck second).
// Serves the built web game from app://hardwood/, keeps saves as files in the
// app data folder and owns display mode. Game rules stay in the web build.

const { app, BrowserWindow, Menu, dialog, ipcMain, net, protocol, screen, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { adoptEarlierFolder } = require('./earlierFolder.cjs');
const { createFileStore } = require('./fileStore.cjs');
const { createProblemLog } = require('./problemLog.cjs');
const { connectSteam, steamApp } = require('./steam.cjs');
const { normalise, scaleState } = require('./uiScale.cjs');

const ORIGIN = 'app://hardwood';
protocol.registerSchemesAsPrivileged([{
  scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
}]);

// Tests and support builds can point the game at a disposable data folder.
if (process.env.HARDWOOD_DATA_DIR) app.setPath('userData', path.resolve(process.env.HARDWOOD_DATA_DIR));

const webRoot = path.resolve(process.env.HARDWOOD_WEB_ROOT
  ?? (app.isPackaged ? path.join(process.resourcesPath, 'web') : path.join(__dirname, '..', 'dist')));

// Where careers and settings are kept. Set at start-up, before anything reads or writes them.
let dataFolder = app.getPath('userData');
let store;
let problems;
let steam;
let mainWindow = null;
let lastWindowFailure = 0;

if (!app.requestSingleInstanceLock()) {
  // Two copies writing the same save folder could interleave checkpoints.
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });
  // Before the window exists, because the Steam overlay changes how Windows draws it.
  steam = connectSteam(steamOptions());
  app.whenReady().then(start);
}

app.on('window-all-closed', () => app.quit());


// Steam sets SteamDeck=1 on a Steam Deck and SteamTenfoot=1 in Big Picture
// mode. The game then starts in its TV layout until the player picks another.
function bigScreen() {
  return ['SteamDeck', 'SteamTenfoot', 'HARDWOOD_BIG_SCREEN'].some(name => process.env[name] === '1');
}

function steamOptions() {
  // Tests stand in for Steam. A packaged game only ever uses its own App ID and library.
  const stand = !app.isPackaged && process.env.HARDWOOD_STEAM_LIBRARY;
  return stand ? { appId: 1, load: () => require(path.resolve(stand)) } : { appId: steamApp(require('./steam.json'), edition()) };
}

// The web build says which edition it is. A build from before editions existed is the full game.
function edition() {
  try { return JSON.parse(fs.readFileSync(path.join(webRoot, 'edition.json'), 'utf8')).edition === 'demo' ? 'demo' : 'full'; } catch { return 'full'; }
}

function windowStateFile() {
  return path.join(dataFolder, 'window.json');
}

function readWindowState() {
  try {
    const state = JSON.parse(fs.readFileSync(windowStateFile(), 'utf8'));
    return state && typeof state === 'object' ? state : {};
  } catch {
    return {};
  }
}

function writeWindowState(win) {
  if (process.env.HARDWOOD_WINDOWED === '1') return;
  const fullscreen = win.isFullScreen();
  const state = { ...readWindowState(), fullscreen };
  if (!fullscreen && !win.isMaximized() && !win.isMinimized()) state.bounds = win.getBounds();
  state.maximized = win.isMaximized();
  try { fs.writeFileSync(windowStateFile(), JSON.stringify(state, null, 2)); } catch { /* Next launch uses defaults. */ }
}

// Interface scale: 'auto' or a fixed choice, kept with the window settings.
function scaleFor(win, setting = readWindowState().uiScale) {
  const [width, height] = win.getContentSize();
  return scaleState(setting, { width, height });
}

function applyScale(win) {
  if (win.isDestroyed()) return null;
  const state = scaleFor(win);
  if (Math.abs(win.webContents.getZoomFactor() - state.applied) > 0.004) win.webContents.setZoomFactor(state.applied);
  win.webContents.send('hd:display:scale', state);
  return state;
}

function initialBounds(saved) {
  const area = screen.getPrimaryDisplay().workAreaSize;
  const width = Math.min(1600, area.width);
  const height = Math.min(900, area.height);
  const bounds = saved && Number.isFinite(saved.width) && Number.isFinite(saved.height) ? saved : { width, height };
  const visible = screen.getAllDisplays().some(({ workArea: w }) => Number.isFinite(bounds.x)
    && bounds.x < w.x + w.width && bounds.x + bounds.width > w.x && bounds.y < w.y + w.height && bounds.y + bounds.height > w.y);
  return visible ? bounds : { width: Math.min(bounds.width, area.width), height: Math.min(bounds.height, area.height) };
}

function fromGame(event) {
  return typeof event.senderFrame?.url === 'string' && event.senderFrame.url.startsWith(ORIGIN + '/');
}

function serveGame() {
  protocol.handle('app', request => {
    const url = new URL(request.url);
    if (url.host !== 'hardwood') return new Response('Not found', { status: 404 });
    let relative;
    try { relative = decodeURIComponent(url.pathname); } catch { return new Response('Bad request', { status: 400 }); }
    if (relative === '/' || relative === '') relative = '/index.html';
    const file = path.resolve(webRoot, '.' + relative);
    if (file !== webRoot && !file.startsWith(webRoot + path.sep)) return new Response('Not found', { status: 404 });
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
}

function registerIpc() {
  ipcMain.on('hd:storage:snapshot', event => {
    if (!fromGame(event)) { event.returnValue = { entries: {}, problems: [] }; return; }
    try {
      event.returnValue = store.loadKeyValues();
    } catch (error) {
      event.returnValue = { entries: {}, problems: [{ file: store.savesDir, message: String(error?.message ?? error) }] };
    }
  });
  ipcMain.on('hd:storage:set', (event, key, value) => {
    event.returnValue = fromGame(event) && typeof key === 'string' && typeof value === 'string'
      ? store.setValue(key, value) : { ok: false, name: 'SecurityError', message: 'Refused.' };
  });
  ipcMain.on('hd:storage:remove', (event, key) => {
    event.returnValue = fromGame(event) && typeof key === 'string'
      ? store.removeValue(key) : { ok: false, name: 'SecurityError', message: 'Refused.' };
  });
  for (const operation of ['list', 'get', 'previous', 'put', 'add', 'remove', 'getCurrent', 'setCurrent']) {
    ipcMain.handle('hd:careers:' + operation, (event, ...args) => fromGame(event)
      ? store.careers[operation](...args) : { ok: false, name: 'SecurityError', message: 'Refused.' });
  }
  ipcMain.on('hd:app:info', event => {
    event.returnValue = { version: app.getVersion(), platform: process.platform, savesPath: store.savesDir,
      packaged: app.isPackaged, bigScreen: bigScreen() };
  });
  ipcMain.handle('hd:display:get', event => fromGame(event) && Boolean(mainWindow?.isFullScreen()));
  ipcMain.handle('hd:display:set-fullscreen', (event, fullscreen) => {
    if (!fromGame(event) || !mainWindow) return false;
    mainWindow.setFullScreen(Boolean(fullscreen));
    return mainWindow.isFullScreen();
  });
  ipcMain.handle('hd:display:get-scale', event => (fromGame(event) && mainWindow ? scaleFor(mainWindow) : null));
  ipcMain.handle('hd:display:set-scale', (event, setting) => {
    if (!fromGame(event) || !mainWindow) return null;
    try { fs.writeFileSync(windowStateFile(), JSON.stringify({ ...readWindowState(), uiScale: normalise(setting) }, null, 2)); }
    catch { /* The scale still applies for this session. */ }
    return applyScale(mainWindow);
  });
  ipcMain.handle('hd:app:open-saves', async event => {
    if (!fromGame(event)) return 'Refused.';
    return shell.openPath(store.savesDir);
  });
  ipcMain.handle('hd:app:open-store', event => {
    const { appId } = require('./steam.json');
    if (!fromGame(event) || !appId) return false;
    if (!steam.openStore(appId)) void shell.openExternal(`https://store.steampowered.com/app/${appId}/`);
    return true;
  });
  // A fault that repeats every frame must not turn the log into the problem.
  let reports = 0;
  ipcMain.handle('hd:achievements:sync', (_event, all, earned) => steam.sync(all, earned));
  ipcMain.handle('hd:app:report-problem', (event, kind, text) => {
    if (!fromGame(event) || typeof text !== 'string') return { ok: false, message: 'Refused.' };
    if (++reports > 40) return { ok: false, file: problems.file, message: 'Enough problems are already recorded for this session.' };
    return problems.record(typeof kind === 'string' ? kind : 'problem', text);
  });
  ipcMain.on('hd:app:quit', event => { if (fromGame(event)) app.quit(); });
}

function createWindow() {
  const state = readWindowState();
  const forcedWindow = process.env.HARDWOOD_WINDOWED === '1';
  // Big-screen default like other PC sports titles; a developer run starts windowed.
  const fullscreen = !forcedWindow && (typeof state.fullscreen === 'boolean' ? state.fullscreen : app.isPackaged);
  const bounds = initialBounds(forcedWindow ? null : state.bounds);
  // Start at the right scale so the first frame is not drawn small and then enlarged.
  const firstSize = fullscreen ? screen.getPrimaryDisplay().size : bounds;
  const win = new BrowserWindow({
    ...bounds,
    minWidth: 1280,
    minHeight: 720,
    fullscreen,
    show: false,
    title: 'Hardwood Champions',
    backgroundColor: '#0b1118',
    autoHideMenuBar: true,
    icon: path.join(webRoot, 'art', process.platform === 'win32' ? 'hardwood-dynasty.ico' : 'hardwood-dynasty-icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
      zoomFactor: scaleState(state.uiScale, firstSize).applied,
      // Keep the live match clock honest when the window is behind another app.
      backgroundThrottling: false,
      // Title music starts with the window, not after the first click.
      autoplayPolicy: 'no-user-gesture-required',
    },
  });
  if (state.maximized && !fullscreen && !forcedWindow) win.maximize();
  win.once('ready-to-show', () => win.show());

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith(ORIGIN + '/')) return;
    event.preventDefault();
    if (/^https:\/\//i.test(url)) void shell.openExternal(url);
  });
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    // PC convention: F11 or Alt+Enter toggles fullscreen.
    if (input.key === 'F11' || (input.key === 'Enter' && input.alt)) {
      event.preventDefault();
      win.setFullScreen(!win.isFullScreen());
    } else if (!app.isPackaged && input.key === 'I' && input.control && input.shift) {
      win.webContents.toggleDevTools();
    }
  });
  // If the game window's process dies (out of memory, a graphics driver fault), a fullscreen
  // player would be left with a blank screen. Note it, then start the game again at its menu.
  win.webContents.on('render-process-gone', (_event, details) => {
    if (details.reason === 'clean-exit' || win.isDestroyed()) return;
    const saved = problems.record('window stopped', `The game window stopped: ${details.reason} (exit code ${details.exitCode}).`);
    const again = Date.now() - lastWindowFailure < 30000;
    lastWindowFailure = Date.now();
    if (again) {
      // Twice in half a minute: restarting again would loop, so say so and close.
      dialog.showErrorBox('Hardwood Champions stopped unexpectedly',
        'The game stopped twice in a row, so it will close. Your careers are saved up to their last checkpoints.'
        + (saved.ok ? `\n\nA problem report is in:\n${saved.file}` : ''));
      app.quit();
      return;
    }
    // A different address, so this is a full reload whether or not the old page is still alive.
    void win.loadURL(ORIGIN + '/index.html?recovered=1');
  });
  const notify = () => {
    writeWindowState(win);
    if (!win.isDestroyed()) win.webContents.send('hd:display:changed', win.isFullScreen());
  };
  // Keep the scale matched to the window: after each page load, and shortly after a resize ends.
  let rescale;
  win.webContents.on('did-finish-load', () => applyScale(win));
  win.on('resize', () => { clearTimeout(rescale); rescale = setTimeout(() => applyScale(win), 120); });
  win.on('enter-full-screen', notify);
  win.on('leave-full-screen', notify);
  win.webContents.on('will-prevent-unload', event => {
    // Electron honours the renderer veto unless the player opts out.
    const answer = dialog.showMessageBoxSync(win, {
      type: 'warning', buttons: ['Stay in game', 'Quit without waiting'], defaultId: 0, cancelId: 0,
      message: 'Your career is still saving.',
      detail: 'Wait for the saving message to disappear before quitting to keep the latest changes.',
    });
    if (answer === 1) event.preventDefault();
  });
  win.on('close', () => writeWindowState(win));
  win.on('closed', () => { mainWindow = null; });

  void win.loadURL(ORIGIN + '/index.html');
  return win;
}

function start() {
  const adopted = adoptEarlierFolder(app.getPath('userData'));
  dataFolder = adopted.root;
  store = createFileStore(dataFolder);
  problems = createProblemLog(dataFolder, {
    details: { Version: app.getVersion(), Build: app.isPackaged ? 'packaged' : 'development',
      System: `${process.platform} ${process.arch} ${process.getSystemVersion()}`, Engine: `Electron ${process.versions.electron}` },
  });
  if (adopted.problem) problems.record('save folder', adopted.problem);
  if (steam.problem) problems.record('steam', steam.problem);
  // Windows/Linux get no menu bar; macOS keeps the standard edit shortcuts.
  Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([
    { role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' },
  ]) : null);
  serveGame();
  registerIpc();
  mainWindow = createWindow();
}
