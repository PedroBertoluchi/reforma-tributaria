import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "testes",
  testMatch: "*.spec.js",
  workers: 1,
  reporter: "line",
  timeout: 60000,
  outputDir: (process.env.TEMP ?? "/tmp") + "/reforma-site-resultados",
  use: {
    ...(process.platform === "win32"
      ? { channel: "msedge", launchOptions: { args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] } }
      : {}),
  },
});
