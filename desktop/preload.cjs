'use strict';
// The only bridge between the web game and the desktop shell. Storage calls are
// synchronous so the game's existing save code keeps its order guarantees:
// when a write returns, the file is on disk.

const { contextBridge, ipcRenderer } = require('electron');

const careers = Object.fromEntries(['list', 'get', 'previous', 'put', 'add', 'remove', 'getCurrent', 'setCurrent']
  .map(operation => [operation, (...args) => ipcRenderer.invoke('hd:careers:' + operation, ...args)]));

contextBridge.exposeInMainWorld('hardwoodDesktop', {
  version: 1,
  info: () => ipcRenderer.sendSync('hd:app:info'),
  storage: {
    snapshot: () => ipcRenderer.sendSync('hd:storage:snapshot'),
    set: (key, value) => ipcRenderer.sendSync('hd:storage:set', String(key), String(value)),
    remove: key => ipcRenderer.sendSync('hd:storage:remove', String(key)),
  },
  careers,
  display: {
    isFullscreen: () => ipcRenderer.invoke('hd:display:get'),
    setFullscreen: fullscreen => ipcRenderer.invoke('hd:display:set-fullscreen', Boolean(fullscreen)),
    onChange: listener => {
      const handler = (_event, fullscreen) => listener(Boolean(fullscreen));
      ipcRenderer.on('hd:display:changed', handler);
      return () => ipcRenderer.removeListener('hd:display:changed', handler);
    },
    scale: () => ipcRenderer.invoke('hd:display:get-scale'),
    setScale: setting => ipcRenderer.invoke('hd:display:set-scale', setting === 'auto' ? 'auto' : Number(setting)),
    onScale: listener => {
      const handler = (_event, state) => listener(state);
      ipcRenderer.on('hd:display:scale', handler);
      return () => ipcRenderer.removeListener('hd:display:scale', handler);
    },
  },
  achievements: { sync: (all, earned) => ipcRenderer.invoke('hd:achievements:sync', all, earned) },
  openStorePage: () => ipcRenderer.invoke('hd:app:open-store'),
  openSavesFolder: () => ipcRenderer.invoke('hd:app:open-saves'),
  reportProblem: (kind, text) => ipcRenderer.invoke('hd:app:report-problem', String(kind), String(text)),
  quit: () => ipcRenderer.send('hd:app:quit'),
});
