const { spawn } = require("node:child_process");

const npm = process.platform === "win32" ? "npm.cmd" : "npm";
let vite;
let electron;

const startElectron = () => {
  if (electron) return;
  electron = spawn(npm, ["exec", "--", "electron", "desktop/main.cjs"], {
    stdio: "inherit",
    shell: true,
    env: { ...process.env, SQP_OVERLAY_URL: "http://127.0.0.1:5173" },
  });
};

const waitForVite = async (attempts = 30) => {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch("http://127.0.0.1:5173/overlay.html");
      if (response.ok) return true;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
};

const start = async () => {
  try {
    const response = await fetch("http://127.0.0.1:5173/overlay.html");
    if (!response.ok) throw new Error("overlay is unavailable");
  } catch {
    vite = spawn(npm, ["run", "dev", "--", "--host", "127.0.0.1"], {
      stdio: "inherit",
      shell: true,
    });
    if (!(await waitForVite())) throw new Error("Vite did not start on http://127.0.0.1:5173");
  }
  startElectron();
};

start();
const stop = () => {
  vite?.kill();
  electron?.kill();
};
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
