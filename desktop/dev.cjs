const { spawn } = require("node:child_process");

const path = require("node:path");
let vite;
let electron;

const startElectron = (url) => {
  if (electron) return;
  electron = spawn(require("electron"), [path.join(__dirname, "main.cjs")], {
    stdio: "inherit",
    env: { ...process.env, SQP_OVERLAY_URL: url },
  });
  electron.once("exit", () => vite?.kill());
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
    const cli = path.join(path.dirname(require.resolve("vite/package.json")), "bin", "vite.js");
    vite = spawn(process.execPath, [cli, "--host", "127.0.0.1", "--strictPort"], {
      stdio: "inherit",
    });
    url = await waitForVite();
    if (!url) throw new Error("Vite did not start on http://127.0.0.1:5173");
  }
  startElectron(url);
};

start().catch((error) => {
  vite?.kill();
  console.error(error.message);
  process.exitCode = 1;
});
const stop = () => {
  vite?.kill();
  electron?.kill();
};
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
