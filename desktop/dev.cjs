const { spawn } = require("node:child_process");

const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const vite = spawn(npm, ["run", "dev", "--", "--host", "127.0.0.1"], {
  stdio: "inherit",
  shell: true,
});
let electron;

const start = () => {
  if (electron) return;
  electron = spawn(npm, ["exec", "--", "electron", "desktop/main.cjs"], {
    stdio: "inherit",
    shell: true,
    env: { ...process.env, SQP_OVERLAY_URL: "http://127.0.0.1:5173" },
  });
};

setTimeout(start, 1500);
const stop = () => {
  vite.kill();
  electron?.kill();
};
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
