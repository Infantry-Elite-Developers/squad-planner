const { spawn } = require("node:child_process");

const npm = process.platform === "win32" ? "npm.cmd" : "npm";
let vite;
let electron;

const startElectron = (url) => {
  if (electron) return;
  electron = spawn(npm, ["exec", "--", "electron", "desktop/main.cjs"], {
    stdio: "inherit",
    shell: true,
    env: { ...process.env, SQP_OVERLAY_URL: url },
  });
};

const waitForVite = async (attempts = 30) => {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    for (const url of ["http://127.0.0.1:5173", "http://localhost:5173"]) {
      try {
        const response = await fetch(url + "/overlay.html", { signal: AbortSignal.timeout(1500) });
        if (response.ok && (await response.text()).includes('id="overlay-root"')) return url;
      } catch {
        continue;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
};

const start = async () => {
  let url = await waitForVite(1);
  if (!url) {
    vite = spawn(npm, ["run", "dev", "--", "--host", "127.0.0.1", "--strictPort"], {
      stdio: "inherit",
      shell: true,
    });
    url = await waitForVite();
    if (!url) throw new Error("Vite did not start on http://127.0.0.1:5173");
  }
  startElectron(url);
};

start();
const stop = () => {
  vite?.kill();
  electron?.kill();
};
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
