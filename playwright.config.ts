import { defineConfig } from "@playwright/test";

const ci = !!process.env.CI;

export default defineConfig({
  testDir: "e2e",
  workers: 1,
  timeout: 30000,
  retries: ci ? 1 : 0,
  use: {
    baseURL: "http://localhost:5180",
    channel: ci ? undefined : "msedge",
    viewport: { width: 1366, height: 768 },
    locale: "ru-RU",
  },
  webServer: [
    {
      command: "node e2e/server.ts",
      url: "http://127.0.0.1:8790/api/health",
      env: { PORT: "8790", SQP_DB: "e2e/e2e.db" },
    },
    {
      command: `${ci ? "" : "npx vite build && "}npx vite preview --port 5180 --strictPort`,
      url: "http://localhost:5180",
      env: { API_URL: "http://127.0.0.1:8790" },
    },
  ],
});
