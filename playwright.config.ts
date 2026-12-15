import { defineConfig, devices } from "@playwright/test";

// E2E_PORT lets a run use another port when 3100 is busy.
const port = process.env.E2E_PORT ?? "3100";
const url = `http://localhost:${port}`;

export default defineConfig({
  testDir: "tests/e2e",
  use: { baseURL: url },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    {
      name: "mobile",
      use: { ...devices["Desktop Chrome"], viewport: { width: 360, height: 800 } },
    },
  ],
  webServer: {
    command: `npm run build && npm run start -- --port ${port}`,
    url,
    // E2E_REUSE=1 uses a server already running on the port, to rerun tests without a rebuild.
    reuseExistingServer: Boolean(process.env.E2E_REUSE),
    timeout: 180_000,
  },
});
