const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("overlay", {
  hide: () => ipcRenderer.send("overlay-hide"),
  points: (selection) => ipcRenderer.send("overlay-points", selection),
  toggleClickThrough: () => ipcRenderer.send("overlay-click-through"),
  openExternal: (url) => ipcRenderer.send("overlay-open-external", url),
  setAutostart: (enabled) => ipcRenderer.send("overlay-set-autostart", enabled),
  setHotkey: (value, pass) => ipcRenderer.invoke("overlay-set-hotkey", value, pass),
  compact: (height) => ipcRenderer.send("overlay-compact", height),
  onState: (callback) => {
    const receive = (_event, state) => callback(state);
    ipcRenderer.on("overlay-state", receive);
    ipcRenderer.send("overlay-ready");
    return () => ipcRenderer.off("overlay-state", receive);
  },
});
