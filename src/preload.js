// The only bridge between the UI and the main process. The UI gets a small,
// explicit API; it cannot reach Node.js or Electron directly.
const { contextBridge, ipcRenderer } = require('electron');

const on = (channel) => (handler) => {
  const listener = (_event, data) => handler(data);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
};

contextBridge.exposeInMainWorld('whysly', {
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    update: (patch) => ipcRenderer.invoke('settings:update', patch),
    addKey: (key) => ipcRenderer.invoke('keys:add', key),
    removeKey: (index) => ipcRenderer.invoke('keys:remove', index),
    testKeys: () => ipcRenderer.invoke('keys:test')
  },
  languages: {
    list: () => ipcRenderer.invoke('packs:list'),
    install: (id) => ipcRenderer.invoke('packs:install', id),
    remove: (id) => ipcRenderer.invoke('packs:remove', id)
  },
  meeting: {
    start: () => ipcRenderer.invoke('meeting:start'),
    pause: () => ipcRenderer.invoke('meeting:pause'),
    end: () => ipcRenderer.invoke('meeting:end'),
    state: () => ipcRenderer.invoke('meeting:state'),
    ask: (id, question) => ipcRenderer.invoke('meeting:ask', { id, question }),
    onState: on('meeting:state'),
    onLine: on('meeting:line'),
    onLineRemove: on('meeting:line-remove'),
    onReplyStart: on('meeting:reply-start'),
    onReplyDelta: on('meeting:reply-delta'),
    onReplyDone: on('meeting:reply-done'),
    onAskDelta: on('ask:delta'),
    onNotes: on('notes:ready')
  },
  audio: {
    sendChunk: (speaker, data) => ipcRenderer.send('audio:chunk', { speaker, data }),
    reportStatus: (status) => ipcRenderer.send('capture:status', status),
    onStart: on('capture:start'),
    onStop: on('capture:stop')
  },
  notes: {
    open: (file, how) => ipcRenderer.invoke('notes:open', { file, how })
  },
  app: {
    hide: () => ipcRenderer.invoke('window:hide'),
    minimize: () => ipcRenderer.invoke('window:minimize'),
    quit: () => ipcRenderer.invoke('app:quit'),
    copy: (text) => ipcRenderer.invoke('reply:copy', text),
    openExternal: (url) => ipcRenderer.invoke('app:open-external', url),
    onNotice: on('notice'),
    onShortcut: on('shortcut'),
    demoConfig: () => ipcRenderer.invoke('demo:config')
  }
});
