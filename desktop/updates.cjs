const { app, ipcMain } = require("electron");

function setupUpdates(currentWindow) {
  const enabled = app.isPackaged && process.platform === "win32" && app.getVersion() !== "0.0.0";
  let state = { status: enabled ? "idle" : "dev", version: app.getVersion() };
  const publish = (status, extra = {}) => {
    state = { status, version: app.getVersion(), ...extra };
    currentWindow()?.webContents.send("update-status", state);
  };
  const trusted = (event) =>
    event.sender === currentWindow()?.webContents && event.senderFrame === event.sender.mainFrame;
  ipcMain.on("update-status", (event) => {
    if (trusted(event)) event.reply("update-status", state);
  });
  if (!enabled) return;
  const { autoUpdater } = require("electron-updater");
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowPrerelease = false;
  autoUpdater.on("checking-for-update", () => publish("checking"));
  autoUpdater.on("update-not-available", () => publish("current"));
  autoUpdater.on("error", () => publish("error"));
  autoUpdater.on("update-available", (info) =>
    publish("downloading", { next: info.version, percent: 0 }),
  );
  autoUpdater.on("download-progress", ({ percent }) => {
    const n = Math.round(percent);
    if (n !== state.percent) publish("downloading", { next: state.next, percent: n });
  });
  autoUpdater.on("update-downloaded", (info) => publish("ready", { next: info.version }));
  const check = async () => {
    if (["checking", "downloading", "ready"].includes(state.status)) return;
    try {
      const result = await autoUpdater.checkForUpdates();
      await result?.downloadPromise;
    } catch {
      publish("error");
    }
  };
  ipcMain.on("update-check", (event) => {
    if (trusted(event)) void check();
  });
  ipcMain.on("update-install", (event) => {
    if (trusted(event) && state.status === "ready") autoUpdater.quitAndInstall(false, true);
  });
  setInterval(check, 6 * 60 * 60 * 1000).unref();
  void check();
}

module.exports = { setupUpdates };
