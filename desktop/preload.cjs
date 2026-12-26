const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("overlay", {
  checkUpdate: () => ipcRenderer.send("update-check"),
  installUpdate: () => ipcRenderer.send("update-install"),
  onUpdate: (callback) => {
    const receive = (_event, state) => callback(state);
    ipcRenderer.on("update-status", receive);
    ipcRenderer.send("update-status");
    return () => ipcRenderer.off("update-status", receive);
  },
  hide: () => ipcRenderer.send("overlay-hide"),
  points: (selection) => ipcRenderer.send("overlay-points", selection),
  toggleClickThrough: () => ipcRenderer.send("overlay-click-through"),
  openExternal: (url) => ipcRenderer.send("overlay-open-external", url),
  setAutostart: (enabled) => ipcRenderer.send("overlay-set-autostart", enabled),
  setHotkey: (value, pass) => ipcRenderer.invoke("overlay-set-hotkey", value, pass),
  compact: (height, width) => ipcRenderer.send("overlay-compact", height, width),
  onState: (callback) => {
    const receive = (_event, state) => callback(state);
    ipcRenderer.on("overlay-state", receive);
    ipcRenderer.send("overlay-ready");
    return () => ipcRenderer.off("overlay-state", receive);
  },
});
