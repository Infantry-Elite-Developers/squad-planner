const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("overlay", {
  hide: () => ipcRenderer.send("overlay-hide"),
  toggleClickThrough: () => ipcRenderer.send("overlay-click-through"),
  openExternal: (url) => ipcRenderer.send("overlay-open-external", url),
  setAutostart: (enabled) => ipcRenderer.send("overlay-set-autostart", enabled),
  setHotkey: (value) => ipcRenderer.send("overlay-set-hotkey", value),
  onState: (callback) => ipcRenderer.on("overlay-state", (_event, state) => callback(state)),
});
