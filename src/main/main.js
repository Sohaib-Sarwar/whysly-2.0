// Whysly main process: one window, a tray icon, global shortcuts, and the IPC
// bridge between the UI and the meeting pipeline.
const path = require('path');
const fs = require('fs');
const { app, BrowserWindow, ipcMain, globalShortcut, Tray, Menu, nativeImage, shell, session, safeStorage, clipboard, screen, desktopCapturer } = require('electron');
const ACRYLIC = process.platform === 'win32' && Number(require('os').release().split('.')[2]) >= 22621;
const logger = require('./logger');
const { SettingsStore } = require('./settings');
const { LanguagePacks } = require('./language-packs');
const { GeminiClient } = require('../ai/gemini');
const { MeetingPipeline } = require('../meeting/pipeline');
const notes = require('../meeting/notes');
const { redactReport } = require('../meeting/redact');

app.setName('Whysly');
if (process.platform === 'win32') app.setAppUserModelId('com.whysly.app');
// Separate profile and documents folder (tests and the demo recording)
if (process.env.WHYSLY_USER_DATA) app.setPath('userData', process.env.WHYSLY_USER_DATA);
if (process.env.WHYSLY_DEMO) app.setPath('documents', path.join(process.env.WHYSLY_DEMO, 'documents'));
if (!app.requestSingleInstanceLock()) {
  app.quit();
}

const ROOT = path.join(__dirname, '..', '..');
const ICON = path.join(ROOT, 'assets', 'whysly.png');
const TRAY_ICON = path.join(ROOT, 'assets', 'tray.png');

let win = null;
let tray = null;
let settings = null;
let languagePacks = null;
let gemini = null;
let pipeline = null;
let state = 'idle'; // idle | live | paused | writing
let lastReply = '';
let lastNotes = null;

function notesDir() {
  return path.join(app.getPath('documents'), 'Whysly');
}

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

function setState(next) {
  state = next;
  send('meeting:state', { state });
  updateTray();
}

function createWindow() {
  const { workArea } = screen.getPrimaryDisplay();
  const width = 440;
  const height = Math.min(720, workArea.height - 40);
  const saved = settings.get('bounds');
  const bounds = saved && screen.getAllDisplays().some((d) => rectInside(saved, d.workArea))
    ? saved
    : { width, height, x: workArea.x + workArea.width - width - 24, y: workArea.y + 24 };

  win = new BrowserWindow({
    ...bounds,
    minWidth: 360,
    minHeight: 480,
    frame: false,
    show: false,
    // Windows 11 22H2+ draws a blurred acrylic backdrop behind the translucent dark theme
    ...(ACRYLIC ? { backgroundMaterial: 'acrylic', backgroundColor: '#00000000' } : { backgroundColor: settings.get('theme') === 'light' ? '#ffffff' : '#141414' }),
    icon: ICON,
    title: 'Whysly',
    alwaysOnTop: true,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  applyPrivacy();
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  win.once('ready-to-show', () => win.show());

  let saveTimer = null;
  const saveBounds = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      if (win && !win.isDestroyed()) settings.update({ bounds: win.getBounds() });
    }, 500);
  };
  win.on('move', saveBounds);
  win.on('resize', saveBounds);
  win.on('close', (event) => {
    if (!app.isQuitting) {
      event.preventDefault();
      win.hide();
    }
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event) => event.preventDefault());
}

function rectInside(r, area) {
  return r && r.x >= area.x - 20 && r.y >= area.y - 20 && r.x + r.width <= area.x + area.width + 20 && r.y + r.height <= area.y + area.height + 20;
}

/** Keep Whysly out of screen shares when the setting is on (like presenter notes). */
function applyPrivacy() {
  if (win && !win.isDestroyed()) win.setContentProtection(!!settings.get('hideFromScreenShare'));
}

function toggleWindow(show) {
  if (!win) return;
  const visible = win.isVisible();
  if (show === true || (show === undefined && !visible)) {
    win.showInactive();
  } else {
    win.hide();
  }
}

// ── Meeting control ──

function startMeeting() {
  if (state === 'live') return;
  if (state === 'paused') {
    pipeline.setListening(true);
    setState('live');
    send('capture:start', { audioMode: settings.get('audioMode') });
    return;
  }
  if (!gemini.hasKeys()) {
    toggleWindow(true);
    send('notice', { level: 'error', message: 'Add a Gemini API key in Settings first.' });
    return;
  }
  lastReply = '';
  lastNotes = null;
  pipeline.start();
  setState('live');
  toggleWindow(true);
  send('capture:start', { audioMode: settings.get('audioMode'), demoStartAt: markDemoStart() });
}

function pauseMeeting() {
  if (state !== 'live') return;
  pipeline.setListening(false);
  send('capture:stop');
  setState('paused');
}

function toggleListening() {
  if (state === 'live') pauseMeeting();
  else if (state === 'idle' || state === 'paused') startMeeting();
}

