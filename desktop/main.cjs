const {
  app,
  BrowserWindow,
  globalShortcut,
  ipcMain,
  Menu,
  shell,
  Tray,
  screen,
} = require("electron");
const path = require("node:path");
const http = require("node:http");

let windowRef;
let tray;
let clickThrough = false;
let shortcuts = [];
let watcher;
let running = false;
const watchOnly = process.argv.includes("--watch-squad");
const login = {
  path: process.execPath,
  args: app.isPackaged ? ["--watch-squad"] : [__filename, "--watch-squad"],
};

function watchSquad(enabled) {
  clearInterval(watcher);
  watcher = undefined;
  if (!enabled) return;
  const check = () =>
    require("node:child_process").execFile(
      "tasklist.exe",
      ["/FI", "IMAGENAME eq SquadGame.exe", "/NH", "/FO", "CSV"],
      { windowsHide: true, timeout: 4000 },
      (err, out) => {
        if (err || !watcher) return;
        const active = /^"SquadGame\.exe"/im.test(out);
        const started = active && !running;
        const stopped = !active && running;
        running = active;
        if (started) {
          if (!windowRef) createWindow();
          else windowRef.showInactive();
        }
        if (stopped) windowRef?.hide();
      },
    );
  watcher = setInterval(check, 5000);
  check();
}

function bindKeys(keys) {
  const callbacks = [toggleWindow, toggleClickThrough];
  if (keys.some((k) => typeof k !== "string" || !k) || keys[0] === keys[1]) return false;
  if (keys.every((k, i) => shortcuts[i] === k)) return true;
  const previous = shortcuts;
  shortcuts.forEach((k) => globalShortcut.unregister(k));
  shortcuts = [];
  try {
    for (const [i, key] of keys.entries()) {
      if (!globalShortcut.register(key, callbacks[i])) throw new Error("Shortcut unavailable");
      shortcuts.push(key);
    }
    return true;
  } catch {
    shortcuts.forEach((k) => globalShortcut.unregister(k));
    shortcuts = [];
    if (previous.length) bindKeys(previous);
    return false;
  }
}
let overlayState;
const planners = new Map();
ipcMain.on("overlay-points", (_, points) => {
  if (
    !overlayState ||
    points.mapId !== overlayState.mapId ||
    points.layerId !== overlayState.layerId
  )
    return;
  const stream = planners.get(overlayState.overlayId);
  if (!stream) return;
  stream.write("data: " + JSON.stringify(points) + "\n\n");
  overlayState = { ...overlayState, picked: points.picked, side: points.side };
});
let fullSize;

function toggleWindow() {
  if (!windowRef) {
    createWindow();
    windowRef.showInactive();
    return;
  }
  if (windowRef.isVisible()) windowRef.hide();
  else windowRef.showInactive();
}

function toggleClickThrough() {
  clickThrough = !clickThrough;
  windowRef?.setIgnoreMouseEvents(clickThrough, { forward: true });
}

function createWindow() {
  windowRef = new BrowserWindow({
    width: 960,
    height: 748,
    minWidth: 360,
    minHeight: 520,
    frame: false,
    transparent: true,
    skipTaskbar: true,
    resizable: true,
    alwaysOnTop: true,
    show: !watchOnly || running,
    backgroundColor: "#00000000",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  windowRef.setAlwaysOnTop(true, "floating");
  if (process.env.SQP_OVERLAY_URL) windowRef.loadURL(`${process.env.SQP_OVERLAY_URL}/overlay.html`);
  else windowRef.loadFile(path.join(__dirname, "..", "dist", "overlay.html"));
  windowRef.on("closed", () => {
    windowRef = undefined;
  });
}

if (!app.requestSingleInstanceLock()) app.quit();
else
  app.whenReady().then(() => {
    http
      .createServer((request, response) => {
        const origin = request.headers.origin;
        if (
          origin &&
          origin !== "https://elite.myftp.org" &&
          !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)
        ) {
          response.writeHead(403).end();
          return;
        }
        response.setHeader("Access-Control-Allow-Origin", origin || "null");
        response.setHeader("Access-Control-Allow-Headers", "content-type");
        if (request.method === "OPTIONS") {
          response.writeHead(204);
          response.end();
          return;
        }
        const id = /^\/points\/([\da-f-]{36})$/.exec(request.url)?.[1];
        if (request.method === "GET" && id) {
          response.writeHead(200, {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache",
          });
          response.write("retry: 5000\n\n");
          planners.set(id, response);
          response.on("close", () => {
            if (planners.get(id) === response) planners.delete(id);
          });
          return;
        }
        if (request.method === "POST" && request.url === "/state") {
          request.setEncoding("utf8");
          let body = "";
          request.on("data", (chunk) => {
            body += chunk;
          });
          request.on("end", () => {
            try {
              overlayState = JSON.parse(body);
              windowRef?.webContents.send("overlay-state", overlayState);
              response.writeHead(204);
              response.end();
            } catch {
              response.writeHead(400);
              response.end();
            }
          });
          return;
        }
        response.writeHead(404);
        response.end();
      })
      .listen(17321, "127.0.0.1");
    if (!watchOnly) createWindow();
    if (watchOnly || app.getLoginItemSettings(login).openAtLogin) watchSquad(true);
    tray = new Tray(path.join(__dirname, "..", "public", "icon-192.png"));
    tray.setToolTip("Squad Planner Overlay");
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: "Show / hide overlay", click: toggleWindow },
        { label: "Click-through", type: "checkbox", checked: false, click: toggleClickThrough },
        { type: "separator" },
        { label: "Quit", click: () => app.quit() },
      ]),
    );
    if (!watchOnly) bindKeys(["CommandOrControl+Shift+O", "CommandOrControl+Shift+P"]);
  });

ipcMain.on("overlay-ready", (event) => {
  if (overlayState) event.sender.send("overlay-state", overlayState);
});
ipcMain.on("overlay-compact", (_, height) => {
  if (!windowRef || !Number.isFinite(height)) return;
  const bounds = windowRef.getBounds();
  const area = screen.getDisplayMatching(bounds).workArea;
  if (height > 0) {
    fullSize ??= windowRef.getSize();
    windowRef.setMinimumSize(300, 100);
    windowRef.setSize(340, Math.min(500, Math.max(108, Math.ceil(height))));
  } else if (fullSize) {
    const [width, height] = fullSize;
    windowRef.setMinimumSize(360, 520);
    windowRef.setBounds({
      width,
      height,
      x: Math.max(area.x, Math.min(bounds.x, area.x + area.width - width)),
      y: Math.max(area.y, Math.min(bounds.y, area.y + area.height - height)),
    });
    fullSize = undefined;
  }
});
ipcMain.on("overlay-hide", () => windowRef?.hide());
ipcMain.on("overlay-click-through", toggleClickThrough);
ipcMain.on("overlay-set-autostart", (_event, enabled) => {
  if (process.platform !== "win32") return;
  app.setLoginItemSettings({ ...login, openAtLogin: !!enabled });
  watchSquad(enabled);
});
ipcMain.handle("overlay-set-hotkey", (_event, value, pass) => bindKeys([value, pass]));
ipcMain.on("overlay-open-external", (_event, url) => {
  if (typeof url !== "string") return;
  const site = process.env.SQP_OVERLAY_URL || "https://elite.myftp.org";
  if (url.startsWith(site + "/?overlay=1#p=")) shell.openExternal(url);
});

app.on("second-instance", () => {
  if (!windowRef) createWindow();
  windowRef.showInactive();
});
app.on("will-quit", () => globalShortcut.unregisterAll());
