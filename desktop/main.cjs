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
let hotkey = "CommandOrControl+Shift+O";
let overlayState;
let fullSize;

function toggleWindow() {
  if (!windowRef) return;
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
    show: true,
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

app.whenReady().then(() => {
  http
    .createServer((request, response) => {
      response.setHeader("Access-Control-Allow-Origin", "*");
      response.setHeader("Access-Control-Allow-Headers", "content-type");
      if (request.method === "OPTIONS") {
        response.writeHead(204);
        response.end();
        return;
      }
      if (request.method === "POST" && request.url === "/state") {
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
  createWindow();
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
  globalShortcut.register(hotkey, toggleWindow);
  globalShortcut.register("CommandOrControl+Shift+P", toggleClickThrough);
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
ipcMain.on("overlay-set-autostart", (_event, enabled) =>
  app.setLoginItemSettings({ openAtLogin: Boolean(enabled) }),
);
ipcMain.handle("overlay-set-hotkey", (_event, value) => {
  if (typeof value !== "string" || !value.trim()) return false;
  if (hotkey === value) return true;
  try {
    if (!globalShortcut.register(value, toggleWindow)) return false;
  } catch {
    return false;
  }
  globalShortcut.unregister(hotkey);
  hotkey = value;
  return true;
});
ipcMain.on("overlay-open-external", (_event, url) => {
  if (typeof url !== "string") return;
  const site = process.env.SQP_OVERLAY_URL || "https://elite.myftp.org";
  if (url.startsWith(site + "/?overlay=1#p=")) shell.openExternal(url);
});

app.on("will-quit", () => globalShortcut.unregisterAll());