async function endMeeting() {
  if (state !== 'live' && state !== 'paused') return null;
  send('capture:stop');
  setState('writing');
  toggleWindow(true);
  const finished = await pipeline.end();
  if (!finished || !finished.doneLines().length) {
    setState('idle');
    send('notice', { level: 'info', message: 'Nothing was said, so there are no notes to write.' });
    return null;
  }
  try {
    let report = await notes.writeNotes({ session: finished, gemini });
    if (settings.get('redactNotes') !== false) report = redactReport(report).report;
    const files = await notes.savePdfAndMarkdown(report, notesDir(), BrowserWindow);
    lastNotes = { ...report, ...files };
    send('notes:ready', lastNotes);
  } catch (error) {
    logger.scope('main').error('Could not write notes', { error: error.message });
    send('notice', { level: 'error', message: 'Could not save the notes. ' + (error.userMessage || error.message) });
  }
  setState('idle');
  return lastNotes;
}

// ── Setup ──

function registerShortcuts() {
  const map = {
    'CommandOrControl+Alt+R': () => toggleListening(),
    'CommandOrControl+Alt+E': () => endMeeting(),
    'CommandOrControl+Alt+H': () => toggleWindow(),
    'CommandOrControl+Alt+A': () => {
      toggleWindow(true);
      win.focus();
      send('shortcut', { action: 'ask' });
    },
    'CommandOrControl+Alt+C': () => {
      if (lastReply) {
        clipboard.writeText(lastReply.split('\n')[0].replace(/\*\*/g, ''));
        send('notice', { level: 'info', message: 'Suggested reply copied.' });
      }
    }
  };
  for (const [accelerator, handler] of Object.entries(map)) {
    if (!globalShortcut.register(accelerator, handler)) {
      logger.scope('main').warn('Shortcut is taken by another app', { accelerator });
    }
  }
}

function createTray() {
  // tray.png + tray@2x.png: Electron picks the right size for the display scale
  const image = fs.existsSync(TRAY_ICON)
    ? nativeImage.createFromPath(TRAY_ICON)
    : nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 });
  tray = new Tray(image);
  tray.setToolTip('Whysly');
  tray.on('click', () => toggleWindow());
  updateTray();
}

function updateTray() {
  if (!tray) return;
  const live = state === 'live';
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Show or hide Whysly', accelerator: 'CommandOrControl+Alt+H', click: () => toggleWindow() },
    { type: 'separator' },
    { label: live ? 'Pause listening' : (state === 'paused' ? 'Resume listening' : 'Start meeting'), accelerator: 'CommandOrControl+Alt+R', enabled: state !== 'writing', click: () => toggleListening() },
    { label: 'End meeting and write notes', accelerator: 'CommandOrControl+Alt+E', enabled: live || state === 'paused', click: () => endMeeting() },
    { label: 'Open notes folder', click: () => { fs.mkdirSync(notesDir(), { recursive: true }); shell.openPath(notesDir()); } },
    { type: 'separator' },
    { label: 'Quit Whysly', click: () => { app.isQuitting = true; app.quit(); } }
  ]));
}

function setupMediaHandlers() {
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((wc, permission, callback, details) => {
    const fromApp = (details.requestingUrl || '').startsWith('file:');
    callback(fromApp && (permission === 'media' || permission === 'display-capture'));
  });
  // "Meeting audio" is the computer's sound output (Windows WASAPI loopback).
  // The API needs a screen source too; the renderer stops the video track at once.
  ses.setDisplayMediaRequestHandler((request, callback) => {
    if (!((request.frame && request.frame.url) || '').startsWith('file:')) return callback({});
    desktopCapturer.getSources({ types: ['screen'] }).then((sources) => {
      if (!sources.length) return callback({});
      callback(process.platform === 'win32' ? { video: sources[0], audio: 'loopback' } : { video: sources[0] });
    }).catch(() => callback({}));
  });
}

function wirePipeline() {
  pipeline.on('line', (line) => send('meeting:line', line));
  pipeline.on('line-update', (line) => send('meeting:line', line));
  pipeline.on('line-remove', (data) => send('meeting:line-remove', data));
  pipeline.on('reply-start', (data) => send('meeting:reply-start', data));
  pipeline.on('reply-delta', (data) => send('meeting:reply-delta', data));
  pipeline.on('reply-done', (data) => {
    lastReply = data.reply;
    send('meeting:reply-done', data);
  });
  pipeline.on('notice', (data) => send('notice', data));
}

