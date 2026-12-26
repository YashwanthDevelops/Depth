import { defineConfig, devices } from "@playwright/test";

// Offline reload needs the production shell without the dev server connection.
const port = 3150;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 2,
  reporter: "list",
  use: {
    baseURL,
    trace: "on-first-retry",
    viewport: { width: 1440, height: 900 },
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: [
    {
      command: `npm run build && npm run start -- --hostname 127.0.0.1 --port ${port}`,
      env: {
        DEPTH_ORIGIN: "",
        DEPTH_OWNER_EMAIL: "",
        SUPABASE_URL: "",
        SUPABASE_PUBLISHABLE_KEY: "",
      },
      url: baseURL,
      reuseExistingServer: false,
      timeout: 180_000,
    },
    {
      command: "node tests/cloud-server.mjs",
      url: "http://127.0.0.1:3151/manifest.webmanifest",
      timeout: 200_000,
    },
  ],
});
