const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, cb) {
  const listener = (_event, data) => cb(data);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('agentPeek', {
  onSessions: (cb) => subscribe('sessions', cb),
  onChecked: (cb) => subscribe('checked', cb),
  onSubagents: (cb) => subscribe('subagents', cb),
  onAlert: (cb) => subscribe('alert', cb),
  onSettings: (cb) => subscribe('settings', cb),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setMuted: (muted) => ipcRenderer.invoke('settings:setMuted', Boolean(muted)),
});