function registerIpc() {
  ipcMain.handle('settings:get', () => settings.publicView());
  ipcMain.handle('settings:update', (_e, patch) => {
    const view = settings.update(patch || {});
    if (patch && patch.hideFromScreenShare !== undefined) applyPrivacy();
    if (patch && patch.theme && win) win.setBackgroundColor(patch.theme === 'light' ? '#ffffff' : '#141414');
    return view;
  });
  ipcMain.handle('packs:list', () => languagePacks.list());
  ipcMain.handle('packs:install', (_e, id) => languagePacks.install(String(id)));
  ipcMain.handle('packs:remove', (_e, id) => languagePacks.remove(String(id)));
  ipcMain.handle('keys:add', (_e, key) => settings.addKey(key));
  ipcMain.handle('keys:remove', (_e, index) => {
    settings.removeKey(Number(index));
    return settings.publicView();
  });
  ipcMain.handle('keys:test', async () => {
    try {
      await gemini.generate({
        contents: [{ role: 'user', parts: [{ text: 'Reply with the single word OK.' }] }],
        generationConfig: { maxOutputTokens: 8 }
      });
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error.userMessage || 'The key did not work. Check it and try again.' };
    }
  });

  ipcMain.handle('meeting:start', () => startMeeting());
  ipcMain.handle('meeting:pause', () => pauseMeeting());
  ipcMain.handle('meeting:end', () => endMeeting());
  ipcMain.handle('meeting:state', () => ({ state, notes: lastNotes }));
  ipcMain.handle('meeting:ask', async (event, { id, question }) => {
    try {
      const answer = await pipeline.ask(question, (piece) => event.sender.send('ask:delta', { id, piece }));
      return { ok: true, answer };
    } catch (error) {
      return { ok: false, error: error.userMessage || 'Could not answer that right now.' };
    }
  });
  ipcMain.on('audio:chunk', (_e, { speaker, data }) => pipeline.pushAudio(speaker, data));
  ipcMain.on('capture:status', (_e, status) => {
    logger.scope('capture').info('Capture status', status);
    if (status && status.problems && status.problems.length) {
      send('notice', { level: status.fatal ? 'error' : 'info', message: status.problems.join(' ') });
    }
    if (status && status.fatal) {
      pipeline.setListening(false);
      setState(pipeline.session ? 'paused' : 'idle');
    }
  });
  ipcMain.handle('notes:open', (_e, { file, how }) => {
    const resolved = path.resolve(String(file || ''));
    if (!resolved.startsWith(notesDir() + path.sep) || !/\.(pdf|md|csv)$/i.test(resolved)) return false;
    if (how === 'folder') shell.showItemInFolder(resolved);
    else shell.openPath(resolved);
    return true;
  });
  ipcMain.handle('reply:copy', (_e, text) => {
    clipboard.writeText(String(text || ''));
    return true;
  });
  ipcMain.handle('window:hide', () => win && win.hide());
  ipcMain.handle('window:minimize', () => win && win.minimize());
  ipcMain.handle('app:quit', () => {
    app.isQuitting = true;
    app.quit();
  });
  ipcMain.handle('app:open-external', (_e, url) => {
    if (/^https:\/\/(aistudio\.google\.com|github\.com)\//.test(String(url))) shell.openExternal(url);
  });
  ipcMain.handle('demo:config', () => readDemoConfig());
}

/**
 * Demo mode (used only to record the demo video): when WHYSLY_DEMO is set to a
 * folder with script.json and audio clips, the UI plays the other side's
 * clips through the speakers and feeds "your" clips in place of the mic.
 */
function readDemoConfig() {
  const dir = process.env.WHYSLY_DEMO;
  if (!dir) return null;
  try {
    const script = JSON.parse(fs.readFileSync(path.join(dir, 'script.json'), 'utf8'));
    return {
      brief: script.brief || '',
      packs: script.packs || [],
      minIntroMs: script.minIntroMs || 0,
      briefAtMs: script.briefAtMs || 0,
      actions: script.actions || [],
      // The other side's clips are played by the call window, like a real meeting app
      clips: script.clips.filter((c) => c.speaker === 'you')
        .map((c) => ({ ...c, audio: fs.readFileSync(path.join(dir, c.file)).toString('base64') }))
    };
  } catch (error) {
    logger.scope('demo').error('Could not read demo script', { error: error.message });
    return null;
  }
}

/** Demo: tell the call window when the meeting timeline starts. */
function markDemoStart() {
  const dir = process.env.WHYSLY_DEMO;
  if (!dir) return null;
  let delay = 1500;
  try {
    delay = JSON.parse(fs.readFileSync(path.join(dir, 'script.json'), 'utf8')).startDelayMs || delay;
  } catch (_) { /* default */ }
  const at = Date.now() + delay;
  fs.writeFileSync(path.join(dir, 'started.json'), JSON.stringify({ at }));
  return at;
}

app.on('second-instance', () => toggleWindow(true));

app.whenReady().then(() => {
  logger.init(path.join(app.getPath('userData'), 'logs'));
  settings = new SettingsStore({ dir: app.getPath('userData'), safeStorage });
  gemini = new GeminiClient(() => settings.getKeys());
  languagePacks = new LanguagePacks({
    dir: path.join(app.getPath('userData'), 'language-packs'),
    bundledDir: path.join(ROOT, 'language-packs')
  });
  pipeline = new MeetingPipeline({ gemini, settings, languagePacks });
  wirePipeline();
  setupMediaHandlers();
  registerIpc();
  createWindow();
  createTray();
  registerShortcuts();
  logger.scope('main').info('Whysly started', { version: app.getVersion() });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  if (gemini) gemini.cancelAll();
});

app.on('window-all-closed', (event) => event.preventDefault());

module.exports = { notesDir };
